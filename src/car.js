import { trail, bleed } from './trail.js'
import { dressSaloon, fittings } from './carriage-print.js';
import { finishCarriage, saloonSpill, tagDoors } from './carriage.js';
import { platformSide } from './car-exterior.js';
import { REFL } from './mirror.js'; import * as THREE from 'three'; import { BD, stain } from './blood.js'; import { mesh, tex, compact } from './load.js'; import { RM, KIND, ROOM_T } from './rooms.js'; import { OCC } from './train.js'; import { PANE, WET, SPOOK, SPOOK_F, cracks, palms } from './dread.js'; import { SIL } from './shadow.js';

// After the crowd blinks out, the repeating ceiling lights are the only
// measure of depth. Each bank loses three tubes in four, one bay at a
// time. The surviving fixtures alternate between green and sodium yellow.
// Work on the existing linear-light pass, with no extra draws or textures.
const emptyAisle = tube => `
  float lamp = floor((vKrlW.z-.03)/1.38);
  float centre = .03 + 1.38*(lamp+.5);
  float bank = smoothstep(-.46,.46,vKrlW.x);
  float distanceAlong = clamp((${tube ? 'centre' : 'vKrlW.z'}+vCarOffset)*uDream.w,-10.,10.);
  float delay = .59 + .135*distanceAlong + .22*bank;
  float cut = smoothstep(delay,delay+${tube ? '.12' : '.32'},uEmptyAisle);
  float strip = floor((lamp+2.)*.25);
  vec3 phosphorus = mix(vec3(.44,1.06,.61),vec3(1.16,.74,.19),mod(strip,2.));
  vec3 light = gl_FragColor.rgb;
  ${tube ? `
    float survivor = 1.-step(.5,mod(lamp,4.));
    vec3 glow = mix(light*vec3(.71,.95,.47),phosphorus*(1.65+.6*light),survivor);
    gl_FragColor.rgb = glow*mix(1.,.004,cut*(1.-survivor));
  ` : `
    // A fluorescent pool broadens down the bulkhead and catches the
    // worn floor. Black gaps break the aisle into rooms with no walls.
    float dz = abs(vKrlW.z-(.72+5.52*strip));
    float spread = 1.-smoothstep(.05,2.18,vKrlW.y);
    float pool = 1.-smoothstep(.47+.22*spread,1.08+1.1*spread,dz);
    float luma = dot(light,vec3(.28,.58,.14));
    vec3 empty = mix(light,vec3(luma),.64);
    vec3 shade = mix(vec3(.056,.119,.095),phosphorus*1.16,pool);
    vec3 spill = phosphorus*pool*(.013+.024*spread);
    gl_FragColor.rgb = empty*mix(vec3(.76,.94,.48),shade,cut)+spill;
  `}
`;

// Anomalous cars only. Fold the light into the final linear colour, including
// the water surface and the window reflections, before the film response.
// Keep the screen and destination LEDs on their own supply.
const dreamLight = tube => `if (uEmptyAisle > 0.) {
  ${emptyAisle(tube)}
} else if (uDream.y > 0. && uDream.x > .5) {
  float kind = uDream.x;
  // The fixture centres in carriage.py are 1.38 m apart. Trip a whole tube
  // at once, but let its spill soften into the neighbouring bay below it.
  float z = ${tube ? '.03 + 1.38 * (floor((vKrlW.z-.03)/1.38)+.5)' : 'vKrlW.z'};
  float along = (z + vCarOffset) * uDream.w;
  float bank = smoothstep(-.57,.57,vKrlW.x);
  float delay = .67 + .224 * clamp(10.05-along,0.,20.1) + .34 * bank;
  float trip = uDream.y * smoothstep(delay,delay+1.04,uDream.z);
  float deep = smoothstep(1.2,9.65,along);
  float nextCar = smoothstep(10.,12.,abs(along));
  float spread = 1.-smoothstep(.15,2.15,vKrlW.y);
  float phase = abs(fract((z-.03)/5.52 + .22*bank) - .5);
  float live = 1.-smoothstep(.075,.215+.25*spread,phase);
  float lost = (1.-live) * (1.-.29*spread);
  // Dim steel away from the isolated surviving lamps. Use their reflected
  // colour on the floor and to frame the empty passage into the next car.
  vec3 tint;
  if (kind < 1.5) {
    tint = mix(vec3(.24,.43,.54),vec3(.68,1.03,1.12),live);
  } else if (kind < 2.5) {
    float red = max(deep,nextCar);
    tint = mix(vec3(.81,.89,.76),vec3(1.57,.041,.018),red);
  } else if (kind < 3.5) {
    tint = mix(vec3(.63,.59,.26),vec3(1.38,1.11,.42),live);
  } else if (kind < 5.5) {
    float cold = max(smoothstep(.13,1.28,abs(vKrlW.x)),max(deep,spread));
    tint = mix(vec3(.66,.95,1.04),vec3(.14,.76,1.29),cold);
  } else if (kind > 7.5) {
    tint = mix(vec3(.34,.49,.46),vec3(.92,1.1,.98),live);
  } else if (kind > 6.5) {
    tint = mix(vec3(.67,.67,.52),vec3(1.15,1.07,.78),live);
  } else {
    tint = mix(vec3(.71,.64,.64),vec3(1.64,.22,.075),max(deep,nextCar));
  }
  ${tube ? `
  // Keep just a trace of red in the distant emergency tubes instead of
  // letting the pre-existing outage mask swallow the end of the train.
  vec3 faded = gl_FragColor.rgb * tint * (1.-.984*lost);
  if (kind == 2. || kind == 6.) {
    faded += vec3(.46,.005,.001)*max(deep,nextCar)*live;
  }
  gl_FragColor.rgb = mix(gl_FragColor.rgb,faded,trip);` : `
  gl_FragColor.rgb *= mix(vec3(1.),tint*(1.-.51*lost),trip);`}
}`;

