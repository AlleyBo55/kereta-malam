// Seconds of continuous running on dry flooring and seconds on the ground.
const SPRINT = 10.5, RECOVERY = 3.2
const unit = x => Math.max(0, Math.min(1, x))
function ease(t) {
  const x = unit(t)
  return x * x * (3 - 2 * x)
}

export class Fatigue {
  constructor(snd, calm = false) {
    this.snd = snd
    this.land = calm ? .86 : .52
    this.rise = calm ? 1.54 : 1.88
    this.energy = 1
    this.down = this.winded = false
    this.drop = this.falls = this.grounded = this.rest = this.nextBreath = 0
  }

  // Use the train's existing 3.5 s inhale/exhale sample, centred on Kai.
  // Schedule one cycle at a time so slowing down changes the next breath.
  breathe(dt) {
    this.nextBreath -= dt
    if (this.nextBreath > 0 || this.energy > .8) return
    const effort = 1 - this.energy, rate = 1 + .52 * effort
    this.snd?.play?.('breath', { bus: this.snd.exertion, g: .03 + .13 * effort, rate, rev: 0 })
    this.nextBreath = 3.5 / rate + .1
  }

  // The caller applies movement from the returned running state, and locks
  // horizontal velocity while down. Keep advancing even when input is locked.
  update(dt, moving, sprintHeld, wade = 0) {
    if (!Number.isFinite(dt) || dt <= 0) return false
    let remaining = dt
    let running = !!(moving && sprintHeld && !this.winded)
    if (running) {
      const cost = (1 + .4 * unit(wade)) / SPRINT
      this.energy -= dt * cost
      this.rest = .7 // Tapping sprint does not bypass the rest interval.
      if (this.energy <= 1e-9) {
        remaining = Math.max(0, -this.energy / cost)
        running = false
        this.winded = this.down = true
        this.falls++
        this.energy = this.grounded = this.rest = 0
        this.snd?.cloth?.(-1, .09)
      }
    }
    if (this.down) {
      const start = this.grounded, t = start + remaining
      if (start < this.land && t >= this.land) {
        this.snd?.play?.(wade > .1 ? 'slosh' : 'thump', { g: .23, rate: .82, lp: 1100, rev: .09 })
      }
      if (start < this.rise && t >= this.rise) this.snd?.cloth?.(1, .05)
      this.grounded = t
      const standing = ease((t - this.rise) / (RECOVERY - this.rise))
      this.drop = ease(t / this.land) * (1 - standing)
      this.energy = .3 * unit((t - this.land) / (RECOVERY - this.land))
      remaining = Math.max(0, t - RECOVERY)
      if (t >= RECOVERY - 1e-9) {
        this.down = false
        this.drop = 0
      }
    }
    if (!running && !this.down) {
      const rested = Math.max(0, remaining - this.rest)
      this.rest = Math.max(0, this.rest - remaining)
      this.energy = unit(this.energy + rested * (moving ? .085 : .17))
      // A held button after a fall must not trigger another involuntary run.
      if (this.winded && !sprintHeld && this.energy >= .5) this.winded = false
    }
    this.breathe(dt)
    return running
  }
}
