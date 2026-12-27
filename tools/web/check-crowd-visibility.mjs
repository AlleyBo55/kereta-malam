// Exercise the live seated rigs with a perspective camera, without a GPU.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { crowd, poseCrowd } from '../../src/crowd.js'
import { mesh, ready } from '../../src/load.js'
import { fitBody } from '../../src/seating.js'

const read=name=>readFileSync(new URL('../../public/a/'+name,import.meta.url))
await ready
for(const small of [false,true]) {
  const suffix=small?'_s':''
  const bin=read('people'+suffix+'.bin')
  const list=[]
  for(const [id,m] of Object.entries(JSON.parse(read('scene'+suffix+'.json')).people)) {
    if(m.stand)continue
    const J=m.joints.map(v=>new T.Vector3(...v))
    const b=mesh(bin,m.body), seat=fitBody(id,b,J)
    const sk={boneInverses:J.map(v=>new T.Matrix4().makeTranslation(-v.x,-v.y,-v.z))}
    const body={geometry:b.lods[0],matrix:b.S}
    const hair=m.hair.map(h=>{
      const g=mesh(bin,h)
      g.S.elements[13]-=seat.settle
      return {geometry:g.lods[0],matrix:g.S,userData:{lods:g.lods,min:99}}
    })
    const [fw,la]=m.face.map(v=>new T.Vector3(...v))
    list.push({m,J,seat,sk,root:new T.Group(),body,hair,lods:b.lods,fw,la,lid:1,
      smile:new T.Vector4(),gz:new T.Vector4(),light:new T.Vector4()})
  }
  const n={scene:new T.Scene(),folk:{list,small},ctx:{},snd:{},me:{x:0,z:0,eye:1.52,yaw:0},
    kind:'crowd',started:true,inspected:true,glassTime:0}
  const random=Math.random
  let seed=27
  Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  try {crowd(n,2)} finally {Math.random=random}
  const {rows}=n.crowd
  const total=rows.length
  assert.ok(total>=24)
  const camera=new T.PerspectiveCamera(62,small?9/16:16/9,.05,30)
  camera.position.set(0,n.me.eye,0)
  const frustum=new T.Frustum()
  function face(yaw,pitch=-.28) {
    camera.rotation.set(pitch,yaw,0,'YXZ')
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    poseCrowd(n,frustum)
    return rows.filter(r=>r.root.visible)
  }
  let updates=0
  for(const {bones} of rows) {
    const update=bones[0].updateMatrixWorld
    bones[0].updateMatrixWorld=function(force){updates++;update.call(this,force)}
  }
  const left=face(Math.PI/2)
  assert.ok(left.length>0 && left.length<rows.length/2 && left.every(r=>r.side<0))
  assert.equal(updates,left.length)
  const right=face(-Math.PI/2)
  assert.ok(right.length>0 && right.every(r=>r.side>0))
  assert.equal(updates,left.length+right.length)
  assert.ok(right.every(r=>r.p.smile.x===1 && r.bones[5].quaternion.angleTo(new T.Quaternion())>.01))
  const front=face(0), back=face(Math.PI)
  assert.ok(front.length && back.length)
  assert.equal(updates,left.length+right.length+front.length+back.length)
  // No clipped head, shoulder, hair or shoe at the frustum edges.
  for(const row of new Set([...left,...right,...front,...back])) {
    row.root.updateMatrixWorld(true)
    for(const part of [row.body,...row.hair]) {
      part.computeBoundingBox()
      assert.ok(row.bounds.containsBox(part.boundingBox.clone().applyMatrix4(part.matrixWorld)))
    }
  }
  assert.equal(face(0,Math.PI/2).length,0)
  crowd(n,2.7)
  crowd(n,.3)
  assert.ok(n.crowd.vanished && n.crowd.blink===1 && !n.scene.children.length)
  crowd(n,.6)
  assert.equal(n.crowd.blink,0)
  console.log((small?'Phone':'Desktop')+' side view posed '+left.length+' of '+total+' passengers. Blink cleared the crowd.')
}
