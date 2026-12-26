import * as THREE from 'three';

// Person-local axes (metres): +z faces the aisle, +x points along the bench.
// Hip distance from aisle centre, vertical settling, forward knee adjustment.
// The original six poses were all exported for a flat 43 cm seat at x=1.13.
const FIT = {
  a01: [1.034, .032, .024],
  b04: [1.005, .034, .060],
  c03: [1.038, .035, .022],
  c04: [1.010, .035, .063],
  d04: [1.008, .035, .067, true],
  s08: [1.012, .035, .054]
};
const { clamp, smoothstep } = THREE.MathUtils;
const softMax = (a, b, k) => Math.max(a, b) + Math.max(0, k - Math.abs(a - b)) ** 2 / (4 * k);

// Upper envelope of the extruded profile in tools/blender/carriage.py,
// including the lip and its raised seams. The back of a calf meets the
// rounded nose of the seat, not the top (especially the skirt on d04).
function fitPoint(p, fit) {
  const [depth, settle, bend, skirt] = fit;
  const y = p.y, z = p.z;
  const knee = smoothstep(z, .075, .33) * (1 - smoothstep(y, .45, .64));
  p.y -= settle * smoothstep(y, .10, .43) * (1 - knee);
  p.z += bend * knee * smoothstep(y, .10, .35);
  if (skirt && y < .55 && z > .115) {
    const drape = smoothstep(z, .115, .20) * (1 - smoothstep(y, .445, .55));
    p.y += .022 * smoothstep(y, .34, .42) * (1 - smoothstep(y, .445, .55));
    p.z += (softMax(p.z, depth - .650 + .046 * smoothstep(y, .23, .39) - .05 * (1 - smoothstep(y, .06, .23)), .11) - p.z) * drape;
  }
  if (p.y > .51) return;
  const r = depth - p.z;
  if (r < .62) return;
  const lip = .666 + Math.max(0, .27 - p.y) * .59 - .016 * smoothstep(p.y, .24, .375);
  const top = .442 - .041 * Math.max(0, r - .78) - .058 * Math.max(0, r - .95);
  // Blend the outward and upward corrections across the bend in the cloth.
  const t = Math.min(r - .715, .02 + .5 * smoothstep(p.y, .34, .42)) + (p.y - .400) * 1.5;
  p.z += (softMax(p.z, depth - lip, .045) - p.z) * (1 - smoothstep(t, .018, .095));
  p.y += (softMax(p.y, top, .014) - p.y) * smoothstep(t, -.102, -.038);
}

// Deform the shared bind vertices once. All LODs, CCTV and reflections see
// exactly the same fit. The feet retain their original flat sole plane.
export function fitBody(id, body, joints) {
  const fit = FIT[id];
  if (!fit) return null;
  const [depth, settle] = fit;
  const P = body.lods[0].attributes.position, S = body.S;
  const v = new THREE.Vector3(), scale = S.elements[0];
  const feet = [-1, 1].map(() => new THREE.Box3());
  const hip = [], tread = [[], []];
  let width = 0;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(S);
    width = Math.max(width, Math.abs(v.x));
    if (v.y > .65) continue;
    fitPoint(v, fit);
    P.setY(i, (v.y + settle - S.elements[13]) / scale);
    P.setZ(i, (v.z - S.elements[14]) / scale);
    if (v.y < .036) {
      const foot = +(v.x > 0);
      feet[foot].expandByPoint(v);
      if (v.y < .025) tread[foot].push(v.x, v.z);
    }
    // Only the contact strip follows the dips between upholstery seams.
    const r = depth - v.z;
    if (r > .77 && v.y < .53) {
      const weight = smoothstep(r, .77, .89) * (1 - smoothstep(v.y, .43, .53));
      hip.push(i, v.x, P.getY(i), weight / scale);
    }
  }
  S.elements[13] -= settle;
  for (const j of joints) fitPoint(j, fit);
  return { depth, settle, width, feet, tread, P, hip };
}

