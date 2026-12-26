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
    vec2 q = vKrlW.zy;
    float edge = abs(mod(q.x,4.82)-2.41);
    float finger = texture2D(uNk,q*vec2(.043,.08)).g;
    float grain = texture2D(uNk,q*vec2(.14,4.8)).r;
    float touch = smoothstep(.52,.91,finger)*(1.-smoothstep(.06,.62,abs(q.y-1.12)));
    float grime = 1.-smoothstep(-.05,.54,q.y+(finger-.5)*.11);
    roughnessFactor = clamp(roughnessFactor*.88+.10*touch+.085*grime+.09*(grain-.5),.16,.8);
    diffuseColor.rgb *= vec3(.95,.99,1.)*(.91+.16*grain-.22*touch-.33*grime);
    diffuseColor.rgb *= .66+.34*smoothstep(.0,.05,min(edge,abs(edge-.65))); `,
  floor: `
    vec2 q=vKrlW.xz;
    float centre = abs(q.x);
    float doorway = 1.-smoothstep(.54,.79,abs(mod(q.y,4.82)-2.41));
    float scuff = texture2D(uNk,q*vec2(.45,.28)).r;
    float patchiness = texture2D(uNk,q*.048).b*.7+.30*scuff;
    float damp = smoothstep(.64,.81,patchiness)*doorway*smoothstep(.18,1.1,centre);
    float tracks = 1.-smoothstep(.14,.50,abs(centre-.19)+.09*(patchiness-.5));
    float rim = mix(.93,1.29,doorway)-centre;
    // Fine aggregate and shoe-polished traffic lanes, darker along the kick rail.
    diffuseColor.rgb *= (.83+.30*scuff+.07*tracks-.24*damp)*(.54+.46*smoothstep(-.20,.27,rim));
    roughnessFactor *= 1.19-.25*tracks-.43*damp+.25*(patchiness-.5);
    // The platform casts a widening patch of colder light through the door.
    float depth=1.42-uDoor.x*q.x;
    float beam=1.-smoothstep(.52*uDoor.y,.66*uDoor.y+.26*depth+.02,abs(mod(q.y,4.82)-2.41));
    totalEmissiveRadiance += diffuseColor.rgb*vec3(.52,1.,1.23)*beam*uDoor.y*exp(-1.8*depth); `,
  moquette: `
    float z=abs(vKrlW.z), x=abs(vKrlW.x);
    float mid=z-(z>7.9?8.76:z>2.4?4.82:0.);
    float seam=abs(fract(mid/.46)-.5)*.46;
    float pile=texture2D(uNk,vMapUv*3.25).g;
    float fold=1.-smoothstep(.0,.052,abs(x-1.224)+abs(vKrlW.y-.404));
    float bleach=(1.-smoothstep(.02,.25,abs(x-.803)))*smoothstep(.015,.15,seam);
    vec3 c=diffuseColor.rgb;
    // Darker cloth identifies the three priority seats at each end.
    if (z>7.9) c=mix(c.bgr*vec3(.85,1.45,.58),vec3(.045,.083,.125),.36);
    c=mix(c,vec3(.36,.25,.20),.09*bleach);
    diffuseColor.rgb = c*(.86+.25*pile-.48*fold)*(.59+.41*smoothstep(.0,.018,seam)); `,
  ceil: `
    float join=abs(mod(vKrlW.z+1.205,2.41)-1.205);
    float aged=texture2D(uNk,vKrlW.xz*.041).b;
    diffuseColor.rgb *= (1.-.28*(1.-smoothstep(.001,.005,join)))*mix(vec3(.82,.86,.81),vec3(1.),aged);
    roughnessFactor += .13*(aged-.5); `,
  chrome: `
    float handling = texture2D(uNk,vKrlW.xy*.17+vKrlW.z*.38).r;
    roughnessFactor += .12*handling*(1.-smoothstep(.2,.61,abs(vKrlW.y-1.28)));
    diffuseColor.rgb *= .94+.10*handling; `,
  wall: `
    float dirt=texture2D(uNk,(vKrlW.xy+vKrlW.zy)*.06).g;
    diffuseColor.rgb*=1.-vec3(.23,.25,.31)*(1.-smoothstep(.0,.39,vKrlW.y))*dirt;
    roughnessFactor+=.11*(dirt-.5); `
};

// No new samplers. The noise is shared with the film effects, but the marks are
// attached to the physical glass, never to the camera or reflected image.
const glassPatina = `{
  vec2 filmUV=vKrlW.zy+vec2(vKrlW.x*.31,0.);
  float wipe=texture2D(uNk,filmUV*vec2(.045,.087)).r;
  float streak=texture2D(uNk,filmUV*vec2(.86,.016)).b;
  float edge=1.-smoothstep(.012,.161,min(abs(vKrlW.y-.943),abs(vKrlW.y-1.761)));
  float grease=clamp((.42*wipe+.34*streak+.18*edge-.42)*.17,0.,.07);
  gl_FragColor.rgb=gl_FragColor.rgb*(1.-grease)+vec3(.13,.145,.14)*grease*vLit;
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
  float dim = .67+.22*pool+.09*sin(.8*row+side*1.6)-.43*weak*side;
  outgoingLight*=mix(vec3(.77,1.00,1.07),vec3(1.11,1.00,.79),warm)*dim;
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

// Keep the same shader variant for all materials that need no extra finish.
export function finishCarriage(mat, key, doors) {
  const moves = sliding.has(key), surface = finish[key];
  if (!moves && !surface && key !== 'tube') return;
  const base = mat.onBeforeCompile, cache = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => {
    base(s, r);
    if (moves || key === 'floor') s.uniforms.uDoor = { value: doors };
    if (key === 'floor') s.fragmentShader = 'uniform vec2 uDoor;\n' + s.fragmentShader;
    if (moves) {
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        uniform vec2 uDoor; attribute float aLeaf;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${DOOR_SLIDE}`);
    }
    if (surface) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { ${surface} }`);
    if (key === 'tube') s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      ${tube}`);
    if (key === 'glass') s.fragmentShader = s.fragmentShader.replace('#include <tonemapping_fragment>', `${glassPatina}
      #include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey = () => cache + '|car-' + key;
}
