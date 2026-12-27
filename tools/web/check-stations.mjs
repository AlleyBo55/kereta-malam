// Exercise the real packed platform meshes. These stubs skip image decoding,
// text drawing and GPU uploads so the visibility checks also run in Node.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Scene, PerspectiveCamera } from 'three'
import { Stations } from '../../src/station.js'
import { PLATFORM_REFLECTION } from '../../src/mirror.js'
import { EYE_HEIGHT, PLATFORM_MARK, framePOV } from '../../src/pov.js'

const paint=new Proxy({
  createLinearGradient:()=>({addColorStop(){}}),
  getImageData:()=>({data:new Uint8Array()})
},{get:(o,k)=>o[k]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>paint})}
globalThis.window=globalThis
globalThis.createImageBitmap=async()=>({width:1536,height:1536,close(){}})
globalThis.fetch=async path=>new Response(/\.(bin|json)$/.test(path)?
  readFileSync(new URL('../../public'+path,import.meta.url)):new Uint8Array())

const cam=new PerspectiveCamera(62,16/9,.025,200)
const stations=new Stations(new Scene(),{initTexture(){}},false)
function view(x,z,yaw,pitch) {
  cam.position.set(x,EYE_HEIGHT,z)
  cam.rotation.set(pitch,yaw,0,'YXZ')
  cam.updateMatrixWorld()
  stations.present(cam)
}

// A late stop can finish loading while the office hides the train.
// The first frame of the cut must use the new view and latest distance.
const ready=stations.load(4)
assert.equal(ready,stations.load(4))
stations.show(4,22)
stations.show(4,0)
const stop=await ready
assert.equal(stations.cur,stop)
const floors=stop.parts.filter(p=>p.material.defines.FLOORS && p.userData.side===0)
for(const z of [-7.23,7.23]) {
  view(.51,z,-Math.PI/2,-.28)
  assert.ok(floors.some(p=>p.visible && p.layers.isEnabled(0)))
  const versions=stop.parts.map(p=>p.instanceMatrix.version)
  view(.51,z,-Math.PI/2,-.28)
  assert.deepEqual(stop.parts.map(p=>p.instanceMatrix.version),versions)
  for(const x of [3.21,PLATFORM_MARK]) {
    view(x,z,Math.PI/2,0)
    assert.ok(floors.some(p=>p.visible && p.layers.isEnabled(PLATFORM_REFLECTION)))
    view(x,z,Math.PI/2,-1.35)
    assert.ok(floors.some(p=>p.visible && p.layers.isEnabled(0)))
    assert.ok(stop.parts.some(p=>p.visible && p.userData.flip && p.instanceMatrix.array[5]===-1))
  }
}
framePOV(cam)
// Check every seam while the platform moves past both exit doors. The
// instance budget also has to fit the widest simultaneous set of cells.
for(let left=57;left>=-57;left-=.5) {
  stations.show(4,left)
  stations.present(null)
  let count=0
  for(const p of floors) {
    assert.ok(p.count<=p.instanceMatrix.count)
    count+=p.count
  }
  let expected=0
  for(let k=-5;k<5;k++) if(Math.abs(12-left-k*20-10)<=72) expected++
  assert.equal(count,expected)
  for(const z of [-7.23,7.23]) {
    view(PLATFORM_MARK,z,0,-1.52)
    assert.ok(floors.some(p=>Array.from({length:p.count},(_,j)=>p.instanceMatrix.array[j*16+14])
      .some(end=>z<=end && z>=end-20)), 'Missing floor at '+left+' m')
  }
}
stations.show(-1,0)
stations.drop(4)
await Promise.resolve()
assert.equal(stations.g.children.length,0)

// A failed preload retries only after a delay. A stale rejected promise
// must never clear a newer station request.
const s=new Stations(new Scene(),null,true)
let attempts=0,fail
s.build=async()=>{
  attempts++
  if(attempts===1) throw Error('temporary station failure')
  if(attempts===2) return new Promise((_,reject)=>{fail=reject})
  return {g:{visible:false}}
}
const warn=console.warn
try {
  console.warn=()=>{}
  await s.load(4)
} finally {console.warn=warn}
s.show(4,0)
assert.equal(attempts,1)
s.retryAt[4]=performance.now()-1
s.show(4,0)
const old=s.got[4]
assert.equal(attempts,2)
s.drop(4)
const replacement=s.load(4)
s.show(4,0)
fail(Error('late failure'))
await old
assert.equal(s.got[4],replacement)
assert.equal(s.cur,await replacement)
console.log('Passed Sudimara platform coverage, reflected view, upload reuse and delayed load recovery.')
