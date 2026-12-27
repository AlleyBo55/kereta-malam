import { applySaloonSurface } from './saloon-surface.js'
import * as THREE from 'three';

export const DOORS = [-7.23, -2.41, 2.41, 7.23];
// Both sides of a leaf, the centre seal and the glass must slide as one.
export const DOOR_SLIDE = 'transformed.z += aLeaf*.642*clamp(uDoor.y,0.,1.)*step(.5,transformed.x*uDoor.x);';

// Sides of the four pairs of saloon doors in each car.bin. The cab door is separate.
// Only the two steel panels share vertices at the meeting edge. Split that weld
// before assigning directions so triangles never get stretched across the opening.
const sliding = new Set(['steel', 'rubber', 'glass', 'black', 'print']);
export function tagDoors(g, key) {
  if (!sliding.has(key)) return g;
  if (key === 'steel') {
    g = g.toNonIndexed();
    g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  }
  const p = g.attributes.position, d = new Int8Array(p.count);
  for (let t = 0; t < g.index.count; t += 3) {
    const i = g.index.getX(t), j = g.index.getX(t + 1), k = g.index.getX(t + 2);
    if (Math.abs(p.getX(i)) < 1.425) continue;
    const z = (p.getZ(i) + p.getZ(j) + p.getZ(k)) / 3;
    const offset = z - (Math.floor(z / 4.82) + .5) * 4.82;
    if (Math.abs(offset) > (key === 'steel' ? .651 : .55)) continue;
    // The centre weather seal belongs to one leaf. The side jambs stay put.
    d[i] = d[j] = d[k] = offset < -.009 ? -1 : 1;
  }
  g.setAttribute('aLeaf', new THREE.BufferAttribute(d, 1));
  return g;
}

