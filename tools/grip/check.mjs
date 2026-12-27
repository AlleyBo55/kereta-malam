// node tools/grip/check.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {mesh, ready} from "../../src/load.js"
import {gripGeometry, joinRails} from '../../src/grip-mesh.js'

const {straps, held} = JSON.parse(readFileSync(new URL('../../public/a/layout.json', import.meta.url)))
for (const [x, y] of held) {
  assert.ok(straps.some(([a,b,,locked]) => locked && Math.hypot(a-x, b-y)<.001))
}
const p = new THREE.Vector3(), u = p.clone(), v = p.clone(), dir = p.clone()
function verify(g) {
  const {position, normal, aGrip} = g.attributes
  assert.equal(position.count, normal.count)
  assert.equal(position.count, aGrip.count)
  for (let i = 0; i < normal.count; i++)
    assert.ok(Math.abs(dir.fromBufferAttribute(normal, i).length() - 1) < .01)
  const tri = g.index.array
  for (let i = 0; i < tri.length; i+=3) {
    const a = tri[i], b = tri[i+1], c = tri[i+2]
    p.fromBufferAttribute(position, a)
    u.fromBufferAttribute(position, b).sub(p)
    v.fromBufferAttribute(position, c).sub(p)
    assert.ok(u.cross(v).lengthSq()>1e-17)
    assert.ok(u.dot(dir.fromBufferAttribute(normal, a))>0, 'face must point outward')
    assert.equal(aGrip.getX(a), aGrip.getX(b))
    assert.equal(aGrip.getX(a), aGrip.getX(c))
  }
  g.computeBoundingBox()
  return tri.length/3
}

for (const [label, small, far, before] of [
  ['desktop',false,false,838], ['small',true,false,766], ['distant',false,true,258]
]) {
  const band = gripGeometry('strap',small,far), ring = gripGeometry('ring',small,far)
  const tris = verify(band) + verify(ring)
  assert.ok(tris < before, 'keep below original triangle budget')
  // A close hand should meet the original bottom of the loop to within 0.1 mm.
  const b = ring.boundingBox, c = band.boundingBox
  assert.ok(Math.abs(1.9 + b.min.y - 1.59454) < .0001)
  assert.ok(Math.abs(b.getCenter(p).y + .24012) < .0001)
  assert.ok(c.min.y < b.max.y && c.max.y >= -1e-7)
  if (!far) {
    const ids = new Set(band.attributes.aGrip.array)
    assert.deepEqual(ids, new Set([0,1,2]))
    assert.ok(c.max.y > .014)
    assert.ok(Math.abs(b.max.x - .0605) < .0001)
  }
  console.log(label, tris, 'triangles per grip,', straps.length*(before-tris), 'saved per car')
}

// Check all four sleeves against the actual rail data and its packed normals.
await ready
const {car} = JSON.parse(readFileSync(new URL('../../public/a/scene.json', import.meta.url)))
const {lods:[chrome], S} = mesh(readFileSync(new URL('../../public/a/car.bin', import.meta.url)), car.chrome)
const raw = chrome.attributes.position
const pos = new THREE.Float32BufferAttribute(raw.count*3, 3)
for (let i=0; i<raw.count; i++) {
  p.fromBufferAttribute(raw, i).applyMatrix4(S)
  pos.setXYZ(i,p.x,p.y,p.z)
}
chrome.setAttribute('position',pos)
const old = chrome.index.count
joinRails(chrome)
assert.ok(chrome.index.count - old <= 300 * 3)
assert.deepEqual(chrome.attributes.position.array.subarray(0,pos.array.length), pos.array)
for (const x of [-.7,.7]) for (const z of [-8,8]) {
  const ends = new Set()
  for (let i=0; i<pos.count; i++) {
    p.fromBufferAttribute(pos,i)
    if (Math.hypot(x-p.x,1.9-p.y)<.016 && Math.abs(z-p.z)<.021) ends.add(Math.round((p.z-z)*1000))
  }
  assert.deepEqual(ends,new Set([-20,20]))
  const ray = new THREE.Raycaster(new THREE.Vector3(x+.002,1.8,z+.001),new THREE.Vector3(0,1,0),.05,.1)
  const hit = ray.intersectObject(new THREE.Mesh(chrome))[0]
  assert.ok(hit && hit.faceIndex*3>=old)
}
console.log('all four rail joints bridged in the original chrome batch')
