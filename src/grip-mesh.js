import * as THREE from 'three'
import { count, profile } from './grip-profile.js'

// One CAD bake per train. Keep the keeper and the two faces of the steel
// fastener in the belt batch. The material index occupies a single byte.
function hardware() {
  const bytes = Uint8Array.from(atob(profile), c => c.charCodeAt(0))
  const data = new DataView(bytes.buffer)
  const p = new Float32Array(count * 3), n = new Int8Array(count * 3), part = new Uint8Array(count)
  for (let i = 0; i < count; i++) {
    const start = i * 10
    for (let j = 0; j < 3; j++) {
      p[3*i+j] = data.getInt16(start + 2*j, true) * .00001
      n[3*i+j] = data.getInt8(start + 6+j)
    }
    part[i] = data.getUint8(start + 9)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(p, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true))
  g.setAttribute('aGrip', new THREE.BufferAttribute(part, 1))
  const index = new Uint16Array((data.byteLength-count*10)/2)
  for (let i = 0; i < index.length; i++) index[i] = data.getUint16(count*10+i*2, true)
  g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}

// Preserve the original 52 mm radius and the lower arc in the rider's hand.
// Widen the crown where it disappears into the keeper and flatten its sides.
function loop(stations, sides) {
  const p = [], n = [], index = []
  for (let i = 0; i < stations; i++) {
    const angle = 2 * Math.PI * i / stations
    const x = Math.sin(angle), y = Math.cos(angle)
    const crown = Math.max(0, (y - .74) / .26) ** 2
    const depth = .0085 + .0014 * crown
    for (let j = 0; j < sides; j++) {
      const section = 2 * Math.PI * j / sides
      const u = Math.cos(section), v = Math.sin(section)
      const r = .052 + u * .0085
      p.push(r*x, r*y*1.08 - .24012, v*depth)
      n.push(u*x, u*y / 1.08, v*.0085/depth)
      const a = i*sides, b = (i+1)%stations*sides, next = (j+1)%sides
      index.push(a+j, a+next, b+j, b+j, a+next, b+next)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3))
  g.normalizeNormals()
  g.setAttribute('aGrip', new THREE.BufferAttribute(new Uint8Array(stations*sides).fill(3), 1))
  g.setIndex(index)
  return g
}

export function gripGeometry(kind, small, far = false) {
  if (kind === 'ring') return far ? loop(14, 5) : small ? loop(20, 6) : loop(28, 8)
  if (!far) return hardware()
  // Reflections and adjacent cars never need a second set of tiny fasteners.
  const g = new THREE.BoxGeometry(.028, .188, .01).translate(0, -.094, 0)
  g.setAttribute('aGrip', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count), 1))
  return g
}

const preV = `
  uniform vec4 uPd[4];
  attribute float iHold, iPh, aGrip;
  varying vec4 vGrip;
`

// The four simulated pendulums live in train space. Rotate each local hanging
// section about its pin instead of shearing its vertices as the train brakes.
const extraV = `
  vGrip = vec4(position*1000., aGrip);
  {
    int i0=int(mod(iPh*7.,4.)), i1=int(mod(iPh*11.+1.,4.));
    vec4 w=mix(uPd[i0],uPd[i1],fract(iPh*3.7))*(1.-iHold)*(.80+.40*fract(iPh*5.3));
    mat2 local=mat2(instanceMatrix[0].xz,instanceMatrix[2].xz);
    vec2 swing=w.xy*local;
    // The transverse bars over the doorways use shorter webbing. Pull
    // the entire keeper up as one piece. The long side straps retain
    // their original reach so they still close into the riders' hands.
    float lift=.095*abs(instanceMatrix[0].x);
    float pin=.185-lift;
    transformed.y+=lift*smoothstep(.036,.140,-transformed.y);
    bool ring=aGrip>2.5;
    vec3 rod=normalize(vec3(swing.x,-1.,swing.y));
    vec2 lag=w.zw*local;
    vec3 axis=ring ? normalize(rod+vec3(lag.x,0.,lag.y)) : rod;
    float t=transformed.y+(ring ? pin : 0.);
    float offset=dot(axis.xz,transformed.xz);
    vec3 turned=vec3(transformed.xz-axis.xz*(t+offset/(1.-axis.y)),offset-axis.y*t).xzy;
    // The upper fold stays wrapped around the pipe.
    if (t<-.019 || ring) {
      transformed=ring ? rod*pin+turned : turned;
      #ifndef FLAT_SHADED
        float tilt=dot(axis.xz,normal.xz);
        vec3 dir=vec3(normal.xz-axis.xz*(normal.y+tilt/(1.-axis.y)),tilt-axis.y*normal.y).xzy;
        vNormal=normalize(normalMatrix*mat3(instanceMatrix)*dir);
      #endif
    }
  }`

