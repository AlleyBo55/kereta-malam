// The swimmer and the lens follow the same travelling crest as water.js.
// The packet starts one continuous swim even if Kai stops or turns around.
import { MathUtils } from 'three'
const { smoothstep } = MathUtils
const entry = new WeakMap()

function surface(n, x, z) {
  const water = n.dr.water
  const u = water.U.uSurge.value
  let level = water.depth(x,z,n.dr.level)
  if (u?.z > 0) {
    const d = (z-u.x)*u.y + .19*x*x + .06*Math.sin(5.6*x)
    level += u.z * (Math.exp(-(d>0 ? 4.8 : 1.65)*d*d)
      + .32*Math.exp(-2.6*(d+1.55)**2) + .13*Math.exp(-2*(d+2.95)**2))
  }
  return level
}

function immersion(n) {
  if (n?.kind !== 'flood' || !n.gift?.collected || n.complete || !n.started) return 0
  // The packet survives a wrong exit, but the carriage clock starts over.
  let start = entry.get(n.gift)
  if (!start || start.round !== n.round || n.age < start.at) {
    start = {round:n.round, at:n.age}
    entry.set(n.gift,start)
  }
  const depth = n.dr.water.depth(n.me.x,n.me.z,n.dr.level)
  const rise = smoothstep(n.age-start.at,0,1.04)*smoothstep(depth,.52,.88)
  return rise * (1-smoothstep(n.floodExit?.progress || 0,.13,.62))
}

export function swimCamera(cam, n) {
  const blend = immersion(n)
  const p = n.floodExit?.progress || 0
  // Follow the withdrawing sheet with a glance. Mouse and touch aim win.
  const look = smoothstep(p,0,.35)*(1-smoothstep(p,.61,.98))
  cam.rotation.x -= look*.195*(1-smoothstep(Math.abs(n.me.pit),.12,.52))
  if (!blend) return
  const {me} = n
  const effort = smoothstep(Math.hypot(me.vx,me.vz), .02,1.08)
  const phase = (n.age-entry.get(n.gift).at)*2.24 + (me.step || 0)*.72
  // Head and body lift together on the recovery. The shoulder rolls to the
  // opposite side before the next pull, with a small dip for the exhale.
  const roll = Math.sin(.5*phase-.86)
  const lift = Math.sin(phase-.41)
  const wave = surface(n,cam.position.x,cam.position.z)
  // Feet find the floor as the crest returns. Never ride the sinking
  // waterline down towards Kai's knees.
  const footing=n.floodExit?.initial || 0
  const target = Math.min(1.63,Math.max(footing,wave)+.146+(.024+.048*effort)*lift)
  cam.position.y += (target-cam.position.y)*blend
  cam.rotation.z += blend*roll*(.011+.036*effort)
  cam.rotation.x += blend*(.026+(.009+.029*effort)*Math.sin(phase-.78))
}

// No secondary scene capture. The same uniforms drive the light and full
// film passes. A few drops survive the cut back into a dry carriage.
export function wetLens(U, n, cam, dt, still, calm) {
  const swim = U.swim.value
  const wet = immersion(n)
  const f=n?.floodExit
  const p=f?.progress || 0
  const tear=n?.gift?.tear || 0
  // Water peels off the glass once. Residual drops cross the joint with
  // Kai, even on a slow walk. The handoff bead never raises the waterline.
  const residue=f ? smoothstep(p,.15,.62)*(1-smoothstep(f.t+f.after,3.85,8.2)) : 0
  U.floodLens.value.set(smoothstep(p,.17,.7),residue,tear)
  swim.x = wet
  swim.w = Math.max(wet,residue*.68,swim.w-dt*.66,tear*.001)
  if (swim.w<=0) return
  if (!still && !calm) swim.y += dt
  const level = wet ? surface(n,cam.position.x,cam.position.z) : 0
  const effort = wet ? smoothstep(Math.hypot(n.me.vx,n.me.vz),0,1.08) : 0
  swim.z += (effort-swim.z)*(1-Math.exp(-dt*7))
  const basis = cam.matrixWorld.elements
  const fov = 2*Math.tan(cam.fov*Math.PI/360)/cam.zoom
  // Signed height of each ray at arm's length. Roll, pitch and optical zoom
  // all affect the meniscus. Keep the exit above it when a wave breaks.
  const height = calm || still ? .185 : Math.max(.032,cam.position.y-level)
  const range = .43+.09*swim.z
  U.waterline.value.set(basis[1]*cam.aspect*fov,basis[5]*fov,
    -basis[9]+height/range, calm || still ? 0 : 1)
}

