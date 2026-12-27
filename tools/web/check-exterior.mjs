// Cast from Kai's position on the platform. The cabin mesh is deliberately
// one-sided, so every opaque part must be covered by the exterior alone.
import assert from 'node:assert/strict'
import { Mesh, Raycaster, Vector2, Vector3 } from 'three'
import { platformSide } from '../../src/car-exterior.js'
import { DOORS } from '../../src/carriage.js'
import { END, PITCH } from '../../src/train.js'
import { EYE_HEIGHT, PLATFORM_MARK } from '../../src/pov.js'

const doors = new Vector2(1,0)
const train = { add: (_,g,m)=>new Mesh(g,m) }
const shell = platformSide(null,train,doors,null,{noise:null})
assert.equal(shell.material.transparent,false)
assert.equal(shell.material.depthWrite,true)
assert.equal(shell.material.uniforms.uDoor.value,doors)
const ray = new Raycaster(new Vector3(),new Vector3(-1,0,0))
function solid(z,y) {
  ray.ray.origin.set(PLATFORM_MARK,y,z)
  return ray.intersectObject(shell,false).length>0
}
const {position,aLeaf} = shell.geometry.attributes
const original = position.clone()
for (const open of [0,.5,1]) {
  // Raycaster runs on the CPU. Apply the same displacement as DOOR_SLIDE.
  for (let i=0; i<position.count; i++)
    position.setZ(i,original.getZ(i)+aLeaf.getX(i)*.642*open)
  for (const z of DOORS) {
    for (const side of [-1,1]) {
      for (const y of [.1,.65,1.27,1.85]) {
        assert.equal(solid(z+side*.09,y),!open,'Meeting edge')
        assert.ok(solid(z+side*.8,y),'Door pocket')
      }
      assert.ok(solid(z+side*.33,.59) || open===1,'Opaque lower panel')
      if (open<1) {
        const pane=z+side*(.29+.642*open)
        assert.ok(!solid(pane,1.27),'Window opening')
        assert.ok(solid(pane,1.83),'Steel above window')
      } else {
        assert.ok(!solid(z+side*.55,1.27),'Clear passage')
      }
    }
    assert.ok(solid(z,1.96),'Door header')
  }
  for (const z of [-8.76,-4.82,0,4.82,8.76]) {
    assert.ok(!solid(z,1.355),'Side window')
    assert.ok(solid(z,.71),'Wall under window')
  }
}
// Both halves of the connection must remain opaque even when Kai is
// looking straight at the bellows. The aisle stays open down the centre.
const adjacent=shell.clone()
for(const sign of [-1,1]) {
  adjacent.position.z=sign*PITCH
  adjacent.updateMatrixWorld()
  for(const y of [.05,.35,1.1,1.52,EYE_HEIGHT,1.90,2.01]) {
    for(let i=0;i<=30;i++) {
      const z=sign*(END+(PITCH-2*END)*i/30)
      for(const from of [z,sign*7.23]) for(const x of [3.21, PLATFORM_MARK]) {
        ray.ray.origin.set(x,y,from)
        ray.ray.direction.set(1.49-x,0,z-from).normalize()
        const [hit]=ray.intersectObjects([shell,adjacent],false)
        assert.ok(hit && hit.point.x>.45,'Open carriage end at '+[y,z,from])
      }
    }
  }
  for(const x of [-.35,0,.35]) {
    ray.ray.origin.set(x,1.5,sign*9)
    ray.ray.direction.set(0,0,sign)
    assert.equal(ray.intersectObjects([shell,adjacent],false).length,0,'Gangway blocked')
  }
}
console.log('Passed doors, windows, both carriage ends, recessed bellows and walkable gangway.')
