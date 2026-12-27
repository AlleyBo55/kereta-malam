// Dimensions in millimetres for the optics, metres for the player.
// Long-edge gate on a 3:2 camera. Expand the gate on tall phones and very
// wide monitors to retain peripheral interactions without stretching pixels.
export const EYE_HEIGHT = 1.60
export const PLATFORM_MARK = 3.96
export const LENS_MM = 28
export function framePOV(camera,zoom=1) {
  const a=camera.aspect
  const gate=a<1 ? Math.min(48,Math.max(36,21/a)) : Math.max(36,18*a)
  camera.filmGauge=gate
  camera.setFocalLength(LENS_MM/zoom)
}

// Exact solution of a critically damped spring with a fixed target per tick.
// The angle is continuous across the +/-pi seam, including a full turn.
export function settleLook(m,dt) {
  const rate=20, decay=Math.exp(-rate*dt)
  const turn=m.yaw-m.ty, tilt=m.pit-m.tp
  const dy=(m.wy||0)+rate*turn, dp=(m.wp||0)+rate*tilt
  m.yaw=m.ty+(turn+dy*dt)*decay
  m.pit=m.tp+(tilt+dp*dt)*decay
  m.wy=((m.wy||0)-rate*dy*dt)*decay
  m.wp=((m.wp||0)-rate*dp*dt)*decay
}

// Foot contacts already drive Hand. Keep a centred, restrained vertical
// arc so the horizon doesn't gain height at a sprint or dip when stopping.
export function placeHead(cam,m,hand,sway,phase,speed,jolt,still,calm,water) {
  const motion=still ? 0 : calm ? .16 : 1
  const gait=motion*Math.min(1.22,speed/1.52)*(1-Math.min(1,water/.62))
  const side=.0065*Math.sin(phase)*gait+hand.x
  const rise=-.010*Math.cos(phase*2-.28*Math.sin(phase*2))*gait
  const roll=.0018*Math.sin(phase)*gait-.0032*motion*Math.max(-4,Math.min(4,m.wy||0))
  cam.position.set(m.x+side*Math.cos(m.yaw)+sway.x*.075*motion,
    m.eye+rise+hand.y+jolt*.003*motion,
    m.z-side*Math.sin(m.yaw)+sway.y*.045*motion)
  cam.rotation.set(m.pit+hand.pitch+jolt*.0018*motion,m.yaw+hand.yaw,
    -sway.x*.065*motion+hand.roll+roll)
}

// Aim for the first plausible surface along the optical axis. A glass
// partition or swaying hand loop must not drag focus back from the aisle.
// All distances here are positive view-space depths in metres.
export function focusDistance(cam,n) {
  const p=cam.position, pitch=cam.rotation.x, yaw=cam.rotation.y
  const x=-Math.sin(yaw)*Math.cos(pitch), z=-Math.cos(yaw)*Math.cos(pitch)
  const y=Math.sin(pitch), office=!!n.office?.lens
  let d=office?4.6:3.85
  if(y<-.15)d=Math.min(d,(p.y+.03)/-y)
  else if(y>.15)d=Math.min(d,((office?2.94:2.22)-p.y)/y)
  if (!office && Math.abs(p.x)<1.4 && Math.abs(x)>.15 && n.car?.doors?.y<.1)
    d=Math.min(d,(Math.sign(x)*1.41-p.x)/x)
  if(p.x>1.6 && x<-.3)d=Math.min(d,(1.49-p.x)/x)
  const subject=n.kind==='shadow' ? n.walker : n.kind==='blood' ? n.pocong?.anchor?.position : null
  if(subject && !subject.gone){
    const dx=(subject.side??subject.x)-p.x, dz=subject.z-p.z
    const depth=dx*x+dz*z
    if(depth>.4 && Math.abs(dx*z-dz*x)<.25+.23*depth && Math.abs(y)<.42)d=Math.min(d,depth)
  }
  return Math.max(.65,d)
}

// Thin lens circle-of-confusion radius in frame heights per inverse metre.
// An f/5.6 lens leaves a usable zone either side of the intended subject.
export function cocScale(mm,gateHeight,dioptres) {
  return mm*mm/(2*5.6*gateHeight*(1000-mm*dioptres))
}
