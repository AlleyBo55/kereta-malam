import * as THREE from 'three'; const VMAX = 23.5; // about 85 km/h, a normal cruising speed on this line
/** the journey over the real route: true distances between the real stations */
export class Ride {
  constructor(route) { this.R = route; this.v = 0; this.a = 0; this.x = 0; this.wait = 0; this.off = 0; this.on = () => { }; this.jump(0) }
  /** where along the line the car you are in is; s is the middle of the train */
  get at() { return this.s + this.off }
  get st() { return this.R.stations } get next() { return this.st[Math.min(this.i + 1, this.st.length - 1)][0] }
  /** just before station k (or leaving the first one) */
  jump(k, back = 420) { k = THREE.MathUtils.clamp(k, 0, this.st.length - 1); if (!k) { this.i = 0; this.s = this.st[0][1] + 60; this.v = 6 } else { this.i = k - 1; this.s = Math.max(this.st[k - 1][1] + 60, this.st[k][1] - back); this.v = Math.min(VMAX, Math.sqrt(2 * .8 * Math.max(4, this.st[k][1] - this.s))) } this.wait = 0; this.told = 0; this.a = 0 }
  get part() { const a = this.st[this.i][1], b = this.st[Math.min(this.i + 1, this.st.length - 1)][1]; return THREE.MathUtils.clamp((this.s - a) / (b - a || 1), 0, 1) }
  step(dt) {
    if (this.wait > 0) { this.wait -= dt; this.v = 0; this.a += -this.a * Math.min(1, dt * 3); if (this.wait <= 0) { if (this.i + 2 >= this.st.length) this.jump(0); else this.i++; this.on('go') } return }
    const left = this.st[this.i + 1][1] - this.s, vt = Math.min(VMAX, Math.sqrt(Math.max(0, 2 * .8 * left))), a = THREE.MathUtils.clamp((vt - this.v) * 1.5, -1.05, .75); this.a += (a - this.a) * Math.min(1, dt * 2); this.v = Math.max(0, this.v + a * dt); if (left < 330 && !this.told) { this.told = 1; this.on('soon') } this.s += this.v * dt; this.x += this.v * dt;
    if (left < .35 || (left < 6 && this.v < .12)) { this.wait = 14; this.v = 0; this.told = 0; this.on('stop') }
  }
}
