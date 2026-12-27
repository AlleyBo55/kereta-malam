import assert from 'node:assert/strict'
import { AdditiveBlending, Scene, Vector2, Vector4, Layers } from 'three'
import { dust } from '../../src/dust.js'

const uniform = value => ({value})
const ctx = {
  quality:{level:'high'}, lit:uniform(new Float32Array([.65])),
  wl:uniform(new Vector2()), pass:uniform(new Vector2(99,0)),
  outage:uniform(new Vector2()), tunnel:uniform(new Vector4()),
  dream:uniform(new Vector4()), emptyAisle:uniform(0)
}
const scene = new Scene()
const effect = await dust(scene, false, ctx)
assert.equal(scene.children.length, 1)
const [points] = scene.children
const {geometry, material} = points
const {position, seed} = geometry.attributes
assert.ok(points.isPoints && material.depthTest && !material.depthWrite)
assert.equal(material.blending, AdditiveBlending)
assert.equal(geometry.drawRange.count, 320)
const office = new Layers()
office.mask = 192
assert.ok(!points.layers.test(office), 'Dust must stay on the train layer')
for (const [key, ref] of Object.entries({
  water:ctx.wl, passLight:ctx.pass, outage:ctx.outage, tunnel:ctx.tunnel,
  dream:ctx.dream, emptyAisle:ctx.emptyAisle
})) assert.equal(material.uniforms[key], ref)

for (let i = 0; i < position.count; ++i) {
  assert.ok(Math.abs(position.getX(i)) + .053 < 1.35)
  assert.ok(Math.abs(position.getZ(i)) + .35 < 9.75)
  assert.ok(position.getY(i) > .09 && position.getY(i) + .026 < 2)
}
points.onBeforeRender({getCurrentViewport:v => v.set(0,0,960,540)})
assert.equal(material.uniforms.height.value, 540)
ctx.quality.level = 'balanced'
effect.update(1/60)
assert.equal(geometry.drawRange.count, 208)
ctx.quality.level = 'low'
for (let i = 0; i < 599; i++) effect.update(1/60)
assert.equal(geometry.drawRange.count, 108)
assert.ok(Math.abs(material.uniforms.time.value - 10) < 1e-8)
assert.equal(position.version + seed.version, 0, 'No per-frame geometry uploads')

ctx.lit.value[0] = 0
effect.update(0)
assert.equal(points.visible, false, 'No light source')
ctx.pass.value.set(3, .7)
effect.update(0)
assert.equal(points.visible, true, 'Light passing outside the glass')
ctx.wl.value.x = 2
effect.update(0)
assert.equal(points.visible, false, 'Fully submerged')
ctx.wl.value.x = .6
effect.update(0)
assert.equal(points.visible, true, 'Air above the water')

const phone = new Scene()
ctx.quality.level = 'balanced'
await dust(phone, true, ctx)
const reduced = phone.children[0].geometry
assert.equal(reduced.drawRange.count, 176)
for (const key of ['position', 'seed']) {
  const data = reduced.attributes[key].array
  assert.deepEqual(data, geometry.attributes[key].array.subarray(0, data.length))
}
console.log('Cabin dust tiers, bounds, lighting, visibility and static buffers passed')
