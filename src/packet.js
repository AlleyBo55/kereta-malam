import { BoxGeometry, BufferAttribute, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Vector2 } from 'three'
import { bytes, mesh, ready, tex } from './load.js'

// The Blender export embeds its meshopt layout before the geometry stream.
async function packetGeometry() {
  // Headless story simulations have no asset server.
  if (!globalThis.window) return new BoxGeometry(.166, .117, .043)
  const [bin] = await Promise.all([bytes('packet.bin'), ready])
  const offset = 4 + new DataView(bin.buffer, bin.byteOffset).getUint32(0, true)
  const layout = JSON.parse(new TextDecoder().decode(bin.subarray(4, offset)))
  const { lods: [g], S } = mesh(bin.subarray(offset), layout)
  // Bake the decoder's normalized coordinates into metres for floating and handoff.
  const p = g.attributes.position
  const xyz = Float32Array.from(p.array, v => v / 65535)
  g.setAttribute('position', new BufferAttribute(xyz, 3))
  g.applyMatrix4(S)
  g.setAttribute('color', g.attributes.light)
  g.deleteAttribute('light')
  return g
}

// A two-triangle patch after the transparent water pass. Keep the ripple
// local to the pouch, and flatten its pitch and roll at the waterline.
function contact(water) {
  const patch = new Mesh(new PlaneGeometry(.32, .25), new ShaderMaterial({
    uniforms: { water },
    transparent: true, depthWrite: false,
    vertexShader: `
      uniform vec2 water;
      varying vec2 p;
      void main(){
        p = uv * 2. - 1.;
        vec4 q = modelMatrix * vec4(position, 1.);
        q.y = modelMatrix[3].y - .008;
        // The same mesh is later lifted into Kai's hand.
        gl_Position = water.x > .008 && abs(q.y - water.x) < .04
          ? projectionMatrix * viewMatrix * q : vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `
      uniform vec2 water;
      varying vec2 p;
      void main(){
        float t = water.y;
        float bend = sin(7.*p.x - 4.*p.y + t) + sin(9.*p.y + 4.*p.x - t*1.3);
        float d = length(p) + .022*bend;
        float shade = .63 * (1. - smoothstep(.33, .68, d));
        float crest = smoothstep(.44, .95, sin(31.*d - 3.7*t));
        float spread = smoothstep(.44, .63, d) * (1. - smoothstep(.63, .96, d));
        float glint = .085 * spread * crest * (.56 + .22*bend)
          * (1. - smoothstep(.028, .12, fwidth(d)));
        float alpha = shade + glint;
        vec3 tint = vec3(.08, .18, .22) * glint / max(alpha, .001);
        gl_FragColor = vec4(tint, alpha * smoothstep(.008, .045, water.x));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  patch.renderOrder = 7
  return patch
}

export async function loadPacket(scene) {
  const [geo, map] = await Promise.all([packetGeometry(), tex('indomie.webp', { aniso: 8 })])
  const film = new MeshStandardMaterial({
    map, vertexColors: !!geo.attributes.color,
    color: 0xadbed0, roughness: .34, metalness: .04,
    envMap: scene.environment, envMapIntensity: .43,
    emissiveMap: map, emissive: scene.environment ? 0x172129 : 0x4f6574
  })
  if (scene.environment) film.envMapRotation.copy(scene.environmentRotation)
  const packet = new Mesh(geo, film)
  packet.name = 'Indomie Mi Goreng · 80 g'
  packet.userData.water = { value: new Vector2() }
  packet.add(contact(packet.userData.water))
  packet.visible = false
  scene.add(packet)
  return packet
}