// Material detail in millimetres. Filter the stitch and mould lines using
// their pixel footprint so they dissolve in the distance without shimmer.
const finish = `
  {
    vec3 p=vGrip.xyz;
    float w=max(.15,max(fwidth(p.x),fwidth(p.y)));
    float sideWidth=fwidth(p.z);
    float edge=abs(p.x);
    float detail=1.-smoothstep(.6,2.3,w);
    if (vGrip.w<.5) {
      float stitch=(1.-smoothstep(.3,.45+w*.6,abs(edge-10.7)))
                   *smoothstep(.1,.23,abs(fract(p.y*.24)-.5));
      float ribs=abs(fract((p.y+.22*p.x)*.69)-.5);
      float border=smoothstep(9.3,11.,edge);
      float shade=.69+.31*smoothstep(0.,9.,min(-p.y-9.,p.y+143.));
      diffuseColor.rgb*=(1.09-.38*border+detail*1.12*stitch+(1.-smoothstep(.2,.7,w))*.35*(ribs-.25))*shade;
      roughnessFactor=.74;
    } else if (vGrip.w<1.5) {
      float seat=length(p.xy+vec2(0.,160.));
      float lip=1.-smoothstep(.42,.66+w,abs(p.y+173.));
      float inset=1.-smoothstep(6.2,8.5,seat);
      diffuseColor.rgb*=.65-.42*inset-.27*detail*lip;
      roughnessFactor=.41;
    } else if (vGrip.w<2.5) {
      float pit=1.-smoothstep(1.,1.7+w*.45,length(p.xy+vec2(0.,160.)));
      diffuseColor.rgb=vec3(.61,.60,.56)*(1.-.86*pit);
      roughnessFactor=.28+.26*pit;
      metalnessFactor=.87;
    } else {
      float shade=(1.-smoothstep(16.,28.,edge))*smoothstep(-199.,-187.,p.y);
      float seam=1.-smoothstep(.12,.32+sideWidth,abs(p.z));
      float palm=1.-smoothstep(-300.,-263.,p.y);
      diffuseColor.rgb*=1.-.50*shade-.12*detail*seam-.075*palm;
      roughnessFactor=.27-.09*palm+.17*shade;
    }
  }`

export const gripShader = {
  preV, extraV, preF: 'varying vec4 vGrip;',
  extraF: s => s.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + finish)
}

// The short benches end 40 mm shy of the door rail on both ends of each
// side. Press four bevelled sleeves over the cut ends in the chrome batch.
export function joinRails(geo) {
  const sleeve = new THREE.LatheGeometry([
    new THREE.Vector2(.0125, -.038), new THREE.Vector2(.017, -.035),
    new THREE.Vector2(.017, .035), new THREE.Vector2(.0125, .038)
  ], 12).rotateX(Math.PI/2)
  const {position, normal, uv} = sleeve.attributes
  const extra = position.count * 4
  for (const [name, attr] of Object.entries(geo.attributes)) {
    const array = new attr.array.constructor((attr.count + extra) * attr.itemSize)
    array.set(attr.array)
    geo.setAttribute(name, new THREE.BufferAttribute(array, attr.itemSize, attr.normalized))
  }
  const index = new geo.index.array.constructor(geo.index.count + sleeve.index.count * 4)
  index.set(geo.index.array)
  let at = geo.index.count, offset = geo.attributes.position.count - extra
  for (const x of [-.7, .7]) for (const z of [-8, 8]) {
    for (let i = 0; i < position.count; i++) {
      geo.attributes.position.setXYZ(offset+i, x+position.getX(i), 1.90+position.getY(i), z+position.getZ(i))
      geo.attributes.normal.setXYZ(offset+i, normal.getX(i), normal.getY(i), normal.getZ(i))
      geo.attributes.uv.setXY(offset+i, uv.getX(i), uv.getY(i))
    }
    for (const i of sleeve.index.array) index[at++] = i + offset
    offset += position.count
  }
  geo.setIndex(new THREE.BufferAttribute(index, 1))
  geo.boundingSphere = null // Invalidate the packed model-space bound after unpacking to metres.
}
