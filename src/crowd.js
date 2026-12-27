import * as THREE from 'three'
import { eyelids } from './sleep.js'

const { smoothstep } = THREE.MathUtils
const euler = new THREE.Euler(0,0,0,'YXZ'), look = new THREE.Quaternion()
const localEye=new THREE.Vector3(), aim=new THREE.Vector3(), eyeTurn=new THREE.Quaternion()
const gazeInverse=new THREE.Matrix4()

// Each apparition needs its own gaze. Share the seated geometry, bakes and
// bind matrices with the commuters, but keep these rigs out of collision.
function sitter(p, side, z, index) {
  const root = new THREE.Group()
  root.position.set(side*p.seat.depth,0,z)
  root.rotation.y = -side*Math.PI/2
  const bones = p.J.map(j => {
    const bone = new THREE.Bone()
    bone.position.copy(j)
    return bone
  })
  p.m.par.forEach((parent,i) => {
    if(parent < 0) return
    bones[parent].add(bones[i])
    bones[i].position.sub(p.J[parent])
  })
  const sk = new THREE.Skeleton(bones,p.sk.boneInverses)
  bones[1].scale.y = 1+.051*Math.sin(index*2.63)
  function piece(src,mat) {
    const mesh = new THREE.SkinnedMesh(src.geometry,mat)
    mesh.bindMode = THREE.DetachedBindMode
    mesh.bind(sk,src.matrix)
    mesh.matrixAutoUpdate = false
    mesh.matrix.copy(src.matrix)
    mesh.frustumCulled = false
    root.add(mesh)
    return mesh
  }
  const body = piece(p.body,p.mat)
  const hair = p.hair.map(h => piece(h,h.material))
  const feet = p.root.children.find(o => o.isMesh && !o.isSkinnedMesh)
  if(feet) root.add(feet.clone())
  const neutral = new THREE.Quaternion().setFromEuler(euler.set(
    -Math.asin(p.fw.y), Math.atan2(p.fw.x,p.fw.z), 0)).invert()
  const tilt = Math.sin(index*4.1)*.12
  const reaction = .5+.5*Math.sin(index*2.315)
  const forward=p.fw.clone().normalize()
  // The benches don't move. Enclose the seated poses from shoe to hair,
  // including the height variation and room for shoulders to turn.
  const x=.8*side
  const bounds=new THREE.Box3(new THREE.Vector3(x-.67,-.08,z-.5),new THREE.Vector3(x+.67,1.58,z+.5))
  return {p, root, sk, bones, body, hair, neutral, side, tilt, reaction, forward, bounds}
}

function fill(n) {
  const cast = n.folk.list.filter(p => p.smile && p.seat && p.sk)
  const rows = []
  if(!cast.length) return rows
  // Keep each bench crowded but vary the gaps. Never sit two identical
  // people shoulder to shoulder if another face is available.
  for(const z of [-4.82,0,4.82]) for(const side of [-1,1]) {
    const gap = Math.random()<.67 ? Math.floor(Math.random()*5)-2 : null
    let last
    for(let i=-2; i<=2; i++) {
      if(i===gap) continue
      const choices = cast.filter(p => p!==last)
      const p = choices[Math.floor(Math.random()*choices.length)] || cast[0]
      last = p
      const offset = i*.636 + (Math.random()-.5)*.044
      const row = sitter(p,side,z+offset,rows.length)
      rows.push(row)
      n.scene.add(row.root)
    }
  }
  return rows
}

export function warmCrowd(n) {
  if(!globalThis.document?.createElement || n.wait || n.preparedRows)return
  n.preparedRows=fill(n)
  for(const row of n.preparedRows)row.root.visible=false
}

