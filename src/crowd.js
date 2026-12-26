import * as THREE from 'three'
import { eyelids } from './sleep.js'

const { smoothstep } = THREE.MathUtils
const euler = new THREE.Euler(0,0,0,'YXZ'), look = new THREE.Quaternion()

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
  return {p, root, sk, bones, body, hair, neutral, side, tilt}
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
  root.visible = Math.sin(me.yaw)*dx + Math.cos(me.yaw)*dz > -1
  if(!root.visible) return
  const d = Math.hypot(dx,dz)
  body.geometry = p.lods[d<(small?1.45:2.2) ? 0 : d<(small?2.6:4) ? 1 : 2]
  for(let i=0;i<hair.length;i++) {
    const {lods,min} = p.hair[i].userData
    hair[i].visible = d<min
    hair[i].geometry = d>2 && lods[1] ? lods[1] : lods[0]
  }

  // Turn up the aisle in a wave, then keep unbroken eye contact even
  // when Kai walks past. The shoulders take a little of the rotation.
  const turn = smoothstep(time-Math.min(.45,.046*d),.17,1.06)
  const pitch = -Math.atan2((me.eye || 1.52)-p.J[52].y,d)
  look.setFromEuler(euler.set(pitch,Math.atan2(side*dz,-side*dx),tilt)).multiply(neutral)
  bones[3].quaternion.identity().slerp(look,turn*.12)
  bones[4].quaternion.identity().slerp(look,turn*.37)
  bones[5].quaternion.identity().slerp(look,turn*.51)
  bones[54].quaternion.setFromAxisAngle(p.la,p.lid*(.45-turn*.53))
  bones[55].quaternion.copy(bones[54].quaternion)
  bones[0].updateMatrixWorld(true)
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
      stare(row,n.me,s.time,n.folk.small||n.ctx.quality?.level==='low')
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