// Update the original PBR inputs, retaining baked occlusion, carriage lights,
// reflected people, wet floors and the director's material transformations.
const finish = {
  steel: `
    vec2 q = vec2(pressZ,vKrlW.y);
    float edge = abs(mod(q.x,4.82)-2.41);
    float finger = texture2D(uNk,q*vec2(.043,.08)).g;
    float grain = texture2D(uNk,q*vec2(.10,2.1)).r;
    float touch = smoothstep(.52,.91,finger)*(1.-smoothstep(.06,.62,abs(q.y-1.12)));
    // Brushing changes direction across the two pressed door skins.
    float passBand=1.-smoothstep(.006,.17,abs(edge-.49));
    float oil=passBand*touch;
    roughnessFactor+=.10*oil-.065*passBand;
    float grime = 1.-smoothstep(-.05,.54,q.y+(finger-.5)*.11);
    roughnessFactor = clamp(roughnessFactor+.10*touch+.12*grime+.14*(grain-.5),.24,.8);
    diffuseColor.rgb *= vec3(.97,.99,1.)*(.95+.10*grain-.14*touch-.33*grime);
    // Rubber seals occlude the brushed steel where the panel rolls in.
    vec2 pane=abs(vec2(edge-.325,q.y-1.27));
    float gasket=length(max(pane-vec2(.03,.29),0.))-.15;
    diffuseColor.rgb *= .57+.43*smoothstep(.0,.044,min(edge,abs(edge-.65)));
    diffuseColor.rgb *= 1.-.52*(1.-smoothstep(.0,.031,gasket))*step(1.42,abs(vKrlW.x)); `,
  floor: `
    vec2 q=vKrlW.xz;
    float centre = abs(q.x);
    float doorway = 1.-smoothstep(.54,.79,abs(mod(q.y,4.82)-2.41));
    float scuff = texture2D(uNk,q*vec2(.45,.28)).r;
    float patchiness = texture2D(uNk,q*.048).b*.7+.30*scuff;
    float damp = smoothstep(.64,.81,patchiness)*doorway*smoothstep(.18,1.1,centre);
    float tracks = 1.-smoothstep(.14,.50,abs(centre-.19)+.09*(patchiness-.5));
    float rim = mix(.89,1.40,doorway)-centre;
    // Fine aggregate and shoe-polished traffic lanes, darker along the kick rail.
    diffuseColor.rgb *= (.78+.40*scuff+.045*tracks-.25*damp)*(.26+.74*smoothstep(-.05,.28,rim));
    roughnessFactor *= 1.29-.18*tracks-.47*damp+.43*(patchiness-.5);
    // The seat ends cast a narrow contact shadow on the aisle. Soften the
    // long shadow towards the centre, where both banks light the floor.
    float end=abs(abs(mod(q.y+2.41,4.82)-2.41)-1.64);
    diffuseColor.rgb *= 1.-.45*(1.-smoothstep(.0,.085,end))*smoothstep(.55,.78,centre);
    // The platform casts a widening patch of colder light through the door.
    float depth=1.42-uDoor.x*q.x;
    float beam=1.-smoothstep(.52*uDoor.y,.66*uDoor.y+.26*depth+.02,abs(mod(q.y,4.82)-2.41));
    totalEmissiveRadiance += diffuseColor.rgb*vec3(.52,1.,1.23)*beam*uDoor.y*exp(-1.8*depth); `,
  moquette: `
    float z=abs(vKrlW.z), x=abs(vKrlW.x);
    float mid=z-(z>7.9?8.76:z>2.4?4.82:0.);
    float seam=abs(fract(mid/.46)-.5)*.46;
    vec3 pile=texture2D(uNk,vMapUv*2.23).rgb;
    #ifdef KRL_COMPACT
      float nap=pile.b;
    #else
      float nap=texture2D(uNk,vMapUv*vec2(.13,.055)).g;
    #endif
    float fold=1.-smoothstep(.0,.052,abs(x-1.224)+abs(vKrlW.y-.404));
    float bleach=(1.-smoothstep(.02,.25,abs(x-.803)))*smoothstep(.015,.15,seam);
    vec3 c=diffuseColor.rgb;
    // Darker cloth identifies the three priority seats at each end.
    if (z>7.9) c=mix(c.bgr*vec3(.85,1.45,.58),vec3(.045,.083,.125),.36);
    c=mix(c,vec3(.36,.25,.20),.09*bleach);
    float hollow=1.-smoothstep(.0,.185,abs(seam-.22));
    float welt=1.-smoothstep(.001,.014,abs(seam-.012));
    // Compressed pile has a lighter, smoother nap. The crease stays
    // dark where the cushions meet, especially below the backrest.
    float worn=hollow*(.44+.56*nap)*smoothstep(.375,.45,vKrlW.y);
    c=mix(c,vec3(.24,.125,.086),.085*worn);
    diffuseColor.rgb=c*(.73+.37*pile.g+.17*nap-.62*fold-.08*hollow+.12*welt)*(.39+.61*smoothstep(.0,.018,seam));
    roughnessFactor=clamp(roughnessFactor-.14*worn+.14*(pile.r-.5),.68,1.); `,
  ceil: `
    float join=abs(mod(vKrlW.z+1.205,2.41)-1.205);
    float aged=texture2D(uNk,vKrlW.xz*.041).b;
    diffuseColor.rgb *= (1.-.32*(1.-smoothstep(.001,.006,join)))*mix(vec3(.89,.90,.85),vec3(1.),aged);
    roughnessFactor += .13*(aged-.5); `,
  chrome: `
    float handling = texture2D(uNk,vKrlW.xy*.17+vKrlW.z*.38).r;
    roughnessFactor += .14*handling*(1.-smoothstep(.2,.61,abs(vKrlW.y-1.28)));
    diffuseColor.rgb *= .86+.15*handling; `,
  wall: `
    float dirt=texture2D(uNk,(vKrlW.xy+vKrlW.zy)*.06).g;
    float sill=1.-smoothstep(.0,.066,abs(vKrlW.y-.904));
    float rebate=1.-smoothstep(.006,.072,abs(abs(mod(vKrlW.z,4.82)-2.41)-.687));
    diffuseColor.rgb*=1.-(.26*sill+.32*rebate)*smoothstep(.98,1.39,abs(vKrlW.x));
    diffuseColor.rgb*=1.-vec3(.23,.25,.31)*(1.-smoothstep(.0,.39,vKrlW.y))*dirt;
    roughnessFactor+=.11*(dirt-.5); `
};