export function seatPassenger(p) {
  if (!p.seat) return;
  const { width, depth } = p.seat, a = p.root.position;
  a.x = Math.sign(a.x) * depth;
  // Leave the sleeves clear of the partition and the chrome upright, even
  // after the director swaps a broader passenger into an end seat.
  const mid = Math.abs(a.z) > 7 ? 8.76 : Math.abs(a.z) > 2.41 ? 4.82 : 0;
  const limit = (mid > 7 ? .72 : 1.64) - .042 - Math.max(.255, width);
  a.z = Math.sign(a.z) * (mid + clamp(Math.abs(a.z) - mid, -limit, limit));
  const s = p.seat, phase = (a.z - Math.sign(a.z) * mid) * Math.sign(a.x);
  if (s.phase === phase) return;
  s.phase = phase;
  const { P, hip } = s;
  // A coarse, wide triangle bridging the raised piping cannot sag on
  // both ends. Reduce its dip as the passenger shifts across a seam.
  const seam = Math.abs(Math.sin(phase * Math.PI / .46));
  const sag = .014 - .011 * smoothstep(width, .30, .34) * smoothstep(seam, .04, .64);
  for (let i = 0; i < hip.length; i += 4) {
    const angle = (phase + hip[i + 1]) * Math.PI / .46;
    const dip = smoothstep(Math.abs(Math.cos(angle)), .17, .94);
    P.setY(hip[i], hip[i + 2] - sag * dip * hip[i + 3]);
  }
  P.needsUpdate = true;
}

// One batch per seated passenger. The small contact core follows the tread
// while the broad penumbra extends under the ankle, toward the seat.
const ground = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  vertexShader: `
    varying vec2 sole;
    void main(){
      sole=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader: `
    varying vec2 sole;
    void main(){
      vec2 p=vec2(sole.x*(1.-.08*clamp(sole.y,-1.,1.)), max(0.,abs(sole.y)-.46)*1.9);
      float r=dot(p,p);
      vec2 leg=vec2(sole.x*.58,(sole.y+.54)*1.04);
      float contact=.39*(1.-smoothstep(.15,1.54,r))+.24*exp(-.91*r);
      float soft=.158*exp(-dot(leg,leg));
      float edge=1.-smoothstep(2.4,3.,max(abs(sole.x),abs(sole.y)));
      gl_FragColor=vec4(.002,.003,.003,(contact+soft)*edge);
    }`
});
export function addFootContact(p) {
  if (!p.seat) return;
  const g = new THREE.BufferGeometry(), pos = [], uv = [];
  for (const [i, side] of ['r', 'l'].entries()) {
    const points = p.seat.tread[i];
    if (!points.length) return;
    const b = p.B('ball_' + side);
    const angle = Math.atan2(b.position.x, b.position.z);
    const s = Math.sin(angle), c = Math.cos(angle);
    // Measure the fitted shoe in its own rotated axes. The aisle-aligned
    // bounding box of a turned foot overestimates its width and length.
    let left = Infinity, right = -Infinity, heel = Infinity, toe = -Infinity;
    for (let j = 0; j < points.length; j += 2) {
      const x = c * points[j] - s * points[j + 1];
      const z = s * points[j] + c * points[j + 1];
      left = Math.min(left, x); right = Math.max(right, x);
      heel = Math.min(heel, z); toe = Math.max(toe, z);
    }
    for (const [u,t] of [[-3,-3],[3,-3],[3,3],[-3,3]]) {
      const x = (left + right + (right - left)*u) * .5;
      const z = (heel + toe + (toe - heel)*t) * .5;
      pos.push(c*x + s*z, .0008, c*z - s*x);
      uv.push(u,t);
    }
  }
  delete p.seat.tread;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const contact = new THREE.Mesh(g, ground);
  contact.layers.enable(3); // window reflections use the same grounding
  p.root.add(contact);
}

// Walk around a seated passenger's legs. A rounded edge keeps the aisle
// passable if two people sit opposite one another.
export function avoidFeet(me, list) {
  for (const p of list) {
    if (!p.on || !p.seat) continue;
    const a = p.root.position, side = Math.sign(a.x);
    if (me.x * side <= 0) continue;
    for (const f of p.seat.feet) {
      const dz = (me.z - a.z) * side;
      const gap = Math.max(f.min.x - dz, dz - f.max.x, 0);
      if (gap >= .37) continue;
      const reach = p.seat.depth - f.max.z;
      const bound = reach - .135 + .41 * smoothstep(gap, .0, .37);
      if (me.x * side > bound) {
        me.x = side * bound;
        if (me.vx * side > 0) me.vx = 0;
      }
    }
  }
}
