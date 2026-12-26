import { Night, STOPS } from './night.js';
/** The director. Night knows how to do a scare; this decides which, when, and why now.
 *  One: every carriage is the same carriage with the same two people in the same seats, and one detail is wrong.
 *  Two: the dark comes in an order that is new every ride, closer and closer, after a silence, a lie or no warning at all.
 *  Three: it answers what you do. Stand still, stare at someone, run: each has a price. */
const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], sgn = v => v > 0 ? 1 : -1;
/** the dark half: [earliest act, family, seconds]. Two of one family never follow each other */
export const DARK = { none: [1, 'empty', 1.5], eyes: [1, 'eyes', 1.9], shadow: [1, 'figure', 2.2], whisper: [1, 'ear', 3], neck: [2, 'ear', 3.4], back: [2, 'figure', 3.62], many: [3, 'eyes', 2.4], near: [3, 'figure', 3.62], long: [3, 'empty', 4.8], giant: [2, 'giant', 3.5] };
/** the light half */
export const LIGHT = { facing: [1, 'people'], wrong: [1, 'sign'], nothing: [1, 'relief'], echo: [1, 'absence'], sitters: [1, 'shadow'], crack: [1, 'glass'], seat: [2, 'people'], behind: [2, 'people'], smear: [2, 'blood'], gone: [2, 'absence'], follow: [2, 'people'], closer: [3, 'people'], blood: [3, 'blood'] };
/** what comes just before it: a rise, a hole in the sound, lamps dying towards you, a short dark in which nothing happens, a polite warning, or no sign at all */
const LEAD = ['rise', 'hold', 'fall', 'double', 'mum', 'voice'], FALSE = ['knock', 'groan', 'palm', 'flick', 'lie', 'tread'];
/** limits, in seconds. From the end of one dark to the next, and the longest time in which nothing at all happens */
export const LIMIT = { min: 6, max: 30, idle: 22 };
const EVLV = { fog: 1, flick: 1, sitters: 1.3, crack: 1.4, smear: 2, feed: 2, blood: 2.4, out: 2.5, rooms: 2.8, quiet: 3.4 };
/** spoken, and on the LED for whoever has no Indonesian voice. [earliest act, words] */
export const VOICE = [[1, 'Mohon periksa kembali kursi di sebelah Anda.'], [1, 'Apabila melihat penumpang yang sama, mohon tetap berjalan.'], [1, 'Anda berada di kereta nomor lima.'], [2, 'Penumpang diharap tidak menoleh ke belakang.'], [2, 'Mohon tidak mengajak bicara penumpang yang baru naik.'], [2, 'Jumlah penumpang sudah sesuai. Terima kasih.'], [3, 'Kereta di belakang Anda sudah tidak digunakan.'], [3, 'Seluruh penumpang sudah turun.']];
const DIM = 'Lampu akan padam sebentar. Mohon tetap di tempat.';
/** ONE WRONG DETAIL. lv: how deep in the train it may begin; can: whether it is possible here; on / off / tick */
export const WRONG = {
  /** the screen counts one person more than there are */
  oneMore: { lv: 1, on: n => { n.lie = 1; n.lieAt = 1e9 }, off: n => { n.lie = 0 } },
  /** the screen counts everyone except you */
  notCounted: { lv: 1, on: n => { n.lie = -1; n.lieAt = 1e9 }, off: n => { n.lie = 0 } },
  /** the next station is the one you have already passed */
  lastStop: { lv: 1, can: n => n.hop < 4 },
  /** every strap swings together, like one thing */
  unison: { lv: 1, on: n => { n.syn_ = 1 }, off: n => { n.syn_ = 0 } },
  /** the two passengers sit on the other side of the aisle */
  mirrored: { lv: 1, can: n => n.fam_.some(p => p.on), on: n => n.shift_('mirrored') },
  /** the two passengers have exchanged seats */
  exchanged: { lv: 1, can: n => n.fam_.length > 1 && n.fam_.every(p => p.on), on: n => n.shift_('exchanged') },
  /** the seconds stand still */
  clockStops: { lv: 1, on: n => { n.ck_ = [n.clock, n.sec, 0] }, off: n => { n.ck_ = null } },
  /** a shadow is sitting where nobody sits */
  shade: { lv: 1, on: n => { const z = n.free_(); if (z) n.dr.stain(0, z[1], z[0]) }, off: n => { n.dr.st = [] } },
  /** the train runs, and makes no sound */
  mute: { lv: 2, on: n => n.snd.hush(true), off: n => n.snd.hush(false) },
  /** in the black window someone is sitting who is not in the carriage */
  reflected: { lv: 2, can: n => !!n.ghostly_(), on: n => n.reflect_(n.ghostly_()), off: n => { for (const p of n.folk.list) if (p.only) { p.echo = p.only = false } } },
  /** they do not breathe or blink. They stopped in the middle of something */
  frozen: { lv: 2, can: n => n.here.length > 0, on: n => n.here.forEach(p => n.pace_(p, 0)), off: n => n.folk.list.forEach(p => n.pace_(p)), tick: n => { for (const p of n.here) if (p.held) { p.lookT = p.next = 9; p.look = 0 } } },
  /** they breathe in at the same moment, all of them */
  chorus: { lv: 2, can: n => n.here.length > 1, on: n => n.here.forEach(p => { n.pace_(p, .9); p.ph = 0 }), off: n => n.folk.list.forEach(p => n.pace_(p)) },
  /** every strap dead still, except one */
  oneStrap: { lv: 2, on: n => { n.lone_ = 1; n.rake.key = '' }, off: n => { n.lone_ = 0; n.rake.key = '' } },
  /** the way you came is a closed door now */
  noWayBack: { lv: 2, can: n => n.steps_ > 0, on: n => { n.shutAt_ = n.t + rnd(2, 4) }, off: n => { n.shutAt_ = 0 } },
  /** the screen shows this carriage, live: the others are in it. You are not */
  notInPicture: { lv: 2, can: n => n.here.length > 0 && !n.small_, on: n => { n.feedOn = n.withThem_ = true; n.fed = 0 }, off: n => { n.withThem_ = false; n.feedOn = n.ev(n.rake.k) === 'feed'; if (!n.feedOn) n.car.T.screen.map = n.ctx.screen } },
  /** the carriage ahead is dark until you are almost in it */
  deadAhead: { lv: 2, on: n => { n.dead_ = 1 }, off: n => { n.dead_ = 0 } },
  /** the straps all hang to one side, and stay there */
  askew: { lv: 3, on: n => { n.syn_ = 2 }, off: n => { n.syn_ = 0 } },
  /** the clock runs backwards */
  clockBack: { lv: 3, on: n => { n.ck_ = [n.clock, n.sec, 1] }, off: n => { n.ck_ = null } },
  /** whenever you look away, someone is one seat nearer */
  oneSeat: { lv: 3, can: n => n.here.length > 0, on: n => { n.away_ = 0 }, tick: (n, dt) => { const p = n.nearest_(); if (!p) return; if (n.sees_(p)) { n.away_ = 0; return } n.away_ += dt; if (n.away_ > 1.4 && n.dist_(p) > 1.7) { n.away_ = 0; n.slip_(p, Math.max(1.1, n.dist_(p) - .7), 1) } } },
  /** they are both waiting in the first seats beside the door you come through */
  waiting: { lv: 3, can: n => n.steps_ > 0 && n.fam_.some(p => p.on), on: n => { n.shift_('waiting'); n.folk.stare = true } }
};
export class Director extends Night {
  constructor(o) {
    super(o); const R = this.rake; this.small_ = R.D < 3; this.reset_();
    { const u = R.update.bind(R); R.update = (...a) => { u(...a); this.drawn_() } } { const c = R.cross.bind(R); R.cross = (me, t) => { const s = this.shut_; if (s && me.z * s > 9.2) { me.z = s * 9.2; me.vz = 0 } return c(me, t) } } { const f = R.fill.bind(R); R.fill = () => { f(); const S = R.straps; if (this.lone_ && this.pre && S?.hold) { const a = S.hold.array, j = this.odd_ ?? 0; for (let i = 0; i < S.n; i++) a[i] = i === j ? 0 : 1; S.hold.needsUpdate = true } } }
  }
  reset_() {
    for (const p of this.folk.list) { this.pace_(p); p.only = false } this.wr_?.off?.(this); this.wr_ = null; this.wid_ = this.plot_ = ''; this.fam_ = []; this.steps_ = 0; this.num = 5; this.of_ = 10; this.syn_ = this.lone_ = this.dead_ = this.shut_ = this.shutAt_ = this.fall_ = this.away_ = 0; this.ck_ = this.msg_ = this.word_ = this.watch_ = this.dip_ = this.arrive_ = null; this.lost_ = []; this.dir_ = 0; this.lastFam_ = this.hard_ = 0; this.withThem_ = false; this.todo_ = []; this.used_ = new Set(); this.said_ = new Set(); this.vo_ = rnd(24, 32); this.still_ = this.run_ = this.gaze_ = this.look_ = 0; this.gp_ = null; this.cool_ = 12; this.creep_ = 0; this.trod_ = 0; this.crackAt = 0; this.log_ ||= []; this.lastEv_ = 0
  }
  swap(on) { this.reset_(); super.swap(on) }
  open() { super.open(); const R = this.rake; this.log_ = []; this.fam_ = this.folk.list.filter(p => !p.extra && R.at[p.id] === R.k); this.bag = Object.keys(EVLV).sort((a, b) => EVLV[a] - EVLV[b]).map(e => [EVLV[e] + Math.random() * 1.1, e]).sort((a, b) => a[0] - b[0]).map(a => a[1]); this.plot_ = this.choose_() }
  get act_() { return this.t < 72 ? 1 : this.t < 140 ? 2 : 3 }
  note_(w) { this.lastEv_ = this.t; this.log_.push([this.t, w]); if (this.log_.length > 400) this.log_.shift() }
  later_(s, f) { this.todo_.push([this.t + s, f]) }
  // ---------- the order of the night
  /** a sequence in which neighbours never belong together, that starts mild, and starts differently from last night */
  order_(P, N) { const k = Object.keys(P).filter(k => k !== 'giant'), out = [], cnt = {}; for (let i = 0; i < N; i++) { const lv = 1 + 2.4 * i / N, last = P[out[i - 1]]?.[1], c = k.filter(a => P[a][0] <= lv + .3 && P[a][1] !== last && !out.slice(-3).includes(a)); c.sort((a, b) => (cnt[a] || 0) - (cnt[b] || 0) + (P[b][0] - P[a][0]) * .25 + (Math.random() - .5) * 1.4); const w = c[0] || pick(k.filter(a => P[a][1] !== last)); cnt[w] = (cnt[w] || 0) + 1; out.push(w) } return out }
  deal() {
    super.deal(); const end = this.beats.filter(b => ['all', 'flood', 'end'].includes(b.l)), F = end.find(b => b.l === 'flood').t, stop = F - 46, B = []; let D, L, old = ''; try { old = localStorage.getItem('krl-last') || '' } catch { } for (let i = 0; i < 9; i++) { D = this.order_(DARK, 24); L = this.order_(LIGHT, 24); if (D.slice(0, 3).join() + L.slice(0, 3).join() !== old) break } try { localStorage.setItem('krl-last', D.slice(0, 3).join() + L.slice(0, 3).join()) } catch { }
    // it begins almost at once, small: the light only blinks
    const o = pick([['eyes', 'facing'], ['none', 'closer'], ['none', 'behind']]); if (LIGHT[L[0]][1] === 'people') L.shift(); if (DARK[D[0]][1] === DARK[o[0]][1]) D.unshift(pick(['shadow', 'whisper'])); B.push({ t: rnd(6, 8.5), d: o[0], len: .7, l: o[1] }); const big = 5 + Math.floor(Math.random() * 3); D.splice(big, 0, 'giant'); while (['relief', LIGHT[L[big - 1]][1]].includes(LIGHT[L[big]][1])) L.splice(big, 1);
    let t = 9, n = 0, lead = '', fk = '', voices = 0; for (; n < 22; n++) {
      const x = Math.min(1, t / stop), rest = n % 4 === 3, gap = (19 - 8.5 * x) * rnd(.88, 1.14) + (rest ? 6 : 0), at = t + gap; if (at > stop) break; const d = D[n], len = d === 'none' ? rnd(1, 1.7) : DARK[d][2]; let q = pick(LEAD.filter(a => a !== lead && (a !== 'voice' || voices < 2 && n > 1 && gap > 13) && (a !== 'double' || gap > 11))); lead = q; if (q === 'voice') voices++;
      if (gap > 13.5) { fk = pick(FALSE.filter(a => a !== fk)); B.push({ t: t + gap * rnd(.34, .46), f: fk }) } if (q === 'hold') B.push({ t: at - 4, f: 'hold' }); if (q === 'fall') B.push({ t: at - 2.9, f: 'fall' }); if (q === 'voice') B.push({ t: at - 7.5, f: 'warn' }); if (q === 'double') B.push({ t: at - rnd(2.6, 3.8), d: 'none', len: .45, l: 'nothing', mum: 1, up: 1, pre: 1 }); if (q === 'rise') B.push({ t: at - 2.6, f: 'rise' });
      B.push({ t: at, d, len, l: L[n], mum: q !== 'rise' && q !== 'voice', up: 1, lead: q }); t = at + len
    }
    // while the water comes in: they stay in their seats
    end.push({ t: F + rnd(12, 15), d: 'none', len: 1.1, l: 'nothing', fin: 1, up: 1 }, { t: F + rnd(25, 29), d: 'eyes', len: 1.7, l: 'closer', fin: 1, up: 1 }); for (const b of end) b.fin = 1; this.stop_ = stop; this.beats = [...B, ...end].sort((a, b) => a.t - b.t)
  }
  /** something you did brings the dark now. Everything after it moves up, so it never piles on */
  inject_(d, l, len = DARK[d][2]) { const t = this.t, B = this.beats; B.splice(this.bi, 0, { t: t - .001, d, len, l, mum: 1, up: 1, own: 1 }); this.space_(t + len + 9, this.bi + 1) }
  space_(t, from) { const B = this.beats, nx = B.slice(from).find(b => b.d && !b.fin); if (!nx || nx.t >= t) return; const by = t - nx.t; for (let i = from; i < B.length; i++) if (!B[i].fin) B[i].t += by; this.beats = [...B.slice(0, from), ...B.slice(from).filter((b, i, A) => b.fin || b.t < this.stop_ && (!['hold', 'fall', 'rise', 'warn'].includes(b.f) || A.some(d => d.d && !d.fin && d.t < this.stop_ && d.t > b.t && d.t - b.t < 8)))].sort((a, b) => a.t - b.t) }
  /** seconds until the next dark */
  get soon_() { for (let i = this.bi; i < this.beats.length; i++) if (this.beats[i].d) return this.beats[i].t - this.t; return 99 }
  // ---------- the light half, and what the dark needs besides
  does(w) {
    const b = this.beats[this.bi - 1] || {}, d = this.dr, s = this.snd, on = this.here; if (w === 'end') { this.reset_(); s.hush(false); super.does(w); if (this.t >= 0) this.t = -2.1; return }
    if (this.wid_ !== 'mute') s.hush(false); s.hum(this.ev(this.rake.k) === 'rooms' ? 4 : 1); this.fall_ = 0; this.creep_ = 0; this.cool_ = Math.max(this.cool_, this.t + 8); if (b.d === 'none' || b.d === 'long') d.cast = []; if (b.d === 'back') { d.dark(b.len, 0, { ...this.me, yaw: this.me.yaw + Math.PI }, false, true); d.me = this.me } if (b.d === 'long') this.later_(b.len - .9, () => s.step(1));
    if (w === 'flood' || w === 'all') { this.undo_(); this.watch_ = null; this.shut_ = this.shutAt_ = 0; this.arrive_ = null; super.does(w); this.note_((b.d || '') + '>' + w); return } if (b.fin) { this.note_(b.d + '>' + w); if (w !== 'nothing') super.does(w); return }
    // whoever stays where he is gets a new wrong detail in the dark
    if (b.d && !b.pre && w !== 'wrong') { this.undo_(); if (Math.random() < .7) this.apply_(this.choose_()) }
    if (w === 'behind' && (this.lastFam_ === 'people' || !this.behind_())) w = ''; if (w !== 'nothing' && w !== 'behind' && !(w && this.fits_(w))) w = pick(Object.keys(LIGHT).filter(a => a !== 'behind' && this.fits_(a))); if (w !== 'nothing') this.lastFam_ = LIGHT[w][1]; this.eased_ = w === 'nothing' && !b.pre; this.saw = w; this.note_((b.d || '') + '>' + w);
    if (w === 'nothing') this.folk.stare = false; else if (w === 'echo') { this.reflect_(this.ghostly_()); s.groan() } else if (w !== 'behind') { if (LIGHT[w][1] === 'people') this.watch_ = null; super.does(w) }
  }
  /** is it possible here, now, and different from the last one? */
  fits_(w) { if (w === 'nothing' ? this.eased_ : LIGHT[w][1] === this.lastFam_) return false; const on = this.here.length, away = this.folk.list.filter(p => !p.on), rooms = this.ev(this.rake.k) === 'rooms'; return w === 'facing' || w === 'closer' || w === 'gone' ? on > 0 : w === 'seat' ? away.some(p => p.extra) : w === 'follow' ? away.length > 0 : w === 'echo' ? !!this.ghostly_() : w === 'sitters' || w === 'blood' ? !rooms : true }
  fake(w) { const s = this.snd; if (w !== 'hold' && w !== 'fall') this.note_(w); if (w === 'hold') { s.hush(true); s.hum(0) } else if (w === 'fall') this.fall_ = this.t; else if (w === 'warn') this.speak_(DIM); else if (w === 'tread') { s.step(0); this.later_(.9, () => s.step(1)) } else super.fake(w) }
  speak_(l) { if (this.stn && !this.stn.go) return false; this.snd.say(l); this.word_ = [l.toUpperCase() + '     ', this.t + 12]; return true }
  /** a very short dark. In it, one thing changes */
  blink_(len, f) { if (this.dk > 0 || this.soon_ < 2.5) return false; len = this.calm ? .3 : len; this.dk = len; this.dr.dark(len, 0, this.me); this.dr.cast = []; f(); this.note_('blink'); return true }
  // ---------- who is where, and whether you could notice
  see_(x, z, w = .35) { const m = this.me, dx = x - m.x, dz = z - m.z, r = Math.hypot(dx, dz); return r < 1.1 || (-Math.sin(m.yaw) * dx - Math.cos(m.yaw) * dz) / r > w }
  /** him, or his picture in either window */
  sees_(p, w = .35) { const { x, z } = p.root.position; return p.on && this.see_(x, z, w) || (p.on || p.echo === this.rake.k) && Math.abs(Math.sin(this.me.yaw)) > .12 && (this.see_(2.8 - x, z, .6) || this.see_(-2.8 - x, z, .6)) }
  dist_(p) { return Math.hypot(p.root.position.x - this.me.x, p.root.position.z - this.me.z) }
  nearest_() { return this.here.slice().sort((a, b) => this.dist_(a) - this.dist_(b))[0] }
  /** a free place for a shadow, ahead of you if possible: [side, z] */
  free_() { const c = []; for (const z of [-5.6, -4.4, -.9, .9, 4.4, 5.6]) for (const s of [-1, 1]) if (!this.here.some(p => sgn(p.root.position.x) === s && Math.abs(p.root.position.z - z) < .8)) c.push([Math.abs(Math.hypot(s * 1.1 - this.me.x, z - this.me.z) - 2.6) + (this.see_(s * 1.1, z, .5) ? 0 : 4), s, z]); return c.sort((a, b) => a[0] - b[0])[0]?.slice(1) }
  /** someone who is not on the train at all */
  /** never: whoever is in the glass is also in the seat */
  ghostly_() { return null }
  /** only his picture in the glass, near you. The seat must have a window without a blind across the aisle */
  reflect_(p) {
    const R = this.rake, k = R.k; R.gone.add(p.id); this.place([p], 2); const x = Math.abs(p.m.pos[0]), c = []; for (const z of [-5.4, -4.4, -1, 0, 1, 4.4, 5.4]) for (const s of [-1, 1]) { if (s > 0 && z > 3.6 || this.here.some(o => o !== p && sgn(o.root.position.x) === s && Math.abs(o.root.position.z - z) < .75)) continue; const g = -1.67 * s; c.push([Math.abs(Math.hypot(g - this.me.x, z - this.me.z) - 2.4) + (this.see_(g, z, .55) ? 0 : 4), s, z]) }
    const q = c.sort((a, b) => a[0] - b[0])[0]; if (q) { p.m.pos = [q[1] * x, -q[2]]; p.m.rot = q[1] > 0 ? -90 : 90; p.moved = true } this.reseat(); p.echo = k; p.only = true
  }
  /** move somebody to a seat you are not looking at; behind = truly behind you. If it cannot be done unseen it is not done */
  slip_(p, near, nearer) { const R = this.rake, m = this.me, k = R.k, o = [p.m.pos, p.m.rot, p.moved, R.at[p.id], R.gone.has(p.id), p.echo]; if (p.on && this.sees_(p)) return false; const was = nearer ? this.dist_(p) : 99; R.gone.delete(p.id); p.echo = p.only = false; R.at[p.id] = k; this.me = { ...m, yaw: m.yaw + Math.PI }; this.place([p], near); this.me = m; const { x, z } = p.root.position; if (p.on && !this.sees_(p) && (!nearer || this.dist_(p) < was - .2)) return true;[p.m.pos, p.m.rot, p.moved] = o; if (o[3] === undefined) delete R.at[p.id]; else R.at[p.id] = o[3]; if (o[4]) R.gone.add(p.id); p.echo = o[5]; this.reseat(); return false }
  /** he sits down right behind you, and nothing tells you. The blow falls when you turn round */
  behind_() { const c = this.folk.list.filter(p => !p.on && (p.extra || this.fam_.includes(p))), h = this.here.filter(p => !this.sees_(p)); const p = pick(c.length ? c : h); if (!p || !this.slip_(p, 1.25)) return false; this.folk.stare = true; this.watch_ = { p, t: this.t, g: 1.1 }; return true }
  /** slower, faster, or stopped, without a jump in the movement; no value: as he was */
  pace_(p, v) { const T = this.T_ || 0; if (v === undefined) { if (p.sp0 === undefined) return; p.ph = T * p.spd + p.ph - T * p.sp0; p.spd = p.sp0; p.sp0 = undefined; p.held = false; return } p.sp0 ??= p.spd; p.ph = T * p.spd + p.ph - T * v; p.spd = v; p.held = !v }
  // ---------- the same carriage, again
  choose_() { const lv = 1 + this.steps_ * .55 + (this.act_ - 1) * .6, c = Object.keys(WRONG).filter(k => WRONG[k].lv <= lv && !this.used_.has(k) && k !== this.wid_); if (!c.length) { this.used_.clear(); return 'oneMore' } return c.map(k => [Math.random() * 1.6 - WRONG[k].lv * .5, k]).sort((a, b) => a[0] - b[0])[0][1] }
  apply_(id) { let w = WRONG[id]; if (!w || w.can && !w.can(this)) { id = this.choose_(); w = WRONG[id]; if (w.can && !w.can(this)) return } this.wr_ = w; this.wid_ = id; this.used_.add(id); w.on?.(this); this.log_.push([this.t, '~' + id]) }
  undo_() { this.wr_?.off?.(this); this.wr_ = null; this.wid_ = '' }
  /** a carriage somewhere else, chosen again: when you go back it is not the one you left */
  forget_(c) { const R = this.rake, old = this.evs[c]; for (const p of this.folk.list) { if (p.echo === c) p.echo = p.only = false; if (p.extra && R.at[p.id] === c) delete R.at[p.id] } delete this.kept[c]; if (this.damp) delete this.damp[c]; for (let i = 0; i < 6; i++) { delete this.evs[c]; if (this.ev(c) !== old) break } this.reseat() }
  cross(e) {
    if (!this.on || !this.pre) return super.cross(e); const d = this.dr; if (d.goal) { this.steps_++; return super.cross(e) } this.undo_(); this.steps_++; const n = this.steps_; this.shut_ = this.shutAt_ = 0; this.crackAt = 0; this.watch_ = null; this.dip_ = null; this.leaveAt = 0; super.cross(e); this.dir_ = e; this.lost_.push([this.rake.k - e, this.t + .8]); if (this.enter && Math.random() > .35) this.enter.t = 1e9; this.arrive_ = 1; this.note_('kereta ' + this.ev(this.rake.k));
    // the numbers: one on, the same again, back where you were, and then the train gets shorter
    if (n === 1) this.num += e; else if (n > 2) { this.num = 5; this.of_ = Math.max(1, 13 - n) }
  }
  /** the seat he takes in the next carriage: always his own, unless that is what is wrong */
  chair_(p, i, e, plot = this.plot_) { const o = plot === 'exchanged' && this.fam_.length > 1 ? this.fam_[(i + 1) % this.fam_.length] : p, { pos: [x, y], rot } = o.m0; if (plot === 'mirrored') return [-x, y, -rot]; if (plot === 'waiting') { const s = i % 2 ? 1 : -1; return [s * Math.abs(x), 6.2 * e, s > 0 ? -90 : 90] } return [x, y, rot] }
  /** the same change for somebody who never walks on: only while it is dark */
  shift_(plot) { if (this.dk <= 0) return; const L = this.fam_.filter(p => p.on), Q = L.map(p => this.chair_(p, this.fam_.indexOf(p), -this.dir_ || 1, plot)), rest = this.here.filter(p => !L.includes(p)), m = this.me; if (Q.some(([x, y]) => Math.hypot(x - m.x, -y - m.z) < .95 || rest.some(o => o.m.pos[0] * x > 0 && Math.abs(o.m.pos[1] - y) < .75))) return; L.forEach((p, i) => { p.m.pos = [Q[i][0], Q[i][1]]; p.m.rot = Q[i][2]; p.moved = true }); this.reseat() }
  bring(L, near) { for (const p of L) { p.only = false; this.pace_(p) } super.bring(L, near) }
  /** you have passed them and look ahead. The lamps of the next carriage fail for half a second, and there they sit, in their own seats. Behind you the seats are empty */
  ahead_() {
    const R = this.rake, k = R.k, m = this.me, fz = -Math.cos(m.yaw), e = sgn(fz), c = k + e; if (this.dip_) { const q = this.dip_; if (this.t < q.t || q.done) { if (this.t > q.t + .06) this.dip_ = null; return } q.done = 1; if (q.k !== k || q.c !== c || Math.abs(fz) < .5) return; let ch = 0; this.fam_.forEach((p, i) => { if (!this.can_(p, c, k, e)) return; const [x, y, r] = this.chair_(p, i, e); if (this.folk.list.some(o => o !== p && R.at[o.id] === c && !R.gone.has(o.id) && o.m.pos[0] * x > 0 && Math.abs(o.m.pos[1] - y) < .75)) return; this.pace_(p); R.gone.delete(p.id); p.echo = false; p.m.pos = [x, y]; p.m.rot = r; p.moved = x !== p.m0.pos[0] || y !== p.m0.pos[1]; R.at[p.id] = c; ch = 1 }); if (ch) { this.reseat(); this.note_('mereka di depan') } return }
    if (Math.abs(fz) < .7 || m.z * e < 1.8 || this.shut_ === e || this.soon_ < 1 || this.watch_) return; const w = this.ev(c); if (w === 'rooms' || w === 'out') return; if (this.fam_.some(p => this.can_(p, c, k, e))) this.dip_ = { c, k, t: this.t + .45 }
  }
  can_(p, c, k, e) { const R = this.rake, a = R.at[p.id]; return R.gone.has(p.id) ? !this.sees_(p) : a === c ? false : p.on ? !this.sees_(p) && this.dist_(p) > 1.6 : (a - k) * e <= 0 || Math.abs(a - k) > 3 }
  /** what the renderer needs after the train has been laid out */
  drawn_() { const R = this.rake; if (!this.on) return; const s = this.shut_; if (s && R.leaf) { const g = R.leaf[s > 0 ? 1 : 0]; g.visible = true; g.matrix.copy(R.M[0]); g.matrixWorldNeedsUpdate = true } if (this.pre) for (let i = 1; i < R.n; i++) if (this.lit[i] < .15) for (const p of this.folk.list) if (p.ghost?.[i - 1]) p.ghost[i - 1].visible = false }
  tubes(i, z, T) {
    const b = this.beats[this.bi]; let l; if (this.pre && b?.mum && b.d) { const d = b.d; b.d = 0; l = super.tubes(i, z, T); b.d = d } else l = super.tubes(i, z, T); if (!this.pre || !i || this.dk > 0 || this.wait) return l; const R = this.rake, m = (i < R.n ? R.car[i] : R.k) - R.k, q = this.dip_; if (!m) return l;
    if (q && m === q.c - q.k && this.t < q.t + .05) return .003; if (this.fall_ && this.t - this.fall_ > .2 + (3 - Math.min(3, Math.abs(m))) * .85) return .003; if (this.dead_) { const r = 9.75 - this.me.z * sgn(m); if (r > 3.2 || Math.abs(m) > 1) return .012; if (r > 2.4 && !this.calm) return Math.sin(T * 47) > .2 ? l : .02 } return l
  }
  update(dt, T) {
    this.T_ = T; const R0 = this.ride, v0 = R0.v; super.update(dt, T); if (this.on && this.pre) { const a = Math.max(-1.05, Math.min(.75, (R0.v - v0) / Math.max(dt, .001))); this.ac_ = (this.ac_ || 0) + (a - (this.ac_ || 0)) * Math.min(1, dt * 2); R0.a = this.ac_ }   // everything hanging or sitting leans when the train brakes
    if (!this.on || !this.pre || this.wait || this.busy) return; const t = this.t, s = this.snd, m = this.me; for (let i = this.todo_.length; i--;) if (t > this.todo_[i][0]) this.todo_.splice(i, 1)[0][1]();
    { const v = this.ctx.sync; this.sy_ = (this.sy_ || 0) + (this.syn_ - (this.sy_ || 0)) * Math.min(1, dt * (this.dk > 0 ? 9 : .9)); v.value = this.sy_ } if (this.msg_ && t > this.msg_[1]) this.msg_ = null; if (this.word_ && t > this.word_[1]) this.word_ = null; { const k = this.rake.k, i = this.lost_.findIndex(q => t > q[1] && q[0] !== k && (this.dk > 0 || (q[0] - k) * -Math.cos(m.yaw) < -.35)); if (i >= 0) this.forget_(this.lost_.splice(i, 1)[0][0]) } if (this.dk > 0 || this.dr.goal) return;
    if (this.arrive_) { this.arrive_ = null; this.odd_ = Math.floor(Math.random() * 40) + 40; if (this.stn?.i !== 4) this.apply_(this.plot_); this.plot_ = this.choose_() } this.wr_?.tick?.(this, dt);
    this.ahead_(); this.station_(); if (t < this.stop_) this.answer_(dt);
    // the door behind you, once you are far enough from it and looking the other way
    if (this.shutAt_ && t > this.shutAt_) { const e = -this.dir_, fz = -Math.cos(m.yaw); if (fz * e < -.4 && m.z * e < 5) { this.shutAt_ = 0; this.shut_ = e; s.knock(1, 0); this.note_('pintu'); this.later_(1.2, () => { this.msg_ = [['Kereta di belakang Anda', 'Tidak ada'], this.t + 9] }) } }
    { const w = this.watch_; if (w) { const x = w.p.root.position; if (!w.p.on) this.watch_ = null; else if (this.see_(x.x, x.z, .86) && this.dist_(w.p) < 7) { this.watch_ = null; s.sting(w.g); this.note_('terlihat') } else if (!w.n && t > w.t + 5) { w.n = 1; s.neck() } else if (t > w.t + 18) this.watch_ = null } }
    if (t > this.vo_ && t < this.stop_ && this.soon_ > 7) { const c = VOICE.filter(v => v[0] <= this.act_ && !this.said_.has(v[1])); this.vo_ = t + rnd(34, 46); if (c.length) { const v = pick(c.slice(0, 3)); if (this.speak_(v[1])) { this.said_.add(v[1]); this.note_('suara') } else this.vo_ = t + 5 } }
    if (t - this.lastEv_ > 14 && this.soon_ > 3.5 && t < this.stop_) this.fake(pick(['knock', 'groan', 'tread', 'palm']))
  }
  /** the doors stay shut at every stop. Even so the screen knows of someone who got on */
  station_() {
    const q = this.stn; if (q?.i === 4 && !q.calm) { q.calm = 1; this.undo_(); this.folk.stare = false; this.watch_ = null; this.snd.hush(false); this.msg_ = null } if (q?.go && !q.told) { q.told = 1; const say = (a, b) => { this.msg_ = [[a, b], this.t + 9] }; if (!q.i) say('Penumpang naik', '1 orang'); else if (q.i < 3) { say('Penumpang naik', '1 orang'); q.g = this.t + 14; this.note_('naik') } else { const L = this.here.filter(p => !this.sees_(p)); say('Penumpang turun', `${Math.max(1, L.length)} orang`); if (L.length) this.lose(L); this.note_('turun') } }
    if (q?.g && this.t < q.g && this.soon_ > 1.5 && !this.watch_) { const p = this.folk.list.find(p => p.extra && !p.on && !p.echo); if (!p) q.g = 0; else if (this.slip_(p, 1.6)) { q.g = 0; this.watch_ = { p, t: this.t, g: .7 } } }
  }
  // ---------- what you do
  answer_(dt) {
    const m = this.me, t = this.t, s = this.snd, v = Math.hypot(m.vx, m.vz), ok = t > this.cool_ && this.soon_ > 3; this.still_ = v < .15 ? this.still_ + dt : 0; if (v > .9) this.run_ += dt * (v > 1.6 ? 3 : 1);
    // steps that go on after yours have stopped
    if (v < .2) { if (this.run_ > 6 && t > this.trod_) { this.trod_ = t + 26; this.later_(.30, () => s.step(0)); this.later_(1.05, () => s.step(1)); this.note_('langkah') } this.run_ = 0 } else if (v > 1.6 && this.run_ > 9 && ok) { this.run_ = 0; this.cool_ = t + 40; this.fall_ = t; this.later_(2.6, () => { if (this.dk <= 0 && this.soon_ > 1 && this.t < this.stop_) { this.chase_ = pick(['near', 'back', 'long'].filter(a => a !== this.chase_)); this.inject_(this.chase_, pick(['nothing', 'follow'])) } else this.fall_ = 0 }); this.note_('lari') }
    // standing still: the nearest one comes a seat closer each time the light blinks
    if (this.still_ > 12 && ok && !this.watch_) { const p = this.nearest_(); if (p && this.creep_ < 3 && this.dist_(p) > 1.35) { if (this.blink_(.12, () => { this.place([p], Math.max(1, this.dist_(p) - .75)); this.folk.stare = true })) { this.creep_++; this.cool_ = t + rnd(3.4, 5.5) } } else { this.cool_ = t + 30; this.still_ = 0; this.creep_ = 0; s.neck(); this.note_('napas') } }
    // looking at one person for too long
    let g = null; for (const p of this.here) if (this.see_(p.root.position.x, p.root.position.z, .985) && this.dist_(p) < 6) g = p; if (g && g === this.gp_) { this.gaze_ += dt; this.look_ = 0; if (this.gaze_ > 4 && !g.held) { g.look = 1; g.lookT = 1.5 } if (this.gaze_ > 8 && !this.hard_ && ok) { this.hard_ = 1; this.folk.stare = true; s.hush(true); this.note_('ditatap') } } else if (this.gp_ && this.gaze_ > 8 && this.hard_) { this.look_ += dt; if (this.look_ > .7 && !this.sees_(this.gp_)) { const p = this.gp_; this.gp_ = null; this.gaze_ = this.hard_ = 0; this.cool_ = t + 26; if (this.wid_ !== 'mute') s.hush(false); this.folk.stare = false; if (p.on) this.lose([p]); this.note_('hilang') } } else { if (this.hard_) { this.hard_ = 0; if (this.wid_ !== 'mute') s.hush(false) } this.gp_ = g; this.gaze_ = this.look_ = 0 }
  }
  // ---------- pictures and words
  cctv(fr) { if (!this.on || !this.pre || !this.withThem_ || !this.feedOn) return super.cctv(fr); if (fr % 7 && this.fed) return; const F = this.folk, k = this.rake.k, v = F.list.map(p => [p.root.visible, p.mir.visible]); for (const p of F.list) { p.root.visible = !!p.on || p.echo === k; p.mir.visible = false } this.folk = { list: [] }; try { super.cctv(fr) } finally { this.folk = F; F.list.forEach((p, i) => { p.root.visible = v[i][0]; p.mir.visible = v[i][1] }) } }
  get clock() { const c = this.ck_; return !c || !this.pre || this.home ? super.clock : c[2] ? new Date(c[0].getTime() - (this.sec - c[1]) * 1000) : c[0] }
  get label() { return `Kereta ${this.num} dari ${this.of_}` }
  get text() {
    if (this.home) return super.text; if (!this.pre) return [['Stasiun berikutnya', 'Palmerah'], ['Penumpang di kereta ini', '0 orang'], ['Anda berada di', 'Kereta 5'], ['Kereta berikutnya', 'Kereta 5'], ['Penumpang di kereta ini', '1 orang'], ['Mohon tetap', 'di tempat Anda'], ['Tiba di', 'Kereta 5']][this.n]; if (this.stn?.in && !this.stn.go) return super.text; if (this.msg_) return this.msg_[0]; if (this.wid_ === 'lastStop') return ['Stasiun berikutnya', STOPS[this.hop][0]]; if (!this.lie && Math.floor(this.t / 7) % 6 === 4) return ['Anda berada di', `Kereta ${this.num}`]; return super.text
  }
  get led() { if (this.home) return super.led; if (!this.pre) return ['TIDAK MENERIMA PENUMPANG   ', 'STASIUN BERIKUTNYA PALMERAH   ', 'KERETA 5   KERETA 5   KERETA 5   ', 'MOHON TETAP BERJALAN   ', 'PENUMPANG 1   PENUMPANG 1   ', 'JANGAN TERTIDUR   ', '23.57   23.57   23.57   23.57   '][this.n]; if (this.word_) return this.word_[0]; if (this.wid_ === 'lastStop') return `KA 1804 TUJUAN RANGKASBITUNG   BERIKUTNYA ${STOPS[this.hop][0].toUpperCase()}   `; return super.led }
}
