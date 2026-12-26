import { bodyPulse } from './panic.js'
import { swimCamera } from './swim.js'
const ease = x => x < 0 ? 0 : x > 1 ? 1 : x*x*(3-2*x)

// Keep the feet planted down the aisle. Turn just the head, returning to
// the player's actual pitch and heading at either end of the train.
export const OFFICE_LOOK_END = 5
export function officeLook(cam,n) {
  const t=n.age
  if(n.calm) {
    // Hold the same four views without sweeping across the room.
    if(t<1.15) cam.rotation.x=-1.54
    else if(t<2.48) cam.rotation.y+=.85
    else if(t<3.81) cam.rotation.y-=.91
    return
  }
  const rise=ease((t-.66)/1.21)
  const left=ease((t-1.35)/.89)
  const right=ease((t-2.62)/1.1)
  const centre=ease((t-3.99)/.83)
  const glance=.85*left-1.76*right+.91*centre
  const ache=ease((t-2.15)/.19)*(1-ease((t-2.38)/.47))
  const breath=.028*ease((t-.22)/.48)-.045*ease((t-.97)/.75)+.017*ease((t-2.56)/1.33)
  const pulse=bodyPulse(n)*(1-centre)
  cam.position.y+=breath-.082*(1-rise)-.051*ache+.006*pulse
  cam.rotation.x+=(-1.54-cam.rotation.x)*(1-rise)-.106*ache-.038*(left-centre)+.008*pulse
  cam.rotation.y+=glance
  cam.rotation.z+=-.021*glance+.045*ache-.012*(1-rise)
}

// The camcorder settles a few degrees higher when Kai notices her face.
// Let go if he pans away or steps past her. Never steer his actual view.
function holdFace(cam, n) {
  const w = n.walker
  if (!w || w.gone) return 0
  const {yaw, pit, wy} = n.me
  const dx=cam.position.x-w.side, dz=cam.position.z-w.z
  const depth=dx*Math.sin(yaw)+dz*Math.cos(yaw)
  if (depth<=.22) return 0
  const angle=Math.atan2(dx*Math.cos(yaw)-dz*Math.sin(yaw),depth)
  const steady=(1-ease(Math.abs(wy || 0)/1.8))*(1-ease((Math.abs(angle)-.18)/.47))
  const watch=steady*(1-ease((Math.abs(pit || 0)-.29)/.32))*ease((depth-.22)/.44)
  const focus=watch*ease(n.scareAge/.66)
  const tilt=Math.atan2(1.66-cam.position.y,depth)-cam.rotation.x
  cam.rotation.x+=focus*Math.min(.135,Math.max(-.052,tilt*.58))
  cam.rotation.y+=focus*Math.min(.058,Math.max(-.058,angle*.46))

}

export function react(cam, n, dt) {
  const on = n.started && !n.complete && !n.puzzle && !n.fatigue.down
  const k = on ? n.kind : 'quiet', a = n.age
  const take = ease((a-.9)/.55) * (1-ease((a-2.6)/1.7))
  const swell = ease((a-.9)/3)
  let zoom = 1
  // No idle lens zoom or drift. Reactions are confined to a scene beat.
  if (k === 'flood') {
    const t=n.scareAge
    const focus=ease(t/.94)*(1-ease((t-4.06)/.92))
    const turn=Math.atan2(cam.position.x+1.385,cam.position.z+4.28*n.entry)-n.me.yaw
    const delta=Math.atan2(Math.sin(turn),Math.cos(turn))
    if(Math.abs(delta)<1.5 && Math.abs(n.me.pit)<.46){
      cam.rotation.y+=delta*focus*.83
      cam.rotation.x+=(-.055-.155*ease((t-3.13)/.75)-cam.rotation.x)*focus
    }
    // Let the gaze fall naturally to the packet as it lifts into reach.
    if(!n.gift.collected && n.dr.level>.05){
      const ahead=(n.packet.position.z-n.me.z)*n.entry
      const look=ease((3.75-ahead)/2.28)*(1-ease((.6-ahead)/.58))
      cam.rotation.x-=.29*look*ease(1-Math.abs(n.me.pit)/.57)
    }
    cam.rotation.z += n.wade*.027*Math.sin(a*2.4)
    cam.position.y += n.wade*.037*Math.sin(a*3.2)
    swimCamera(cam, n)
  } else if (k === 'shadow') {
    if(!n.gift.given) holdFace(cam,n)
  } else if (k === 'crowd') {
    // Study the commuters, then pull back to the exact same empty benches.
    const crowd=n.crowd
    if (crowd?.vanished) zoom -= .042
    else if (crowd?.present) {
      const hold=ease(n.scareAge/2.2)
      zoom += .097*hold
      cam.rotation.x -= .021*hold
    }
  } else if (k === 'rooms') {
    cam.rotation.z += .024 * swell * Math.sin(a*.65)
    zoom += .027 * take
  } else if (k === 'glass') {
    const flinch = ease((a-1.56)/.18)*(1-ease((a-1.74)/.75))
    cam.rotation.x += .052 * flinch
    cam.position.y -= .08 * flinch
    zoom += .09 * take
  } else if (k === 'eyes') {
    const attention=ease(n.scareAge/1.6)*(1-ease((n.scareAge-2.6)/2.2))
    cam.rotation.z += .018*attention*n.entry
    zoom -= .061*attention
  } else if (k === 'blackout') {
    zoom -= .19 * swell * ease((10+n.entry*n.me.z)/6)
    cam.rotation.z -= .022 * swell
  }
  if (on && n.shock && n.shock.t==null) {
    const t=a-n.shock.start, p=bodyPulse(n)
    const jolt=ease(t/.12)*(1-ease((t-.12)/.54))
    const glance=ease((t-.12)/.42)*(1-ease((t-1.06)/.84))
    const empty=n.shock.source==='empty'
    const flinch=empty ? 1 : .46
    cam.position.y+=.011*p-.061*jolt*flinch
    cam.rotation.z+=.031*jolt*flinch+.005*p
    cam.rotation.x+=.007*p+.092*jolt*flinch
    if (empty) {
      // Check the bench Kai just saw occupied and glance to the opposite side.
      cam.rotation.y+=.44*glance-.23*ease((t-1.2)/.5)*(1-ease((t-1.75)/.79))
      cam.rotation.x-=.19*glance
    }
    zoom+=.046*jolt*flinch+.009*p
  }
  const x = (zoom-cam.zoom)*(1-Math.exp(-5*dt))
  if (Math.abs(x) > 1e-5) {
    cam.zoom += x
    cam.updateProjectionMatrix()
  }
}
