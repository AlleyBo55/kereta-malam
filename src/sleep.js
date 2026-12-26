import { releaseSeats } from './recordings.js'
// A slow power-up and one involuntary blink. Only the world is obscured,
// leaving the phone, controls and the route instruction readable.
const relay = .30, lit = relay + .95
import { shock } from './panic.js'
const shut = .78, opening = 1.11, awake = 1.72
const active = new WeakMap()
function smooth(t) {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}

export function eyelids(calm) {
  const doc = globalThis.document, lens = doc?.getElementById?.('lens')
  if (!doc?.createElement || !lens?.append) return
  const veil = doc.createElement('div')
  veil.setAttribute('aria-hidden', 'true')
  veil.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;contain:strict'
  const lid = top => {
    const part = doc.createElement('div')
    // Feather the lid margins. The upper lid covers more of the cornea.
    part.style.cssText = `position:absolute;left:0;width:100%;${top ? 'top:0;height:79%' : 'bottom:0;height:62%'};
      background:radial-gradient(ellipse 72% 18% at 50% ${top ? 100 : 0}%,
        transparent 18%,rgba(5,3,2,.4) 56%,#030303 98%);will-change:transform`
    veil.append(part)
    return part
  }
  const upper = !calm && lid(true), lower = !calm && lid(false)
  if (calm) veil.style.background = '#030303'
  lens.append(veil)
  return {
    draw(amount) {
      if (calm) {
        veil.style.opacity = String(amount)
        return
      }
      const d = (1 - amount) * 100
      upper.style.transform = `translateY(-${d}%)`
      lower.style.transform = `translateY(${d}%)`
    },
    remove() { veil.remove() }
  }
}

// Entering adds body.in synchronously, sometimes a frame before the first
// update. Cover the world from that instant but leave the menu as it was.
function prime() {
  const doc = globalThis.document
  if (!doc?.head?.append || !doc.createElement) return
  const rule = doc.createElement('style')
  rule.textContent = 'body.in #lens{background-color:#030303}'
  doc.head.append(rule)
  return rule
}

function power(n, beat, on, gain) {
  beat.off = !on
  n.snd?.hum?.(on ? 1 : .08)
  if (gain) n.snd?.play?.('relay', { g: gain, rate: on ? .94 : .75, rev: .16 })
}

// Commute recalculates each light every frame. Let the tubes come back
// under the veil so the first thing visible is the platform outside.
function dim(n, amount) {
  if (!n.lit) return
  for (let i = 0; i < n.lit.length; i++) n.lit[i] *= 1 - .97 * amount
  if (n.ctx?.dim) n.ctx.dim.value = n.lit[0]
}

function finish(n, beat) {
  beat.rule?.remove()
  beat.lids?.remove()
  if (beat.off) n.snd?.hum?.(1)
  active.delete(n)
  if (n.asleep) n.woke = true
  n.asleep = false
}

export function halfAsleep(n, dt) {
  let beat = active.get(n)
  if (beat && n.age < beat.age) {
    finish(n, beat)
    beat = null
  }
  if (n.wait) { n.asleep = n.woke = false; n.blinkAt = null }
  if (n.preview || n.round || n.cleared || n.kind !== 'quiet' || n.woke) {
    if (beat) finish(n, beat)
    return
  }
  if (!beat) {
    beat = { rule: n.wait ? prime() : null, age:0 }
    active.set(n, beat)
  }
  // Use game time, not CSS timers or wall time, so a hidden tab pauses the beat.
  if (n.wait || !(dt > 0) || globalThis.document?.hidden) return
  beat.age = n.age
  if (beat.rule) {
    beat.rule.remove()
    beat.rule = null
  }
  if (n.age < lit) {
    if (!beat.start) {
      beat.start = true
      beat.lids = eyelids(true)
      power(n, beat, false)
    }
    if (beat.off && n.age >= relay) power(n, beat, true, .14)
    const darkness = 1 - smooth((n.age - relay) / (lit - relay))
    beat.lids?.draw(darkness)
    dim(n, darkness)
    return
  }
  if (beat.start) {
    beat.start = false
    beat.lids?.remove()
    beat.lids = null
    if (beat.off) power(n, beat, true, .14)
  }
  // Sprinting Kai reaches the occupied bays before the idle timeout.
  if (n.blinkAt == null) {
    if (n.age < 1.55 || (-n.entry*n.me.z > 4.85 && n.age < 6.2)) return
    n.blinkAt=n.age
  }
  const eyeTime=n.age-n.blinkAt
  if (!beat.blink) {
    beat.blink = true
    beat.lids = eyelids(n.calm)
    power(n, beat, false, .085)
    n.snd?.focus?.(1.55)
  }
  if (eyeTime >= shut && !n.asleep) {
    n.asleep = true
    releaseSeats(n)
    // Remember the missing riders even if Kai backs through a gangway
    // before inspecting the car. Never touch the answer or scoring state.
    if (n.rake) {
      n.rake.empty = true
      for (const id of Object.keys(n.rake.at || {})) n.rake.gone?.add(id)
      n.reseat?.()
    }
    // One last bench creak in the direction Kai was facing.
    n.snd?.creak?.(-.64 * Math.sin(n.me?.yaw || 0), .075)
  }
  if (beat.off && eyeTime >= opening) power(n, beat, true, .1)
  if (eyeTime >= awake) {
    finish(n,beat)
    if(!n.shock) shock(n,'empty')
    return
  }
  const amount = smooth(eyeTime / shut) * (1 - smooth((eyeTime - opening) / (awake - opening)))
  dim(n, amount)
  beat.lids?.draw(amount)
}