function addDreamLight(shader, lit) {
  if (lit.saloon && lit.lamp && !lit.tube) return;
  shader.uniforms.uDream = lit.c.dream || {value:new THREE.Vector4()};
  shader.uniforms.uEmptyAisle = lit.c.emptyAisle ??= {value:0};
  // Visibility order can change when the player turns around. Use the real
  // translation of each instanced car, not its slot in the visible array.
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCarOffset;')
    .replace('{ vKrlW=transformed; }', `
      vKrlW = transformed;
      vCarOffset = 0.;
      #ifdef USE_INSTANCING
        ${lit.n ? 'vKrlW = (instanceMatrix * vec4(transformed,1.)).xyz;' : 'vCarOffset = instanceMatrix[3].z;'}
      #endif
    `);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec4 uDream; uniform float uEmptyAisle; varying float vCarOffset;')
    .replace('#include <tonemapping_fragment>', dreamLight(lit.tube) + '\n#include <tonemapping_fragment>');
}
/** reflections are corrected for the shape of the carriage, so windows, floor and steel mirror the right things */
export const BOX = `vec3 krlBox(vec3 r){ vec3 p=vKrlW; vec3 a=(vec3(1.42,2.25,9.8)-p)/r, b=(vec3(-1.42,0.,-9.8)-p)/r; vec3 m=max(a,b); float t=max(min(min(m.x,m.y),m.z),0.); return normalize(p+r*t-vec3(0.,1.35,3.2)); }`;
export function patch(mat, { box, noDiffuse, occ, lit, extraV = '', extraF = '', uniforms, preV = '', preF = '' }) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms || {}); if (lit) { s.uniforms.uRm = RM; Object.assign(s.uniforms, SIL); s.uniforms.uLit = lit.c.lit; s.uniforms.uPass = lit.c.pass; s.uniforms.uTunnel = lit.c.tunnel || {value:new THREE.Vector4()}; s.uniforms.uOutage = lit.c.outage || {value:new THREE.Vector2()}; s.uniforms.uWl = lit.c.wl; s.uniforms.uWash = lit.c.wash ??= {value:new THREE.Vector2(0,64)}; s.uniforms.uSh = lit.c.sh; s.uniforms.uBl = lit.c.bl; s.uniforms.uEv = lit.c.ev; s.uniforms.uNk = { value: lit.c.noise }; s.uniforms.uBd = BD; s.uniforms.uTrail = trail; s.uniforms.uStain = stain; s.uniforms.uBleed = bleed }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vKrlW;\n${preV}`).replace('#include <project_vertex>', `${extraV}\n#include <project_vertex>\n{ vKrlW=transformed; }`);
    let env = THREE.ShaderChunk.envmap_physical_pars_fragment; if (box) env = env.replace('vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );', 'reflectVec=krlBox(reflectVec); vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vKrlW;\n${preF}\n${box ? BOX : ''}`).replace('#include <envmap_physical_pars_fragment>', env);
    if (noDiffuse) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', '').replace('vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );', occ ? 'vec4 lightMapTexel = krlLight( lightMap, vLightMapUv );' : 'vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );').replace('irradiance += lightMapIrradiance;', 'irradiance += mix(vec3(dot(lightMapIrradiance,vec3(.3,.59,.11))),lightMapIrradiance,.6)*vec3(.985,1.,1.02);'));
    if (extraF) s.fragmentShader = extraF(s.fragmentShader);
    if (lit) { // each carriage's own tubes, and tunnel lamps sliding past the windows
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform vec2 uWl; uniform float uLit[${lit.K}]; uniform vec4 uEv[${lit.K}]; varying vec4 vEv; varying float vLit, vRw; ${lit.n || /attribute float aCar/.test(s.vertexShader) ? '' : 'attribute float aCar;'}`).replace('#include <project_vertex>', `#include <project_vertex>\n { int kr=${lit.n ? `gl_InstanceID/${lit.n}${lit.off ? '+1' : ''}` : 'int(aCar+.5)'}; vLit=uLit[kr]; vEv=uEv[kr]; vRw=float(kr); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit; uniform vec2 uPass, uWl, uOutage, uWash; uniform vec4 uTunnel;' + (lit.lamp || lit.n ? 'varying vec4 vEv;' : '\n' + SPOOK_F)).replace(/(#include <opaque_fragment>|gl_FragColor=vec4\(outgoingLight)/, m => `{ float b=vKrlW.z-uPass.x; ${lit.saloon && !lit.lamp && !lit.n ? saloonSpill : ''} outgoingLight*=vec3(vLit)+vec3(1.,.58,.26)*${lit.lamp ? '0.' : 'uPass.y*exp(-b*b*(uPass.y>.6?.10:.9))*smoothstep(2.3,.6,vKrlW.y)'}; ${lit.lamp || lit.n ? ROOM_T : SPOOK + WET}
      // Pools of fluorescent spill stay fixed to the door bays. Let the
      // fixtures themselves go out between bays, with a soft falloff below.
      if (uOutage.x > 0.) {
        float z = vKrlW.z;
        float bay = abs(mod(z,4.82)-2.41);
        float d = smoothstep(.35,2.4,bay);
        float pool = mix(d, smoothstep(.98,1.32,bay), smoothstep(1.6,2.14,vKrlW.y));
        float dead = 1.-smoothstep(.5,4.1,abs(z-uOutage.y*2.41));
        float shade = uOutage.x * max(pool,.91*dead);
        outgoingLight *= mix(vec3(1.),vec3(.095,.19,.20),shade);
        if (uTunnel.x > 0.) {
          // Oblique tunnel lights cast the steel frames across the aisle.
          float edge = abs(mod(z + vKrlW.x*.76 + vKrlW.y*.55 + uTunnel.y, 2.41) - 1.205);
          float slit = smoothstep(.12,1.05,edge);
          float wall = 1.-smoothstep(1.7,2.15,vKrlW.y);
          outgoingLight *= mix(vec3(1.),vec3(.38,.46,.48)+vec3(.38,.52,.63)*slit,wall*uTunnel.x);
        }
        if (uTunnel.z > 0.) {
          float leak = 1.-smoothstep(.18,2.65,abs(z+uTunnel.w*6.9));
          vec3 emergency = vec3(1.55,.087,.019)*(.4+.7*leak);
          outgoingLight = mix(outgoingLight, outgoingLight*emergency + vec3(.021,.0005,.0003)*leak, uTunnel.z);
        }
      } }\n` + m)
      addDreamLight(s, lit);
    }
  }; mat.customProgramCacheKey = () => [box, noDiffuse, occ, lit && [lit.K, lit.n, lit.lamp, lit.off, lit.saloon, lit.tube].join(), preF, extraV, String(extraF)].join('|'); return mat;
}
export async function car(scene, bin, M, L, ctx, train, dark) {
  const doors = new THREE.Vector2(); // x = side (-1/+1), y = fraction open
  const [f, e] = dark ? ['_p', '_n'] : ['', '_e'];
  const [lb, lr, eb, er, fl, flr, wall, ceil, moq, st, str, grey, tan, prints, net] = await Promise.all([tex(`lm_big${f}.webp`, { ch: 1 }), tex(`lm_rest${f}.webp`, { ch: 1 }), tex(`lm_big${e}.webp`, { ch: 1 }), tex(`lm_rest${e}.webp`, { ch: 1 }), tex('floor.webp', { tile: 1, aniso: 8 }), tex('floor_r.webp', { tile: 1, data: 1 }), tex('wall.webp', { tile: 1 }), tex('ceil.webp', { tile: 1 }), tex('moquette.webp', { tile: 1, aniso: 8 }), tex('steel.webp', { tile: 1 }), tex('steel_r.webp', { tile: 1, data: 1 }), tex('grey.webp', { tile: 1 }), tex('tan.webp', { tile: 1 }), tex('prints.webp', { aniso: 8 }), tex('mesh.png', { tile: 1 })]);
  if (ctx.small) {
    // Four 2K light maps were occupying ~85 MiB with mipmaps.
    for (const map of [lb,lr,eb,er]) await compact(map, 1024)
  }
  dressSaloon(prints, train.ride.st);
  moq.repeat.set(.6, .6); const LT = { c: ctx, K: train.K, saloon: true }, LP = { ...LT, lamp: 1 }, part = {}, full = { big: { value: lb }, rest: { value: lr } }; const S = o => new THREE.MeshStandardMaterial({ envMapIntensity: 1, ...o }), T = {
    floor: S({ map: fl, color: 0xe1e8ec, roughnessMap: flr, roughness: .57, envMapIntensity: 1.43 }), wall: S({ map: wall, roughness: .5, envMapIntensity: .35 }), ceil: S({ map: ceil, roughness: .5, envMapIntensity: .3 }), moquette: S({ map: moq, color: 0xe5e1da, roughness: .94 }), grey: S({ map: grey, roughness: .5 }), board: S({ map: tan, roughness: .4 }), tan: S({ map: tan, roughness: .4 }), print: S({ map: prints, roughness: .4 }), white: S({ color: 0xd8d8d4, roughness: .4 }), blind: S({ color: 0xa9a7a0, roughness: .42, metalness: .35 }), yellow: S({ color: 0xd2a82a, roughness: .6 }), red: S({ color: 0xbc1f1b, roughness: .3 }), black: S({ color: 0x1b1b1b, roughness: .6 }), rubber: S({ color: 0x272727, roughness: .7 }), bagblack: S({ color: 0x202022, roughness: .8 }), bagblue: S({ color: 0x274488, roughness: .8 }), bagbrown: S({ color: 0x70553a, roughness: .7 }), bagred: S({ color: 0x892727, roughness: .8 }),
    steel: S({ map: st, roughnessMap: str, roughness: 1, metalness: 1 }), alu: S({ color: 0xb9babb, roughness: .30, metalness: 1 }), chrome: S({ color: 0xe4e4e2, roughness: .17, metalness: 1 }), mesh: S({ map: net, alphaTest: .5, roughness: .35, metalness: .9, side: 2 }), tube: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.9, 4.5) }), led: new THREE.MeshBasicMaterial({ map: ctx.led }), screen: new THREE.MeshBasicMaterial({ map: ctx.screen, color: new THREE.Color(1.5, 1.5, 1.5) }), strap: S({ color: 0x57524d, roughness: .6 }), ring: S({ color: 0xe6e5df, roughness: .28 }) };
  const boxed = new Set(['floor', 'steel', 'glass', 'acrylic', 'alu', 'chrome', 'ceil', 'wall', 'board']);
  for (const [k, v] of [['glass', .05], ['acrylic', .10]]) { const m = S({ color: 0x000000, roughness: .03, transparent: true, opacity: v, side: 2, depthWrite: false }); m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; T[k] = patch(m, { box: 1, noDiffuse: 1, lit: LT, uniforms: k === 'glass' ? { uGl: ctx.gl, uCk: { value: cracks() }, uPm: { value: palms() }, uHit: ctx.hit, uFog: ctx.fog, uRa: ctx.ra, uRb: ctx.rb, uMx: ctx.rm, uRon: ctx.ron } : { uGl: ctx.gl }, preV: k === 'glass' ? 'varying float vRow;' : '', extraV: k === 'glass' ? 'vRow=aCar;' : '', preF: `uniform float uGl; /* ${k} */ ${k === 'glass' ? PANE.f + REFL.f : ''}`, extraF: f => f.replace('#include <opaque_fragment>', `gl_FragColor=vec4(outgoingLight*${k === 'glass' ? 'uGl' : '.45'}+vec3(${k === 'glass' ? '0.' : '.012*min(vLit,1.)*(1.-.8*vEv.w)'}),opacity); ${k === 'glass' ? REFL.main + PANE.main : ''}`) }) }
  const leaf = train.leaf = [0, 1].map(e => { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.PlaneGeometry(.86, 1.95).translate(0, .97, (e ? 1 : -1) * 9.80), new THREE.MeshBasicMaterial({ color: 0x0c0d0e, side: 2 })); b.frustumCulled = false; g.add(b); g.matrixAutoUpdate = false; g.visible = false; scene.add(g); return g }); train.gangway(scene, patch(S({ map: st, color: 0x8b8b8a, roughnessMap: str, roughness: 1, metalness: 1 }), { box: 1, lit: LT }), m => patch(m, { lit: LT }));
  patch(T.tube, { lit: { ...LP, tube: 1 } });
  patch(T.led, { lit: LP });
  patch(T.screen, { lit: { ...LP, scr: 1 } });
  for (const [k, m] of Object.entries(M)) {
    const lm = m.lm; if (k.startsWith('proto_')) continue; const g = mesh(bin, m, k === 'screen' || k === 'led'), mt = T[k]; if (!mt) { console.warn('no material', k); continue }
    if (lm) { part[k] = lm; mt.lightMap = lm === 'big' ? eb : er; mt.lightMapIntensity = 6 * Math.PI }
    if (KIND[k]) mt.defines.KRM = KIND[k]; if (mt.isMeshStandardMaterial && k !== 'glass' && k !== 'acrylic') patch(mt, { lit: LT, box: boxed.has(k), noDiffuse: !!lm, occ: !!lm, preV: lm ? 'attribute float aCar; varying float vCar;' : '', extraV: lm ? 'vCar=aCar;' : '', preF: lm ? OCC(train.K) : '', uniforms: lm ? { uFull: full[lm], uOcc: { value: train.occ } } : {}, extraF: lm ? f => f.replace('#include <lights_fragment_end>', `{ float occ=clamp(dot(krlLight(lightMap,vLightMapUv).rgb,vec3(3.2)),.10,1.); radiance*=occ; }\n#include <lights_fragment_end>`) : '' });
    finishCarriage(mt, k, doors);
    const geo = tagDoors(metres(g), k); if (LEAF.has(k)) split(geo, mt, leaf); const o = train.add(scene, geo, mt, k === 'glass' || k === 'acrylic' ? 5 : 0); o.name = k; if (k === 'screen') T.scr = o;
  }
  train.exterior = platformSide(scene, train, doors, st, ctx);
  const detailed = fittings(prints);
  train.add(scene, detailed.geometry, patch(detailed.material, { lit: LT })).name = 'fittings';
  const K = train.K, n = L.straps.length, base = L.straps.map(s => new THREE.Matrix4().makeRotationY(s[2] ? 0 : Math.PI / 2).setPosition(s[0], 1.9, -s[1])), hold = new THREE.InstancedBufferAttribute(new Float32Array(n * K), 1), ph = new THREE.InstancedBufferAttribute(new Float32Array(n * K).map((_, i) => (i % n) * 1.7 % 6.3), 1), sm = [], far = []; let LS = .2; const V = () => `{ int i0=int(mod(iPh*7.,4.)), i1=int(mod(iPh*11.+1.,4.)); vec4 w=mix(uPd[i0],uPd[i1],fract(iPh*3.7))*(1.-iHold)*(.80+.40*fract(iPh*5.3)); float len=-transformed.y; vec2 o=w.xy*len+w.zw*max(len-${LS.toFixed(3)},0.); transformed.xz+=o*mat2(instanceMatrix[0].xz,instanceMatrix[2].xz); transformed.y+=dot(o,o)*.5/max(len,.05); }`;
  for (const k of ['strap', 'ring']) { const g = mesh(bin, M['proto_' + k]), geo = g.lods[0], P = geo.attributes.position, F = new Float32Array(P.count * 3), v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) v.fromBufferAttribute(P, i).applyMatrix4(g.S).toArray(F, i * 3); geo.setAttribute('position', new THREE.BufferAttribute(F, 3)); if (k === 'strap') { let y = 0; for (let i = 1; i < F.length; i += 3) y = Math.min(y, F[i]); LS = -y } if (k === 'ring') { geo.computeBoundingBox(); const b = geo.boundingBox, z = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), th = Math.min(z.x, z.z) / 2, thin = z.x < z.z, ring = (a, b) => { const t = new THREE.TorusGeometry((thin ? z.z : z.x) / 2 - th, th, a, b); t.scale(1, z.y / (thin ? z.z : z.x), 1); if (thin) t.rotateY(Math.PI / 2); t.translate(c.x, c.y, c.z); return t }, t = ring(...(train.D < 3 ? [9, 36] : [9, 40])); geo.userData.far = ring(5, 14); for (const n of ['position', 'normal', 'uv']) geo.setAttribute(n, t.attributes[n]); geo.setIndex(t.index); geo.clearGroups() } geo.setAttribute('iHold', hold); geo.setAttribute('iPh', ph);
    const o = new THREE.InstancedMesh(geo, patch(T[k], { box: 0, lit: { ...LT, n }, uniforms: { uPd: ctx.pend }, preV: 'uniform vec4 uPd[4]; attribute float iHold; attribute float iPh;', extraV: V() }), n * K); base.forEach((m, i) => o.setMatrixAt(i, m));
    // The priority bays have amber grab loops. The remaining nylon yellows at different rates.
    const amber = new THREE.Color(k === 'strap' ? 0xffbe5a : 0xffab3d), white = new THREE.Color();
    for (let i = 0; i < n * K; i++) {
      const j = i % n, end = Math.abs(L.straps[j][1]) > 7.9;
      o.setColorAt(i, end ? amber : white.setRGB(1, .98, .83 + .16 * (j * .618 % 1)));
    }
    o.frustumCulled = false; o.count = n; scene.add(o); sm.push(o);
    // straps in the other cars: nobody holds them, and from here a simple ring is enough
    const fg = geo.userData.far || geo.clone(); fg.setAttribute('iHold', new THREE.InstancedBufferAttribute(new Float32Array(n * (K - 1)), 1)); fg.setAttribute('iPh', ph); const f = new THREE.InstancedMesh(fg, patch(T[k].clone(), { box: 0, lit: { ...LT, n, off: 1 }, uniforms: { uPd: ctx.pend }, preV: 'uniform vec4 uPd[4]; attribute float iHold; attribute float iPh;', extraV: V() }), n * (K - 1)); f.instanceColor = o.instanceColor; f.instanceMatrix.setUsage(THREE.DynamicDrawUsage); f.frustumCulled = false; f.count = 0; scene.add(f); far.push(f); { const r = new THREE.InstancedMesh(fg, o.material, n); base.forEach((m, i) => r.setMatrixAt(i, m)); r.instanceColor = o.instanceColor; r.frustumCulled = false; r.layers.set(3); scene.add(r) } } const scr = T.scr; delete T.scr; return { doors, lights: { full: { big: lb, rest: lr }, bare: { big: eb, rest: er } }, mesh: sm, far, n, base, hold, T, part, full, screen: scr }
}

const LEAF = new Set(['steel', 'glass', 'rubber', 'chrome']);
function metres({ lods: [g], S }) { const P = g.attributes.position, F = new Float32Array(P.count * 3), v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) v.fromBufferAttribute(P, i).applyMatrix4(S).toArray(F, i * 3); g.setAttribute('position', new THREE.BufferAttribute(F, 3)); return g }
/** the sliding end doors stand open between cars; their leaves are kept apart for the two ends of the train */
function split(g, mat, leaf) {
  const P = g.attributes.position.array, I = g.index.array, keep = [], cut = [[], []]; for (let i = 0; i < I.length; i += 3) { const t = [I[i], I[i + 1], I[i + 2]]; (t.every(a => Math.abs(P[a * 3]) < .432 && Math.abs(P[a * 3 + 2]) > 9.68 && P[a * 3 + 1] < 1.94) ? cut[P[t[0] * 3 + 2] > 0 ? 1 : 0] : keep).push(...t) }
  g.setIndex(keep); cut.forEach((c, e) => { if (!c.length) return; const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(c); const o = new THREE.Mesh(q, mat); o.frustumCulled = false; if (mat.transparent) o.renderOrder = 5; leaf[e].add(o) })
}