function stare(row, me, time, small) {
  const {p, root, side, bones, hair, body, neutral, tilt} = row
  const dz = me.z-root.position.z, dx = me.x-root.position.x
  const d = Math.hypot(dx,dz)
  body.geometry = p.lods[d<(small?1.45:2.2) ? 0 : d<(small?2.6:4) ? 1 : 2]
  for(let i=0;i<hair.length;i++) {
    const {lods,min} = p.hair[i].userData
    hair[i].visible = d<min
    hair[i].geometry = d>2 && lods[1] ? lods[1] : lods[0]
  }

  // Turn up the aisle in a wave, then keep unbroken eye contact even
  // when Kai walks past. The shoulders take a little of the rotation.
  const local = time-Math.min(.45,.046*d)-.21*row.reaction
  const turn = smoothstep(local,.12,.99)
  const height = p.J[52].y+(bones[1].scale.y-1)*(p.J[52].y-p.J[1].y)
  const pitch = -Math.atan2((me.eye || 1.52)-height,d)
  // The eye muscles finish tracking before the chin and shoulders settle.
  const settle=smoothstep(local,.68,1.62)
  look.setFromEuler(euler.set(pitch+.036*(1.-settle),Math.atan2(side*dz,-side*dx),tilt*settle)).multiply(neutral)
  bones[3].quaternion.identity().slerp(look,turn*.12)
  bones[4].quaternion.identity().slerp(look,turn*.37)
  bones[5].quaternion.identity().slerp(look,turn*.51)
  const blink=smoothstep(local,.22,.28)*(1-smoothstep(local,.31,.43))
  bones[54].quaternion.setFromAxisAngle(p.la,p.lid*(.45-turn*.53+.28*blink))
  bones[55].quaternion.copy(bones[54].quaternion)
  bones[0].updateMatrixWorld(true)
  if(turn>.01&&d<(small?2.3:4.5)){
    // Each clone shares the source material, but has independent eye
    // joints. Aim each one from its own socket so the gaze converges.
    gazeInverse.copy(bones[5].matrixWorld).invert()
    localEye.set(side*dz,me.eye||1.52,-side*dx).applyMatrix4(gazeInverse)
    for(let i=52;i<=53;i++){
      const eye=bones[i]
      aim.copy(localEye).sub(eye.position).normalize()
      eyeTurn.setFromUnitVectors(row.forward,aim)
      eye.quaternion.identity().rotateTowards(eyeTurn,.43*smoothstep(local,.12,.45))
      eye.updateMatrixWorld(true)
    }
  }
}

// After camera motion and zoom. The rigs are detached, so an unseen row
// can skip the entire skeleton traversal and resume at the current beat.
export function poseCrowd(n, frustum) {
  const s=n.crowd
  if(!s?.present)return
  const small=n.folk.small||n.ctx.quality?.level==='low'
  for(const row of s.rows) {
    row.root.visible=frustum.intersectsBox(row.bounds)
    if(row.root.visible)stare(row,n.me,s.time,small)
  }
}

function clear(state) {
  for(const {root,sk,p} of state.rows) {
    root.removeFromParent()
    sk.dispose()
    p.smile.x = p.smile.z = 0
    p.gz.set(0,0,0,0)
  }
  state.rows.length = 0
  state.present = false
}

// A single blink hides the cut. Use local time so previews, paused games
// and the first frame after a station wait get the same complete beat.
export function crowd(n, dt) {
  let s = n.crowd
  const lamps = n.ctx.emptyAisle ??= {value:0}
  if(n.kind!=='crowd' || !n.started || n.complete) {
    lamps.value = 0
    if(s) {
      clear(s)
      s.lids?.remove()
      n.crowd = null
    }
    return
  }
  if(n.wait) return
  // glassTime runs after the seats empty, even once the blink is over.
  // Reduced motion jumps to the settled lighting while the lids are shut.
  if(s?.vanished) lamps.value = n.calm ? 3 : Math.min(3,.01+n.glassTime)
  if(!s) {
    n.crowd = s = {rows:n.preparedRows??fill(n), time:0, present:true, vanished:false, blink:0}
    n.preparedRows=null
    for(const row of s.rows)row.p.smile.z=1
    n.snd.chatter?.()
  }
  if(s.vanished && !s.blink) return
  s.time += dt
  if(!s.laugh && s.time>=1.35) {
    s.laugh = true
    n.snd.laughter?.()
  }
  if(s.present) {
    const grin = smoothstep(s.time,.87,1.91)
    for(const row of s.rows) {
      row.p.smile.x = grin
      row.p.gz.set(0,0,-.12,1)
      row.p.light.w = 0
    }
  }
  if(!s.shut && s.time >= (n.inspected ? 4.6 : 7.2)) {
    s.shut = s.time
    s.lids = eyelids(n.calm)
  }
  if(!s.shut) return
  const t = s.time-s.shut
  s.blink = smoothstep(t,0,.25) * (1-smoothstep(t,.36,.78))
  if(s.present && t>=.25) {
    s.blink = 1
    clear(s)
    s.vanished = true
    lamps.value = n.calm ? 3 : .01
  }
  s.lids?.draw(s.blink)
  if(s.vanished && !s.blink) {
    s.lids?.remove()
    s.lids = null
  }
}
