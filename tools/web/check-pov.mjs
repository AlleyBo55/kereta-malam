import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { EYE_HEIGHT, LENS_MM, PLATFORM_MARK, cocScale, focusDistance, framePOV, placeHead, settleLook } from '../../src/pov.js'

const close=(x,y,tol=1e-9)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)
const cam=new PerspectiveCamera(62,1,.025,200)
for(const aspect of [390/844, .75, 1, 1.6, 16/9, 21/9]) {
  cam.aspect=aspect
  framePOV(cam)
  close(cam.getFocalLength(),28)
  assert.ok(cam.fov>35 && cam.fov<79)
  if(aspect>=1) assert.ok(cam.getFilmWidth()>=36)
  if(aspect===1.6) close(cam.fov,43.77911,.00001)
  framePOV(cam,.5)
  close(cam.getFocalLength(),LENS_MM*2)
}
const state=()=>({x:0,z:0,pit:0,yaw:0,ty:Math.PI,tp:-.8,eye:EYE_HEIGHT})
function turn(fps) {
  const m=state()
  for(let i=0;i<fps/5;i++) {
    const from=m.yaw
    settleLook(m,1/fps)
    assert.ok(m.yaw>=from && m.yaw<=m.ty)
  }
  return m
}
for (const fps of [20,30,60,120]) {
  const a=turn(fps), b=turn(240)
  for(const k of ['yaw','pit','wy','wp']) close(a[k],b[k])
  assert.ok(a.yaw>Math.PI*.9)
}
const hand={x:0,y:0,pitch:0,yaw:0,roll:0}
function step(angle,still=false,calm=false,water=0) {
  placeHead(cam,state(),hand,{x:0,y:0},angle,1.52,0,still,calm,water)
  return cam.position.y-EYE_HEIGHT
}
close(step(0,true),0)
close(step(0,false,true),-.0016)
close(step(0,false,false,.8),0)
for(let i=0;i<240;i++) {
  assert.ok(Math.abs(step(i*Math.PI/120))<=.01001)
  assert.ok(Math.abs(cam.position.x)<=.00651)
}
cam.position.set(0,EYE_HEIGHT,0)
cam.rotation.set(0,0,0,'YXZ')
const scene={car:{doors:{y:0}}}
close(focusDistance(cam,scene),3.85)
close(focusDistance(cam,{office:{lens:true}}),4.6)
close(focusDistance(cam,{kind:'shadow',walker:{side:0,z:-1.2}}),1.2)
cam.rotation.x=-Math.PI/2
close(focusDistance(cam,scene),EYE_HEIGHT+.03)
cam.rotation.set(0,Math.PI/2,0)
close(focusDistance(cam,scene),1.41)
scene.car.doors.y=1
close(focusDistance(cam,scene),3.85)
cam.position.x=PLATFORM_MARK
close(focusDistance(cam,scene),PLATFORM_MARK-1.49)
const scale=cocScale(28,22.5,1/3.85)
assert.ok(scale>.003 && scale<.0032)
console.log('Passed 28 mm gate, zoom, turn damping, gait limits, framing and focus.')