// Sample two scales of rising air and a sparse layer of residual drops.
// Spherical refraction bends the actual scenery. A dark rim and a pair of
// highlights follow each bead, including when it slides out of the picture.
export const WATER_LENS = `
  uniform vec4 swim, waterline;
  uniform vec3 floodLens;
  float silt = 0., reflection = 0., beadRim = 0.;
  vec2 bead(vec2 p, float scale, float dy, float strength, float stretch) {
    if(strength<.003) return vec2(0.);
    vec2 grid=p*scale;
    grid.y-=dy*(.72+.5*hs(vec2(floor(grid.x),3.83)));
    vec2 cell=floor(grid);
    float r=hs(cell+31.);
    vec2 q=fract(grid)-.5-.48*(vec2(hs(cell+18.),hs(cell+1.))-.5);
    float radius=.037+.175*r*r;
    q.y*=stretch;
    q/=radius;
    float d=dot(q,q);
    if(d>1.21) return vec2(0.);
    float aa=clamp(px.y*scale/radius,.025,.47);
    float body=(1.-smoothstep(.91-aa,1.+aa,d))*strength;
    float edge=smoothstep(.36,.93,d);
    float hot=max(0.,1.-6.*length(q-vec2(-.35,.43)));
    reflection+=body*(hot*.78+edge*max(0.,-.47*q.y-.22*q.x)+.022);
    beadRim+=body*(.11+.62*edge);
    return q*radius/scale*body*(.38+.41*edge);
  }
  // A larger bead creeps down the glass under its own weight. Compress
  // the image at its centre and bend it back sharply at the lower rim.
  vec2 runnel(vec2 p, float size, float power){
    vec2 x=p/size;
    x.x*=1.+clamp(.31*x.y,-.18,.32);
    x.y*=.82;
    float d=dot(x,x);
    if(d>1.12) return vec2(0.);
    float wet=power*(1.-smoothstep(.89,1.12,d));
    float edge=smoothstep(.54,1.,d);
    float shine=max(0.,1.-9.*length(x-vec2(-.33,.44)));
    reflection+=wet*(.48*shine+.14*edge*max(-x.y,0.)+.012);
    beadRim+=wet*(.065+.33*edge);
    return x*size*wet*(.46-.93*edge);
  }
  vec2 skim(vec2 uv,vec2 q){
    if(swim.w<=.001 && floodLens.z<=0.) return uv;
    float time=swim.y, effort=swim.z;
    vec2 p=(q-.5)*vec2(asp,1.);
    vec3 wave=textureLod(nz,p*vec2(.07,.046)+vec2(.017,-.052)*time,0.).rgb-.5;
    float depth=dot(waterline.xy,q-.5)+waterline.z;
    depth+=.026*sin(10.*p.x+time*3.5)+wave.r*(.036+.063*effort);
    float sheet=swim.x*(1.-smoothstep(-.045,.023,depth));
    float line=swim.x*(1.-smoothstep(.0,.021,abs(depth)));
    float froth=swim.x*(1.-smoothstep(-.14,.056,depth))*(.56+.44*effort);
    vec2 bubbles=p;
    bubbles.x+=.016*sin(p.y*13.+time*2.1);
    vec2 bend=bead(bubbles,7.,time*1.52,froth,1.06);
    bend+=bead(bubbles+.317,16.,time*2.7,sheet*.83,1.21);
    float sides=smoothstep(.14,.48,length(p*vec2(.71,.85)));
    bend+=bead(p+.739,6.4,-time*.16,swim.w*sides*.74,.89);
    bend+=(wave.gb*.032+vec2(.0,.017))*sheet;
    if(floodLens.y>.001){
      float clear=floodLens.x;
      float lip=p.y-.22+.83*clear+.063*sin(11.*p.x+time)+.09*wave.r;
      float wash=(1.-smoothstep(.008,.058,abs(lip)))*floodLens.y;
      bend+=vec2(.01*wave.r,.013)*wash;
      reflection+=wash*.067;
      bend+=bead(p+vec2(.272,-.51),5.6,-time*.62,floodLens.y*sides*.57,.66);
    }
    if(floodLens.z>0.){
      float roll=floodLens.z;
      vec2 pos=vec2(.038*roll-.021,.55-.712*roll*roll);
      bend+=runnel(p-pos,.039+.035*roll,smoothstep(.04,.38,roll));
    }
    reflection+=line*(.13+.15*wave.b);
    silt=sheet;
    return uv-bend*vec2(1./asp,1.)*waterline.w;
  }
  vec3 throughWater(vec3 colour){
    vec3 dim=colour*vec3(.52,.61,.56)+vec3(.031,.064,.062);
    return mix(colour,dim,silt)*(1.-min(.79,beadRim))+vec3(.85,.96,.9)*reflection;
  }
`
