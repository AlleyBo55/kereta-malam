import { closestDoor } from './commute.js'
import { PITCH } from './train.js'

const end = PITCH / 2
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
let mark, arrow, label

function createMark() {
  const doc = globalThis.document
  if (!doc?.createElement || !doc.body?.append) return false
  const root = doc.createElement('div')
  if (!root?.style || !root.append) return false
  mark = root
  mark.id = 'walkMark'
  mark.setAttribute?.('aria-hidden','true')
  arrow = doc.createElement('i')
  label = doc.createElement('span')
  mark.append(arrow,label)
  doc.body.append(mark)
  return true
}

// Keep the exit marker out of the way while the player is deciding
// whether to turn or speak. Both exits remain open throughout.
export function updateGuide(n, story) {
  const blood = n?.kind === 'blood'
  const hide = !n || !story || n.kind==='rooms' || n.wait || (n.preview && !blood) || n.puzzle || n.fatigue?.down ||
    (blood && (story.canAsk || story.findPocong && n.me.z*n.entry<1.3)) ||
    (n.kind==='shadow' && !n.gift.given) ||
    (n.kind==='flood' && !n.gift.collected) ||
    (!blood && n.shock && n.age-n.shock.start < 1.2 && !n.calm) || story.locked || story.done || n.exitStarted || n.asleep ||
    (!n.round && (n.age < 1.25 || (!n.woke && n.blinkAt != null))) ||
    (n.home ? n.car.doors.y < .96 : n.complete || (!blood && n.cleared >= 3 && n.inspected))
  if (hide) {
    if (mark && !mark.hidden) mark.hidden = true
    return
  }
  if (!mark && !createMark()) return

  const m = n.me, cam = n.plat?.cam
  let x = 0, z, name
  if (n.home) {
    z = closestDoor(m.z)
    // First reach the opening along the aisle. Only point out through it
    // once aligned, so a diagonal never leads straight into the bench.
    x = story.canLeave ? 1.55 : .09
    name = 'Exit'
  } else if (blood && n.inspected) {
    z = Math.cos(m.yaw) > 0 ? -end : end
    name = 'Car 6'
  } else if ((n.round || blood) && !n.inspected && n.kind!=='flood') {
    z = (4.6 - end) * n.entry
    name = blood ? 'Walk here' : 'Past doors'
  } else if (n.kind === 'shadow') {
    z = end * n.entry
    name = 'Car 04'
  } else {
    z = end * n.entry
    name = 'Next car'
  }

  // Project the floor target using Kai's heading, without inheriting camera
  // shake. The arrow remains readable at the screen edge while turning.
  const w = globalThis.innerWidth || 960, h = globalThis.innerHeight || 540
  const exit = blood && n.inspected
  const dx = x - m.x, dz = z - m.z, dy = (exit ? 1.26 : .18) - (m.eye || 1.52)
  const distance = Math.hypot(dx,dz)
  const sy = Math.sin(m.yaw), cy = Math.cos(m.yaw)
  const side = cy*dx - sy*dz, forward = -sy*dx - cy*dz
  const pitch = m.pit || 0, sp = Math.sin(pitch), cp = Math.cos(pitch)
  const depth = Math.max(.65, cp*forward + sp*dy)
  const f = h * .5 / Math.tan((cam?.fov || 65) * Math.PI / 360)
  const behind = forward < -.8 * distance
  const margin = Math.min(w*.32, Math.max(78,w*.085))
  const px = behind ? w*.5 : clamp(w*.5 + f*side/depth, margin, w-margin)
  const floor = exit ? (h < 480 ? .44 : .52) : h < 380 ? .53 : h < 470 ? .57 : .63
  // Leave room for the thumb pads, stamina and the route caption on a
  // short portrait phone. The arrow still tracks the direction of travel.
  const limit=story.touch && w<600 && w<h ? Math.min(h*floor,Math.max(h*.39,h-302)) : h*floor
  const py = behind ? Math.min(.61*h,limit) : clamp(h*.5 - f*(cp*dy - sp*forward)/depth, h*.39, limit)
  const turn = behind ? 0 : Math.atan2(side,forward)
  mark.hidden = false
  const state = behind ? 'behind' : exit ? 'ahead exit' : 'ahead'
  if (mark.className !== state) mark.className = state
  mark.style.transform = 'translate3d('+Math.round(px)+'px,'+Math.round(py)+'px,0)'
  arrow.style.transform = 'rotate('+turn.toFixed(2)+'rad)'
  const text = name + '  ' + Math.max(.1,distance).toFixed(1) + ' m'
  if (label.textContent !== text) label.textContent = text
}