// No new samplers. The noise is shared with the film effects, but the marks are
// attached to the physical glass, never to the camera or reflected image.
const glassPatina = `{
  vec2 filmUV=vec2(pressZ+vKrlW.x*.31,vKrlW.y);
  float wipe=texture2D(uNk,filmUV*vec2(.045,.087)).r;
  float streak=texture2D(uNk,filmUV*vec2(.86,.016)).b;
  float edge=1.-smoothstep(.012,.161,min(abs(vKrlW.y-.943),abs(vKrlW.y-1.761)));
  // Pressure marks live near the rubber seal. At a shallow angle the
  // two surfaces of the laminate pick up the cool platform light.
  float grazing=1.-abs(normalize(cameraPosition-vKrlW).x);
  float grease=clamp((.4*wipe+.33*streak+.28*edge-.41)*.155,0.,.075);
  gl_FragColor.rgb*=vec3(.94,1.,.99)*(1.-.26*edge);
  gl_FragColor.rgb+=vec3(.015,.027,.025)*grazing*(.4+streak)*vLit;
  gl_FragColor.rgb=gl_FragColor.rgb*(1.-grease)+vec3(.13,.145,.14)*grease*vLit;
  #ifndef KRL_COMPACT
    // Moisture clings to the cooler edge of the pane. Each droplet has
    // a dark meniscus and a pin of light facing the nearest ceiling tube.
    // Cells live on the glass, with a real-world 31 x 42 mm spacing.
    vec2 grid=filmUV*vec2(32.,24.);
    vec2 deriv=fwidth(grid);
    vec3 seed=texture2D(uNk,(floor(grid)+.5)/256.).rgb;
    vec2 local=(fract(grid)-.5-(seed.xy-.5)*.62)*vec2(1.,1.32);
    float radius=.035+.098*seed.y;
    float aa=clamp(.46*max(deriv.x,deriv.y),.006,.22);
    float lens=1.-smoothstep(radius-aa,radius+aa,length(local));
    float glint=1.-smoothstep(.01,.038+aa,length(local-vec2(-.24,.50)*radius));
    float beads=smoothstep(.63,.92,seed.z+.42*edge+.22*streak-.17)
                *(1.-smoothstep(.06,.22,aa))*(.24+.76*edge);
    gl_FragColor.rgb*=1.-.40*lens*beads;
    gl_FragColor.rgb+=vec3(.51,.70,.74)*glint*beads*vLit;
    grease+=.33*beads*lens;
  #endif
  gl_FragColor.a+=grease*(1.-gl_FragColor.a);
}`;

// Interpolate the colour of the two banks, one bay at a time. Fill light
// spreads further at floor level. This multiplies the baked irradiance only.
export const saloonSpill = `{
  float side = smoothstep(-.95,.95,vKrlW.x);
  float row = (vKrlW.z-.03)/1.38;
  float spread = .22+.16*clamp(2.18-vKrlW.y,0.,2.);
  float pool = 1.-smoothstep(.09,.34+spread,abs(fract(row)-.5));
  float weak = 1.-smoothstep(.15,.56+spread,abs(row-2.5));
  float warm = .5+.5*mix(sin(row*1.42+4.),sin(row*1.42-.3),side);
  // The narrow strips wash the upper walls. A seat receives predominantly
  // indirect light. Keep the toe of the kick plate out of the direct pool.
  float high = smoothstep(.53,2.08,vKrlW.y);
  float dim = .72+.21*pool+.072*sin(.8*row+side*1.6)-.33*weak*side;
  vec3 bank=mix(vec3(.86,1.01,1.065),vec3(1.055,1.012,.925),warm);
  float skirt=1.-smoothstep(.0,.34,vKrlW.y);
  float bay=abs(mod(vKrlW.z,4.82)-2.41);
  float toe=skirt*smoothstep(.52,.95,abs(vKrlW.x))*smoothstep(.52,.88,bay);
  outgoingLight*=bank*dim*(1.+.25*high-.53*toe);
}`;
// The directly visible tubes have darkened ends and different replacement dates.
const tube = `{
  float u=(vKrlW.z-.03)/1.38;
  float j=floor(u), d=abs(fract(u)-.5);
  float age=.5+.5*sin((j+.5)*1.42+(vKrlW.x>0.?-.3:4.));
  float low=step(2.,j)*step(j,2.)*step(0.,vKrlW.x);
  diffuseColor.rgb*=mix(vec3(.78,.96,1.),vec3(.96,.95,.81),age)*(.98+.15*sin(.8*(j+.5)+step(0.,vKrlW.x)*1.6))
    *(1.-.87*low)*(1.-.84*smoothstep(.35,.442,d));
}`;

// The baked environment already contains the fixtures. Only add the narrow
// part of the tube reflection that the filtered panorama loses on metal.
const lampFinish = {
  floor:[.142,.29], steel:[.095,.25], chrome:[.048,1.24], alu:[.075,.52]
}

