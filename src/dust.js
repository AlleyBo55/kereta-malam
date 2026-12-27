import * as THREE from 'three'

// Static seeds in metres, relative to the carriage occupied by the player.
// The vertex shader advects them, so walking or turning produces parallax
// without per-frame particle allocations, buffer writes or a sprite atlas.
const vertexShader = /* glsl */`
  attribute vec3 seed;
  uniform float time, height, light, emptyAisle;
  uniform vec2 water, passLight, outage;
  uniform vec4 tunnel, dream;
  varying vec4 glow;
  void main() {
    float life = fract(seed.x + time / (7. + 5.*seed.y));
    float phase = 6.2831853 * life;
    vec3 p = position + vec3(.053*sin(phase + 9.*seed.x),
                             .026*cos(phase + 9.*seed.y) - .062*life,
                             (.32 + .38*seed.y)*(life-.5));
    vec4 eye = modelViewMatrix * vec4(p,1.);
    float depth = -eye.z;
    float air = smoothstep(.015,.15,p.y-water.x) * smoothstep(-.1,.12,cameraPosition.y-water.x);
    // Fade before crossing the near plane, the water or a carriage end.
    float fade = air * smoothstep(.28,.78,depth) * (1.-smoothstep(4.,8.,depth));
    fade *= smoothstep(0.,.13,min(life,1.-life));
    if (fade <= 0.) {
      gl_Position = vec4(2.,2.,2.,1.);
      gl_PointSize = 1.;
      glow = vec4(0.);
      return;
    }

    // Match the 4.82 m door bays and the moving window light in car.js.
    float bay = abs(mod(p.z,4.82)-2.41);
    float dead = 1.-smoothstep(.5,4.1,abs(p.z-outage.y*2.41));
    float shade = outage.x * max(smoothstep(.35,2.4,bay),.91*dead);
    float beam = abs(mod(p.z+p.x*.76+p.y*.55+tunnel.y,2.41)-1.205);
    float windowLight = tunnel.x*smoothstep(.12,1.05,beam)*smoothstep(.15,1.1,abs(p.x));
    float pool = smoothstep(.48,2.,p.y) * (1.-.75*shade);
    vec3 tint = mix(vec3(1.,.92,.75),vec3(.65,.85,1.),windowLight);
    if (emptyAisle > 0.) {
      float strip = floor((p.z + 2.73)/5.52);
      float gap = smoothstep(.48,1.85,abs(p.z-(.72+5.52*strip)));
      float cut = smoothstep(.59, .91, emptyAisle-.135*p.z*dream.w-.22*smoothstep(-.46,.46,p.x));
      tint *= mix(vec3(1.),mix(vec3(.44,1.,.61),vec3(1.,.74,.19),mod(strip,2.)),cut);
      pool *= 1.-cut*gap;
    }
    // The frozen windows and rising water scatter blue light. In the
    // blood car the red strips illuminate only the far end of the aisle.
    if (dream.x == 4. || dream.x == 5.) {
      float rim = smoothstep(.13,1.28,abs(p.x));
      tint = mix(tint,vec3(.56,.88,1.13),dream.y*(.29+.71*rim));
    }
    float red = dream.x == 2. ? dream.y*smoothstep(1.2,9.65,p.z*dream.w) : tunnel.z;
    tint = mix(tint,vec3(1.,.085,.02),red);
    float dz = p.z-passLight.x;
    float passing = passLight.y*exp(-dz*dz*(passLight.y>.6?.1:.9));
    vec3 incident = tint*light*(.085 + .83*pool + .54*windowLight)
                  + vec3(1.,.58,.26)*passing;

    // Project the diameter for this lens and render target. Soften subpixel
    // glints while conserving energy, and cap the cost of a close pass.
    float diameter = mix(.0038,.0076,seed.z);
    float pixels = diameter * .5 * height * projectionMatrix[1][1] / depth;
    gl_PointSize = clamp(pixels,2.25,10.);
    float coverage = min(1.,pixels/gl_PointSize);
    glow = vec4(incident, .42*fade*coverage*coverage);
    gl_Position = projectionMatrix * eye;
  }
`

const fragmentShader = /* glsl */`
  varying vec4 glow;
  void main() {
    vec2 r = gl_PointCoord - .5;
    float gaussian = exp(-18.*dot(r,r));
    gl_FragColor = vec4(glow.rgb, glow.a*gaussian);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export async function dust(scene, small, ctx) {
  const count = small ? 176 : 320
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count * 3)
  // Reproduce the same distribution across device tiers without disturbing
  // the game's random events or depending on a previous scene's seed.
  let state = 2718
  const random = () => (state = (1664525 * state + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = (random() - .5) * 2.2
    positions[i + 1] = .35 + random() * 1.62
    positions[i + 2] = (random() - .5) * 18
    for (let j = i; j < i + 3; ++j) seeds[j] = random()
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 3))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 9.5)
  const uniforms = {
    time:{value:0}, height:{value:1}, light:{value:1}, water:ctx.wl,
    passLight:ctx.pass, outage:ctx.outage, tunnel:ctx.tunnel, dream:ctx.dream,
    emptyAisle:ctx.emptyAisle ??= {value:0}
  }
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader,
    transparent:true, blending:THREE.AdditiveBlending, depthWrite:false
  })
  const motes = new THREE.Points(geometry, material)
  motes.name = 'Cabin motes'
  motes.renderOrder = 6
  const viewport = new THREE.Vector4()
  motes.onBeforeRender = renderer => {
    uniforms.height.value = renderer.getCurrentViewport(viewport).w
  }
  scene.add(motes)
  function update(dt) {
    uniforms.time.value += dt
    uniforms.light.value = ctx.lit.value[0]
    motes.visible = ctx.wl.value.x < 2 && (uniforms.light.value > .01 || ctx.pass.value.y > .01)
    const level = ctx.quality.level
    geometry.setDrawRange(0, level === 'low' ? 108 : level === 'balanced' ? Math.min(208, count) : count)
  }
  update(0)
  return {update}
}
