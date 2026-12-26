// node tools/web/check-grip.mjs
// Test fitted, skinned triangles against the actual handset surface, including
// triangle edges that cut the display even when every vertex is outside it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { mesh, ready } from '../../src/load.js'
import { fitBody } from '../../src/seating.js'
import { fitGrip } from '../../src/grip.js'

const read = file => readFileSync(new URL('../../public/a/' + file, import.meta.url))
const v = () => new T.Vector3()
const ray = new T.Ray(), hit = v(), side = v()
function intersects(a,b,c,d,e) {
  ray.origin.copy(a)
  ray.direction.subVectors(b,a).normalize()
  return ray.intersectTriangle(c,d,e,false,hit) && hit.distanceToSquared(a) <= a.distanceToSquared(b)
}
function cut(a,b,c,d,e,f) {
  return intersects(a,b,d,e,f) || intersects(b,c,d,e,f) || intersects(c,a,d,e,f)
}
function surfaces(geometry, labels) {
  const phone=[], hands=[], used=new Set()
  const idx=geometry.index.array
  for (let i=0;i<idx.length;i+=3) {
    const ids=[idx[i],idx[i+1],idx[i+2]]
    if (!ids.some(k=>labels[k])) continue
    const isPhone=ids.map(k=>labels[k]==='phone')
    assert.equal(isPhone.some(Boolean),isPhone.every(Boolean),'Phone and hands share a face')
    for (const k of ids) used.add(k)
    ;(isPhone[0]?phone:hands).push(ids)
  }
  return {phone,hands,used}
}
function tri(P,[a,b,c]) { return new T.Triangle(P[a],P[b],P[c]) }
function check(id,m,bin,tag) {
  const body=mesh(bin,m.body), joints=m.joints.map(j=>new T.Vector3(...j))
  fitBody(id,body,joints)
  fitGrip(body,m,joints)
  const {position,skinIndex,skinWeight,aDisplay}=body.lods[0].attributes
  assert(aDisplay)
  const index=name=>m.bones.indexOf(name)
  const labels=Array.from({length:position.count},(_,i)=>{
    const bone=m.bones[skinIndex.getX(i)]
    if (aDisplay.getY(i)>.5) {
      assert.equal(bone,'hand_r');assert.equal(skinWeight.getX(i),1)
      return 'phone'
    }
    return /^(hand|thumb|index|middle|ring|pinky)_/.test(bone)?bone:null
  })
  const rig=new T.Group(), bones=joints.map(()=>new T.Bone())
  m.par.forEach((parent,i)=>{
    ;(parent<0?rig:bones[parent]).add(bones[i])
    bones[i].position.copy(joints[i])
    if(parent>=0)bones[i].position.sub(joints[parent])
  })
  rig.updateMatrixWorld(true)
  const sk=new T.Skeleton(bones)
  const model=new T.SkinnedMesh(body.lods[0]); model.bindMode=T.DetachedBindMode; model.bind(sk,body.S)
  const sets=body.lods.map(g=>surfaces(g,labels))
  const indices=new Set(sets.flatMap(s=>[...s.used]))
  const P=[];for(const i of indices)P[i]=v()
  const eye=joints[index('eye_l')].clone().lerp(joints[index('eye_r')],.5)
  const poses=[[0,0]]
  for(const sign of id==='s08'?[-1,1]:[-1]) for(const k of [.25,.5,.75,1])poses.push([sign*k,0])
  for(const breath of [-1,1,3.2]) for(const k of id==='s08'?[-1,0,1]:[-1,0])poses.push([k,breath])
  const counts=sets.map(()=>({screen:0,case:0,other:0}))
  const involved=new Set(), tips=new Map()
  let angle, travel=0, worst='', worstHits=-1
  for(const [tap,breath] of poses){
    bones[index('spine_03')].rotation.x=.0045*breath
    bones[index('spine_05')].rotation.x=.010*breath
    const shoulder=m.pose==='sit_phone_two'?0:.010*breath
    bones[index('clavicle_l')].rotation.z=shoulder
    bones[index('clavicle_r')].rotation.z=-shoulder
    bones[index('thumb_01_r')].rotation.y=.08*Math.min(tap,0)
    bones[index('thumb_01_l')].rotation.y=.08*Math.max(tap,0)
    rig.updateMatrixWorld(true)
    for(const i of indices)model.applyBoneTransform(i,P[i].fromBufferAttribute(position,i)).applyMatrix4(body.S)
    // Recover the phone plane from the largest glass face. No nominal screen
    // transform or grip dimensions from grip.js are used for intersections.
    let base, area=0
    for(const ids of sets[0].phone){
      const face=tri(P,ids)
      if(face.getArea()>area){area=face.getArea();base=face}
    }
    const normal=base.getNormal(v()), phoneBox=new T.Box3()
    for(const i of indices)if(labels[i]==='phone')phoneBox.expandByPoint(P[i])
    const center=phoneBox.getCenter(v()), toward=eye.clone().sub(center).normalize()
    if(normal.dot(toward)<0)normal.negate()
    if(!tap&&!breath){
      angle=T.MathUtils.radToDeg(normal.angleTo(toward))
      assert(angle<45,tag+' display is angled away from the reader')
      assert(area>.002)
    }
    for(const i of indices){
      if(!labels[i]?.startsWith('thumb_03_'))continue
      if(!tap&&!breath)tips.set(i,P[i].clone())
      if(!breath)travel=Math.max(travel,tips.get(i).distanceTo(P[i])*1000)
    }
    for(const [level,{phone,hands}] of sets.entries()){
      const faces=phone.map(ids=>{
        const t=tri(P,ids)
        const front=t.getMidpoint(v()).sub(center).dot(normal)>.001 && Math.abs(t.getNormal(side).dot(normal))>.95
        return {t,front,box:new T.Box3().setFromPoints([t.a,t.b,t.c])}
      })
      let screen=0, edges=0, other=0
      for(const ids of hands){
        const t=tri(P,ids)
        if(!phoneBox.intersectsTriangle(t))continue
        let crossed=false, glass=false
        for(const {t:f,front,box} of faces){
          if(!box.intersectsTriangle(t))continue
          if(!cut(t.a,t.b,t.c,f.a,f.b,f.c)&&!cut(f.a,f.b,f.c,t.a,t.b,t.c))continue
          crossed=true
          if(front){ glass=true;break }
        }
        if(!crossed)continue
        const names=ids.map(i=>labels[i])
        if(glass)screen++;else edges++
        if(!names.some(name=>name?.startsWith('thumb_')))other++
        names.forEach(n=>involved.add(n))
        if(process.env.GRIP_DETAIL && !tap && !level && !breath)
          console.log(glass?'screen':'case',ids,names,ids.map(i=>((P[i].clone().sub(center).dot(normal))*1000).toFixed(1)))
      }
      const result=counts[level]
      result.screen=Math.max(result.screen,screen)
      result.case=Math.max(result.case,edges)
      result.other=Math.max(result.other,other)
      if(screen+edges>worstHits){worstHits=screen+edges;worst={level,tap,breath}}
    }
  }
  assert(travel>1 && travel<15,'unexpected thumb travel')
  console.log(tag, poses.length+' poses x '+sets.length+' LODs, view '+angle.toFixed(1)+'°, thumb '+travel.toFixed(2)+' mm',
    'max screen/case/non-thumb', counts.map(c=>[c.screen,c.case,c.other].join('/')).join(', '),
    worstHits?{worst,bones:[...involved]}:'')
  return worstHits
}

await ready
let max=0
for(const suffix of ['','_s']){
  const {people}=JSON.parse(read('scene'+suffix+'.json')), bin=read('people'+suffix+'.bin')
  for(const id of ['a01','s08'])max=Math.max(max,check(id,people[id],bin,id+suffix))
}
assert.equal(max,0,'A hand intersects the phone mesh')