// Fine surface slopes break up the baked reflection without moving the
// diffuse light. Filtered texture samples average back to flat at distance.
const relief = {
  floor: `
    vec2 ripple=texture2D(uNk,vKrlW.xz*vec2(.24,.14)).rg-.5;
    #ifdef KRL_COMPACT
      vec2 grain=ripple.yx*.65;
    #else
      vec2 grain=texture2D(uNk,vKrlW.xz*1.9).gb-.5;
    #endif
    vec2 slope=(.012*ripple+.024*grain)*smoothstep(.08,.29,roughnessFactor);
    normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y));`,
  steel: `
    vec2 panel=vec2(pressZ,vKrlW.y);
    vec2 brush=texture2D(uNk,panel*vec2(.059,1.39)).gb-.5;
    #ifdef KRL_COMPACT
      float rolled=brush.y;
    #else
      float rolled=texture2D(uNk,panel*.014).r-.5;
    #endif
    normal=normalize(normal+mat3(viewMatrix)*vec3(0.,.039*brush.x+.015*rolled,.009*brush.y));`
}
function lampReflection(key) {
  const [width,energy]=lampFinish[key]
  return `{
    vec3 eye=normalize(vViewPosition);
    vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
    float height=max(.02,2.145-vKrlW.y);
    float hit=height/max(.015,ray.y);
    vec2 p=vKrlW.xz+ray.xz*hit;
    float across=abs(abs(p.x)-.57);
    float width=.021+hit*${width}*(.52+roughnessFactor);
    float row=(p.y-.03)/1.38;
    float along=abs(fract(row)-.5);
    float bank=(1.-smoothstep(.31,.48,along))*(1.-smoothstep(9.28,9.66,abs(p.y)));
    bank*=1.-.87*step(0.,p.x)*(1.-smoothstep(.38,.52,abs(row-2.5)));
    float peak=width/(width+across*across/width);
    float sheen=1.-clamp(dot(eye,normal),0.,1.);
    float lobe=peak*peak*bank*smoothstep(.01,.23,ray.y)/(1.+hit*.34);
    float occlusion=smoothstep(.014,.14,dot(outgoingLight,vec3(.27,.59,.14)));
    ${key==='floor'?`
      float polished=1.-smoothstep(.23,.45,roughnessFactor);
      float clear=1.-smoothstep(.59,.86,abs(vKrlW.x));
      lobe*=clear*(.13+polished*.9)*(.69+.73*zone);
    `:''}
    outgoingLight+=vec3(.93,.99,1.)*lobe*${energy}*(.27+.73*sheen*sheen)*occlusion;
  }`
}

// Keep the same shader variant for all materials that need no extra finish.
export function finishCarriage(mat, key, doors, compact=false, map=null) {
  const moves = sliding.has(key), surface = finish[key];
  if (!moves && !surface && !lampFinish[key] && key !== 'board' && key !== 'tube') return;
  const base = mat.onBeforeCompile, cache = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => {
    base(s, r);
    if(compact) (s.defines ??= {}).KRL_COMPACT=1;
    if (moves || key === 'floor') s.uniforms.uDoor = { value: doors };
    if (key === 'floor') s.fragmentShader = 'uniform vec2 uDoor;\n' + s.fragmentShader;
    if (moves) {
      // Move the brushed grain, grime and window condensation with the
      // sliding leaf. Light and reflections still sample its new position.
      if(key==='steel' || key==='glass') {
        s.vertexShader='varying float pressZ;\n'+s.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\npressZ=position.z;')
        s.fragmentShader='varying float pressZ;\n'+s.fragmentShader
      }
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        uniform vec2 uDoor; attribute float aLeaf;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${DOOR_SLIDE}`);
    }
    if (surface) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { ${surface} }`);
    if (relief[key]) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { ${relief[key]} }`);
    applySaloonSurface(s,key,map)
    if(lampFinish[key] && (key!=='floor'||map)) s.fragmentShader=s.fragmentShader.replace(saloonSpill,lampReflection(key)+saloonSpill)
    if (key === 'tube') s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      ${tube}`);
    if (key === 'glass') s.fragmentShader = s.fragmentShader.replace('#include <tonemapping_fragment>', `${glassPatina}
      #include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey = () => cache + '|car-' + key + (compact?'|compact':'') + (map?'|finish':'');
}
