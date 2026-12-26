import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {prepareSteps,shoeContact} from '../../src/footprints.js'
import {trail} from '../../src/trail.js'
import {PITCH} from '../../src/train.js'

globalThis.document={createElement(){}}
const calls=[]
const n={scene:new Scene(),ctx:{dim:{value:.65}},rake:{k:4},me:{footfall:0},
  entry:-1,kind:'flood',started:true,snd:{play:(k,o)=>calls.push([k,o.pan])}}
const feet=[-1,1].map(side=>({side,position:new Vector3(side*.137,0,-9.2),yaw:0,lift:0}))
prepareSteps(n)
const tick=(d=0)=>shoeContact(n,feet,1/60,d)
const land=(side,d=0)=>{n.me.footfall++;n.me.plantedSide=side;tick(d)}
const {mesh,ink}=n.soles
land(1,.83)
assert.equal(mesh.count,0,'No decal under deep water')
assert.equal(feet[0].wet,1)
land(-1)
const z=mesh.instanceMatrix.array[14]
assert.equal(mesh.count,1)
assert.equal(ink.getW(0),-1)
assert.ok(feet[0].wet<feet[1].wet)
n.rake.k--
n.kind='shadow'
tick()
assert.ok(Math.abs(mesh.instanceMatrix.array[14]-z-PITCH)<.0001)
assert.equal(mesh.count,1,'Standing still left a duplicate')
for(let i=0;i<85;i++)land(i%2?1:-1)
assert.ok(feet.every(f=>f.wet<.052))
assert.ok(calls.every(([k])=>k==='slosh'))
n.kind='blood'
for(const entry of [-1,1]){
  n.entry=entry
  for(const f of feet){
    f.blood=0
    f.position.set(.137*entry,0,-entry*9.57+.069)
    if(f.side>0)f.position.x*=-1
  }
  trail.value.set(1,entry,.63,5)
  land(-1)
  assert.equal(feet[1].blood,0)
  assert.ok(feet[0].blood>.8)
  n.kind='crowd'
  land(-1)
  assert.ok(feet[0].blood>0&&feet[0].blood<.8)
  n.kind='blood'
}
land(1,.4)
assert.ok(feet.every(f=>f.blood===0&&f.wet===1))
for(let i=0;i<124;i++)land(i%2?-1:1)
assert.ok(mesh.count<=40)
assert.equal(n.scene.children.length,1)
console.log('Passed wet soles, turns, train-origin wrap, separate blood contact, carry, rinsing and bounded draw count.')
