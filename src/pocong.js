import { downloadScene } from './scene-stream.js'
import { Group, MathUtils, Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { createSmoker, cigarette } from './garpit.js'
import { createPocong } from './pocong-figure.js'
import { leadJaw } from './recordings.js'

const { smoothstep }=MathUtils
const SIDE=.81, DOOR=7.26
export const CHANGE=4.2, RELEASE=17.86
export const pastPocong = n => n.me.z * n.entry < -DOOR

export function pocongBearing(n) {
  return Math.atan2(n.me.x+SIDE*n.entry,n.me.z+DOOR*n.entry)
}
export function seesPocong(n) {
  if(!n.inspected || !n.prints?.seen || n.garpit.given || n.garpit.kept || pastPocong(n))return false
  const cam=n.plat?.cam
  const half=Math.atan(Math.tan((cam?.fov||64)*Math.PI/360)*(cam?.aspect||1.5))
  return Math.cos(pocongBearing(n)-n.me.yaw)>Math.cos(Math.min(1.04,half+.06)) &&
    Math.abs(n.me.pit||0)<.59
}

function contact(){
  const shade=new Mesh(new PlaneGeometry(.89,.67),new ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 v;
      void main(){v=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;
      void main(){gl_FragColor=vec4(.004,.002,.001,.82*(1.-smoothstep(.05,1.,length(v))));}`
  }))
  shade.rotation.x=-Math.PI/2
  shade.position.y=.006
  return shade
}

export async function loadPocong(n,group=n.scene) {
  if(!globalThis.document?.createElement) return
  const [ghost,man]=await downloadScene(signal=>Promise.all([createPocong(n,signal),createSmoker(n,signal)]))
  const anchor=new Group(), smoke=cigarette(n)
  anchor.name='Gerbong 05 · Pintu masuk'
  smoke.root.rotation.set(.16,-.27,0,'YXZ')
  ghost.mouth.add(smoke.root)
  ghost.root.add(contact())
  man.root.add(contact())
  anchor.add(ghost.root,man.root)
  anchor.visible=man.pack.visible=false
  group.add(anchor,man.pack)
  n.pocong={anchor,ghost,man,smoke}
}

export function canAsk(n){
  const g=n.garpit, m=n.me
  if(n.kind!=='blood'||!n.inspected||!n.started||!n.prints?.sighted||n.puzzle||n.wait||
     !g||g.given||g.kept||g.active) return false
  const dx=m.x+SIDE*n.entry, dz=m.z+DOOR*n.entry
  return Math.hypot(dx,dz)<4.15 && dz*n.entry>-.24 &&
    dx*Math.sin(m.yaw)+dz*Math.cos(m.yaw)>-.12
}

export function updatePocong(n,dt) {
  if(!n.pocong) return
  const {anchor,ghost,man,smoke}=n.pocong, g=n.garpit
  anchor.visible=n.kind==='blood'&&n.started&&n.inspected&&!n.wait&&!n.puzzle
  man.pack.visible=false
  if(!anchor.visible) {
    if(!smoke.idle) smoke.hide()
    if(!smoke.idle) man.update(0,0,'wait')
    smoke.idle=true
    return
  }
  smoke.idle=false
  anchor.position.set(-SIDE*n.entry,0,-DOOR*n.entry)
  anchor.rotation.y=(n.entry<0?Math.PI:0)+.4
  if(g.given&&!g.active) g.elapsed+=dt
  const t=g.elapsed
  const phase=g.given?'man':!g.active?'wait':t<1.2?'give':'pocong'
  ghost.update(dt,t,phase)
  man.update(dt,t,phase,CHANGE)
  smoke.root.visible=phase==='pocong'
  if(smoke.root.visible) {
    smoke.root.scale.setScalar(smoothstep(t,1.2,1.38))
    smoke.update(dt,t)
  } else smoke.hide()
}

// Both positions live in train coordinates. A lean towards the open door
// changes the lens position only. Kai remains in the middle of the aisle.
export function framePocong(n,cam,asking=false) {
  if(!n.pocong) return
  const {anchor,man:{pack}}=n.pocong, t=n.garpit.elapsed, m=n.me
  n.pocong.ghost.talk(asking && n.sceneLine?.pocong ? leadJaw(n,n.sceneLine) : 0)
  const {x,z}=anchor.position
  const lean=asking||n.calm ? 0 : smoothstep(t,.44,2.18)*(1-smoothstep(t,RELEASE-1.28,RELEASE))
  const dx=m.x-x,dz=m.z-z
  const d=Math.max(.001,Math.hypot(dx,dz))
  const dist=MathUtils.clamp(d,.91,asking && !n.calm ? 1.18 : 3.6)
  const angle=Math.atan2(dx,dz)
  const face=anchor.rotation.y
  const offset=Math.atan2(Math.sin(angle-face),Math.cos(angle-face))
  const a=face+MathUtils.clamp(offset,-.53,.53)*(1-lean*.83)
  const human=smoothstep(t,CHANGE-.16,CHANGE+.17)
  const r=dist+(.83+.16*human-dist)*lean
  cam.position.set(x+r*Math.sin(a),m.eye+.023*lean,z+r*Math.cos(a))
  cam.lookAt(x,asking ? 1.37 : 1.51+(.023+.049*human)*lean,z)
  const back=smoothstep(t,RELEASE-.87,RELEASE)
  if(back>0) {
    cam.position.x+=(m.x-cam.position.x)*back
    cam.position.z+=(m.z-cam.position.z)*back
    const delta=m.yaw-cam.rotation.y
    cam.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*back
    cam.rotation.x+=(m.pit-cam.rotation.x)*back
  }
  if(asking||t>1.56) return
  pack.visible=true
  const lift=smoothstep(t,0,.31)*(1-smoothstep(t,1.07,1.56))
  const bottom=.183*Math.tan(cam.fov*Math.PI/360)
  pack.position.set(-Math.min(.057,bottom*cam.aspect*.48),.044-bottom-.135*(1-lift),-.183)
    .applyQuaternion(cam.quaternion).add(cam.position)
  pack.quaternion.copy(cam.quaternion)
  pack.rotateY(.32)
  pack.rotateX(-.14)
  pack.rotateZ(.09+.13*(1-lift))
}
