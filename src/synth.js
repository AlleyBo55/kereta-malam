/** every short sound of the train, computed: struck metal, breath, unvoiced speech, glass, water. Runs in a worker while you already ride */
export const R = 32000; const TAU = Math.PI * 2, rr = (a, b) => a + Math.random() * (b - a), W = () => Math.random() * 2 - 1, arr = s => new Float32Array(Math.ceil(s * R)), cl = (x, a, b) => Math.max(a, Math.min(b, x)), pk = a => a[Math.floor(Math.random() * a.length)];
/** a resonance that may be swept while it runs */
class Res { constructor(f, q) { this.a = this.b = 0; this.set(f, q) } set(f, q = this.q) { const g = Math.tan(Math.PI * Math.min(f, R * .45) / R); this.q = q; this.k = 1 / q; this.g = g; this.n = 1 / (1 + g * (g + this.k)); return this } bp(x) { const v = x - this.b, p = this.n * (this.a + this.g * v), l = this.b + this.g * p; this.a = 2 * p - this.a; this.b = 2 * l - this.b; this.l = l; return p * this.k } lp(x) { this.bp(x); return this.l } hp(x) { const p = this.bp(x); return x - p - this.l } }
/** something struck: a sum of damped partials [Hz, amount, seconds] */
const strike = (o, at, M, g = 1, j = .04) => { const s = Math.floor(at * R); for (const [f0, a, d] of M) { const f = f0 * (1 + W() * j), r = Math.exp(-1 / (d * R)), c = 2 * r * Math.cos(TAU * f / R), n = Math.min(o.length, s + Math.ceil(d * 7 * R)); let y1 = 0, y2 = 0, x = Math.sin(TAU * f / R) * a * g; for (let i = s; i < n; i++) { const y = c * y1 - r * r * y2 + x; x = 0; y2 = y1; y1 = y; o[i] += y } } };
/** a burst of air: band, sharpness, attack, decay */
const puff = (o, at, f, q, a, d, g, f1 = f) => { const s = Math.floor(at * R), n = Math.min(o.length, s + Math.ceil((a + d * 6) * R)), r = new Res(f, q); for (let i = s; i < n; i++) { const t = (i - s) / R; if (f1 !== f && !(i & 31)) r.set(f + (f1 - f) * Math.min(1, t / (a + d * 3))); o[i] += r.bp(W()) * g * (t < a ? t / a : Math.exp((a - t) / d)) } };
/** peak to one, and never a hard edge */
const done = (o, i = .001, u = .02) => { let m = 1e-9; for (const v of o) m = Math.max(m, Math.abs(v)); const a = i * R, b = u * R, n = o.length; for (let k = 0; k < n; k++) o[k] *= Math.min(1, k / a, (n - 1 - k) / b) / m; return o };
/** the end runs into the beginning */
const loop = (o, s = .4) => { const k = Math.floor(s * R), n = o.length - k, r = o.slice(0, n); for (let i = 0; i < k; i++) { const x = i / k; r[i] = o[i] * Math.sqrt(x) + o[n + i] * Math.sqrt(1 - x) } let m = 1e-9; for (const v of r) m = Math.max(m, Math.abs(v)); return r.map(v => v / m) };
const bubble = (o, at, f, d, g) => { let p = 0; const s = Math.floor(at * R), n = Math.min(o.length, s + Math.ceil(d * 7 * R)); for (let i = Math.max(0, s); i < n; i++) { const t = (i - s) / R; p += TAU * f * (1 + 3.2 * t) / R; o[i] += Math.sin(p) * g * Math.exp(-t / d) * Math.min(1, t * 900) } };
// ---------- a mouth. V: vowels as three resonances, words that mean nothing in any language spoken on this train
const V = { a: [850, 1420, 2700], i: [380, 2350, 3150], u: [400, 880, 2550], e: [560, 1950, 2700], o: [570, 980, 2650], x: [600, 1480, 2600] }, WORDS = ['ngu-te-lah', 'si-ka-rox', 'pe-xu-dih', 'ma-ti-so', 'ha-nu-ker', 'li-sa-ngox', 'ka-se-du', 'to-ri-ha-mi', 'bu-ne-sit', 'ga-lu-pi'];
/** Indonesian rhythm: open syllables of even length, the last but one held, the end let go. voice 0 is only air */
const talk = (n, voice, f0 = 190, sec = 3) => {
  const S = []; let last; for (let w = 0; w < n; w++) { let p; do p = pk(WORDS); while (p === last); last = p; const y = p.split('-'); y.forEach((s, i) => { const m = s.match(/^(ng|[^aiueox]?)([aiueox])(.*)$/), c = m[1], v = V[m[2]], L = rr(.115, .15) * (i === y.length - 2 ? 1.4 : 1), g = (i === y.length - 1 ? .7 : 1) * (1 - w / n * .35); if (c === 's') S.push([.085, v, .04, 6000, .50 * g]); else if (c === 'h') S.push([.055, v, .35 * g, 0, 0]); else if ('tkpdbg'.includes(c) && c) S.push([.035, v, .02, 0, 0], [.014, v, .25, c === 't' || c === 'd' ? 4100 : c === 'k' || c === 'g' ? 1900 : 750, .75 * g]); else if (c === 'r') S.push([.022, v, .15 * g, 0, 0], [.02, v, .6 * g, 0, 0], [.022, v, .15 * g, 0, 0]); else if (c) S.push([.055, [320, 1150, 2300], .22 * g, 0, 0]); S.push([L, v, g, 0, 0, (i === y.length - 2 ? 1.16 : i === y.length - 1 ? .88 : 1) * rr(.95, 1.05)]); if (m[3]) S.push([.07, v, .22 * g, 0, 0]) }); S.push([w % 3 === 2 ? rr(.24, .34) : .03, V.x, 0, 0, 0]) }
  const o = arr(sec), r = [new Res(800, 7), new Res(1400, 9), new Res(2700, 10)], fr = new Res(5000, 1.6), tilt = new Res(voice ? 2600 : 5200, .6); let si = 0, end = .06, P = [.0, 0, 0, 0, 0], F = V.x.slice(), T = [.06, V.x, 0, 0, 0], ph = 0, vib = 0, up = 1, jt = 0;
  for (let i = 0; i < o.length; i++) { const t = i / R; if (t >= end) { if (si >= S.length) break; T = S[si++]; end += T[0]; if (T[3]) fr.set(T[3]) } if (!(i & 31)) { for (let k = 0; k < 3; k++) { F[k] += (T[1][k] - F[k]) * .075; r[k].set(F[k]) } P[2] += (T[2] - P[2]) * .10; P[4] += (T[4] - P[4]) * .22; up += ((T[5] || up) - up) * .018; jt += (W() - jt) * .08; vib = Math.sin(t * 31) * .010 + jt * .05 } let x = W() * (voice ? .10 : 1); if (voice) { ph += f0 * up * (1.08 - .22 * t / sec + vib) / R; ph -= Math.floor(ph); x += (ph < .62 ? Math.sin(Math.PI * ph / .62) ** 2 : 0) * 1.2 - .37 } o[i] = tilt.lp((r[0].bp(x) * 1 + r[1].bp(x) * .75 + r[2].bp(x) * .5) * P[2]) + fr.bp(W()) * P[4] * .8 } return done(o, .01, .05)
};
const GLASS = [[2130, .8, .005], [3420, 1, .004], [4870, .7, .003], [6900, .45, .002], [9300, .25, .0015]], THUMP = [[63, 1, .08], [97, .8, .07], [171, .45, .05], [305, .28, .03], [470, .14, .02]];
/** every short sound: how many variations, and how it is made */
export const MAKE = {
  // A cellular link opening, with two brief dropouts in the receiver.
  connection: [2, () => {
    const o = arr(.48), band = new Res(1680, .86)
    for (let i=0;i<o.length;i++) {
      const t=i/R
      const gap=(t>.108 && t<.119)||(t>.174 && t<.2)
      o[i]=band.bp(W())*(gap?.015:.19)*Math.exp(-t*5)
    }
    puff(o,.009,1850,1,.0008,.005,.81)
    puff(o,.122,1330,1.25,.001,.009,.35)
    puff(o,.203,2100,.8,.0008,.004,.26)
    return done(o,.002,.08)
  }],
  // Rain on a hollow station roof, diffuse roadway rumble and drops into the gutter.
  canopy: [1, () => {
    const o = arr(8.4), sheet = new Res(3200, .56), road = new Res(155, .83), gutter = new Res(730, 1.3)
    for (let i = 0; i < o.length; i++) {
      const t = i / R, x = W()
      o[i] = sheet.bp(x) * (.23 + .025 * Math.sin(t * 3.3)) + gutter.bp(x) * .3 +
        road.bp(W()) * (.58 + 1.65 * Math.exp(-((t - 3.85) ** 2) * .68))
    }
    for (let i = 0; i < 550; i++) {
      const at = rr(0, 8.4), g = .05 + .56 * Math.random() ** 5
      puff(o, at, rr(2200, 7200), .85, .0009, rr(.0025, .012), g)
      strike(o, at, [[rr(490, 1240), .44, .012], [rr(1640, 2450), .19, .008]], g)
    }
    return loop(o)
  }],
  // Rubber seals release, the two runners chatter in their tracks, then hit their stops.
  slide: [2, () => {
    const o = arr(1.45), tread = new Res(370, .94), drag = new Res(1160, 1.6)
    puff(o, .012, 4300, .75, .024, .18, .57, 1630)
    for (let i = 0; i < o.length; i++) {
      const t = i / R, v = cl(Math.min((t - .055) / .22, (1.15 - t) / .29), 0, 1)
      if (!(i % 32)) drag.set(570 + 720 * v)
      o[i] += v * (tread.bp(W()) * .61 + drag.bp(W()) * .21) * (.87 + .13 * Math.cos(144 * t))
    }
    for (const t of [.13, .48, .95, 1.13]) strike(o, t, [[182, .34, .024], [670, .19, .018], [1350, .13, .008]], rr(.24, .49))
    strike(o, 1.16, [[108, .5, .04], [245, .38, .024], [610, .13, .022]])
    return done(o)
  }],
  shutter: [1, () => {
    const o = arr(.19)
    for (const [at, level] of [[.002, 1], [.015, .24], [.066, .61], [.077, .18]]) {
      strike(o, at, [[440, .4, .009], [1380, .42, .004], [2830, .26, .002]], level)
      puff(o, at, 4150, .67, .0006, .006, .56 * level)
    }
    return done(o)
  }],
  vibration: [1, () => {
    const o = arr(.39), fabric = new Res(450, 1.8)
    let phase = 0
    for (let i = 0; i < o.length; i++) {
      const t = i / R, x = t % .19, e = Math.min(1, x / .026) * Math.exp(-Math.max(0, x - .086) / .018)
      phase += (118 + 59 * e) * TAU / R
      o[i] = e * (.66 * Math.sin(phase) + .19 * Math.sin(phase * 2) + fabric.bp(W()) * .55)
    }
    return done(o)
  }],
  bed: [1, () => { const m = s => { const o = arr(5.9); let a = 0, b = 0, c = 0; for (let i = 0; i < o.length; i++) { const w = W(); a = .99765 * a + w * .0990460; b = .963 * b + w * .2965164; c = .57 * c + w * 1.0526913; o[i] = a + b + c + w * .1848 } return loop(o) }; return [m(), m()] }],
  clack: [4, () => { const o = arr(.34); strike(o, .0015, [[57, .9, .05], [88, .8, .045], [152, .75, .035], [236, .6, .028], [365, .42, .02], [590, .26, .014], [980, .16, .009], [1620, .09, .006]], 1, .08); puff(o, .001, 1300, .7, .001, .007, .45); return done(o) }],
  rattle: [3, () => { const o = arr(.7); let t = .004, g = 1; while (t < .55) { strike(o, t, [[830, .4, .012], [1390, .9, .010], [2310, .7, .007], [3720, .5, .004], [5150, .25, .003]], g * rr(.4, 1), .03); t += 1 / rr(20, 38); g *= rr(.78, .96) } return done(o) }],
  creak: [3, () => { const o = arr(1.1), a = rr(26, 40), b = rr(48, 75); let t = .02; while (t < 1) { const x = t / 1; strike(o, t, [[410, .7, .010], [960, 1, .007], [1740, .6, .005], [2650, .3, .003]], Math.sin(Math.PI * x) ** .7 * rr(.6, 1), .015); t += 1 / ((a + (b - a) * Math.sin(Math.PI * x)) * rr(.9, 1.1)) } return done(o) }],
  squeal: [2, () => { const o = arr(3.8), P = [[1730, 1], [2610, .55], [3480, .35], [4320, .22]].map(([f, a]) => [f * rr(.95, 1.05), a, 0, new Res(5, .7), rr(0, 9)]), n = new Res(2400, 1.2), w = [0, 0, 0, 0]; let wob = 0; for (let i = 0; i < o.length; i++) { const t = i / R, e = Math.sin(Math.PI * t / 3.8) ** 1.5; if (!(i & 31)) { wob = Math.sin(t * 5.1) * .004 + Math.sin(t * 13.7) * .002; P.forEach((p, k) => w[k] = Math.abs(p[3].lp(W() * 34))) } let y = 0; for (let k = 0; k < 4; k++) { const p = P[k]; p[2] += TAU * p[0] * (1 + wob) / R; y += Math.sin(p[2]) * p[1] * Math.min(1.6, .15 + w[k]) } o[i] = (y + n.bp(W()) * .5) * e } return done(o) }],
  tick: [3, () => { const o = arr(.06); strike(o, .001, [[2900, 1, .004], [4700, .7, .003], [7400, .35, .002], [185, .35, .010]], 1, .06); return done(o, .0006, .01) }],
  relay: [2, () => { const o = arr(.26); for (const [t, g] of [[.002, 1], [.011, .6], [.027, .25]]) { strike(o, t, [[92, 1, .035], [238, .8, .022], [720, .5, .010], [1880, .45, .006], [3300, .3, .004]], g, .05); puff(o, t, 2600, .7, .0005, .003, .5 * g) } return done(o) }],
  air: [2, () => { const o = arr(1.7), h = new Res(900, .7); puff(o, .01, 4600, .55, .018, .30, 1, 2300); puff(o, .01, 1500, .7, .03, .22, .4); puff(o, .95, 5200, .9, .01, .05, .35); for (let i = 0; i < o.length; i++) o[i] = h.hp(o[i]); strike(o, .004, THUMP, .5); return done(o) }],
  step: [4, () => { const o = arr(.42); strike(o, .002, [[68, 1, .035], [124, .8, .03], [214, .45, .022], [390, .22, .014], [760, .12, .008]], 1, .1); puff(o, .002, 2300, .8, .0008, .005, .5); const b = rr(.075, .11); strike(o, b, [[92, .5, .025], [180, .3, .018]], .6, .1); puff(o, b, 820, .7, .006, .022, .35); puff(o, b + .02, 3300, .8, .03, .035, .10); return done(o) }],
  palm: [3, () => { const o = arr(.36); strike(o, .002, [[104, 1, .045], [176, .8, .036], [330, .45, .018], [620, .2, .009]], 1, .06); puff(o, .001, 1100, .5, .001, .008, .7); for (let i = 0; i < 4; i++) puff(o, .006 + i * rr(.003, .006), rr(1400, 2300), 1, .001, .004, .3); return done(o) }],
  thump: [3, () => { const o = arr(.7); strike(o, .003, THUMP, 1, .07); puff(o, .002, 260, .6, .004, .03, .5); return done(o, .002) }],
  crack: [2, () => { const o = arr(1.5); strike(o, .001, [[158, .7, .03], [310, .4, .02], [2600, .7, .010], [3900, .8, .008], [5700, .7, .006], [8300, .5, .004], [11200, .3, .003]], 1, .05); puff(o, .0008, 4200, .4, .0003, .006, 1.4); let t = .02, k = 0; while (t < 1.35) { strike(o, t, GLASS.map(([f, a, d]) => [f * rr(1, 1.6), a, d]), rr(.1, .5) * Math.exp(-t * 1.7), .1); t += rr(.004, .03) * (1 + k++ * .11) } return done(o, .0005) }],
  // one whole breath. in: the narrow throat, brighter as it fills. out: lower, warm, not quite steady, the lips coming apart
  breath: [3, () => { const o = arr(3.5), A = [new Res(720, 1.5), new Res(1650, 3), new Res(2850, 3.2)], B = [new Res(480, 1.4), new Res(1250, 3), new Res(2350, 3.4)], ti = rr(1.1, 1.35), ts = ti + rr(.16, .30), wob = rr(5, 7), lp = new Res(4200, .6); let sl = 0; for (let i = 0; i < o.length; i++) { const t = i / R, w = W(); if (!(i & 63)) { sl += (W() * .5 - sl) * .06; if (t < ti) { const x = t / ti; A[0].set(640 + 240 * x); A[1].set(1450 + 420 * x) } else { const x = Math.min(1, (t - ts) / 1.5); B[0].set(560 - 150 * x); B[1].set(1320 - 260 * x) } } let y = 0; if (t < ti) { const x = t / ti, e = Math.sin(Math.PI * Math.min(1, x ** 1.4)) ** .8 * (x > .9 ? (1 - x) * 10 : 1); y = (A[0].bp(w) * .8 + A[1].bp(w) * .75 + A[2].bp(w) * .45) * e * .8 } else if (t > ts) { const x = t - ts, e = Math.min(1, x / .14) * Math.exp(-x / .62) * (1 + .14 * Math.sin(x * TAU * wob)); y = (B[0].bp(w) * 1.15 + B[1].bp(w) * .6 + B[2].bp(w) * .32) * e } o[i] = lp.lp(y * (1 + sl)) } for (let i = 0; i < 4; i++) strike(o, ti + rr(-.05, .28), [[1350, .05, .0025], [2700, .05, .0015]], rr(.4, 1), .2); return done(o, .02, .15) }],
  whisper: [3, () => talk(5, 0, 0, 3.4)],
  murmur: [2, () => talk(9, 1, 205, 5.6)],
  // three taps, then the nail is drawn down the pane: it sticks and slips about a hundred times a second
  nail: [2, () => { const o = arr(2.7); for (const [t, g] of [[.01, .5], [.27, .55], [.58, .7]]) { strike(o, t, GLASS, g, .03); strike(o, t, [[240, .3, .012]], g) } let t = 1.05, w = 0, h = 1; while (t < 2.55) { const x = (t - 1.05) / 1.5; w += W() * .05 - w * .06; if (Math.random() < .05) h = Math.random() < .35 ? .04 : rr(.5, 1.1); strike(o, t, [[(1950 + 260 * x) * (1 + w), .8, .0022], [(2870 + 300 * x) * (1 + w * 1.4), 1, .0018], [4150 * (1 + w * .6), .7, .0014], [6300, .4, .001]], h * (.18 + .55 * x) * rr(.35, 1) * Math.min(1, (1 - x) * 9), .045); t += 1 / (rr(.8, 1.2) * (62 + 60 * x + 22 * Math.sin(x * 23)) * (1 + w * 3)) } return done(o) }],
  drip: [4, () => { const o = arr(.30), f = rr(820, 1900); puff(o, .002, 4200, .8, .0005, .003, .35); bubble(o, .008 + rr(0, .01), f, rr(.014, .026), 1); bubble(o, rr(.05, .09), f * rr(1.3, 1.7), .009, .3); return done(o, .0008) }],
  slosh: [3, () => { const o = arr(1.1), a = new Res(330, .8), b = new Res(1150, .7); for (let i = 0; i < o.length; i++) { const t = i / R, w = W(), e = Math.sin(Math.PI * Math.min(1, t / 1.08)) ** 1.6; if (!(i & 63)) a.set(260 + 420 * e), b.set(800 + 900 * e); o[i] = (a.bp(w) + b.bp(w) * .35 * e) * e } for (let i = 0; i < 46; i++) { const t = .15 + Math.random() ** 1.3 * .75; bubble(o, t, rr(380, 1700), rr(.006, .02), rr(.05, .28)) } return done(o, .02, .08) }],
  gush: [1, () => { const o = arr(4.4), a = new Res(520, .5), b = new Res(1700, .5); for (let i = 0; i < o.length; i++) { const w = W(); o[i] = a.bp(w) * .9 + b.bp(w) * .5 } for (let i = 0; i < 420; i++) bubble(o, rr(0, 4.3), rr(260, 1500), rr(.006, .022), rr(.1, .7)); return loop(o) }],
  cloth: [3, () => { const o = arr(1), a = new Res(2600, .6), b = new Res(6200, .7), G = []; for (const [c, n] of [[.22, 34], [.62, 26]]) for (let i = 0; i < n; i++) G.push([c + (Math.random() + Math.random() - 1) * .22, rr(.004, .02), rr(.2, 1)]); for (let i = 0; i < o.length; i++) { const w = W(); o[i] = a.bp(w) + b.bp(w) * .45 } const e = arr(1); for (const [c, d, g] of G) { const s = Math.max(0, Math.floor((c - d * 2.5) * R)), n = Math.min(e.length, Math.floor((c + d * 2.5) * R)); for (let i = s; i < n; i++) { const x = (i / R - c) / d; e[i] += g * Math.exp(-x * x) } } for (let i = 0; i < o.length; i++) o[i] *= e[i]; return done(o, .01, .05) }],
  heart: [1, () => { const o = arr(.6); for (const [t, f, g] of [[.005, 48, 1], [.285, 61, .62]]) { strike(o, t, [[f, 1, .045], [f * 1.9, .5, .030], [f * 3.1, .2, .018]], g, 0) } return done(o, .004, .04) }],
  // held in, let go in pieces, a breath caught three times
  sob: [2, () => { const o = arr(5.4), r = [new Res(480, 5), new Res(1050, 7), new Res(2700, 8)]; let ph = 0, e = 0, f = 300, jt = 0; const G = []; let t = .2; for (let k = 0; k < 2; k++) { for (let i = 0; i < 3; i++) { G.push([t, t + .10, 0, 0, .5]); t += rr(.17, .22) } t += .12; const top = rr(325, 390), n = 5; for (let i = 0; i < n; i++) { const l = i === n - 1 ? .75 : rr(.13, .19); G.push([t, t + l, top - i * 17, 1, 1 - i * .11]); t += l + rr(.05, .08) } t += rr(.25, .4) } let gi = 0; for (let i = 0; i < o.length; i++) { const s = i / R; while (gi < G.length - 1 && s > G[gi][1]) gi++; const g = G[gi], on = s >= g[0] && s < g[1], u = on ? Math.sin(Math.PI * (s - g[0]) / (g[1] - g[0])) ** .6 : 0; e += (u * g[4] - e) * .004; if (on && g[3]) f += (g[2] * (.93 + .20 * Math.sin(Math.PI * Math.min(1, (s - g[0]) / (g[1] - g[0]) * .8 + .25)) - .07 * (s - g[0]) / (g[1] - g[0])) - f) * .003; if (!(i & 63)) jt += (W() - jt) * .14; ph += f * (1 + .014 * Math.sin(s * 37 + jt * 3) + jt * .06) / R; ph -= Math.floor(ph); const x = (g[3] ? (ph < .7 ? Math.sin(Math.PI * ph / .7) ** 2 : 0) - .35 : 0) + W() * (g[3] ? .30 : .8); o[i] = (r[0].bp(x) + r[1].bp(x) * .6 + r[2].bp(x) * .22) * e } return done(o, .02, .1) }],
  // felt more than heard: the air is knocked out of the room
  blow: [1, () => { const o = arr(1.7); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / R; p += TAU * (33 + 47 * Math.exp(-t / .13)) / R; o[i] = Math.sin(p) * Math.min(1, t / .006) * Math.exp(-t / .36) } strike(o, .002, [[112, .8, .05], [168, .6, .04], [247, .35, .028], [415, .2, .016]], .9); puff(o, .001, 520, .5, .003, .035, .9); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * 1.5); return done(o, .003, .2) }],
  // what is left in the ears afterwards
  ring: [1, () => { const o = arr(4.2); for (let i = 0; i < o.length; i++) { const t = i / R; o[i] = (Math.sin(TAU * 3310 * t) + Math.sin(TAU * 3322.5 * t) * .8 + Math.sin(TAU * 6085 * t) * .25) * (1 - Math.exp(-t / .25)) * Math.exp(-t / 1.1) } return done(o, .01, .3) }],
  groan: [3, () => { const o = arr(4), M = [[118, 1, 58], [187, .8, 70], [296, .7, 88], [413, .45, 85], [655, .25, 80]].map(([f, a, q]) => [new Res(f * rr(.9, 1.1), q), a]); let t = .02; for (let i = 0; i < o.length; i++) { const s = i / R; let x = 0; if (s >= t && t < 3.4) { const u = t / 3.4; x = Math.sin(Math.PI * u) ** 1.4 * rr(.4, 1); t += 1 / (rr(.85, 1.15) * (15 + 24 * Math.sin(Math.PI * u ** .7))) } let y = 0; for (const m of M) y += m[0].bp(x) * m[1]; o[i] = y } return done(o, .02, .2) }],
  chime: [1, () => { const o = arr(2.6); [[784, .01], [659.3, .35], [523.3, .69]].forEach(([f, t]) => strike(o, t, [[f, 1, .42], [f * 2.003, .28, .22], [f * 3.01, .10, .12], [f * 5.4, .05, .03]], 1, 0)); return done(o, .003, .2) }],
  // the same three notes from a tape that has been wet
  worn: [1, () => { const a = MAKE.chime[1](), o = arr(2.6), l = new Res(1900, .8); let p = 0, g = 1, h = 1; for (let i = 0; i < o.length; i++) { const t = i / R; p += 1 + .013 * Math.sin(t * 6.1) + .02 * Math.sin(t * 1.9 + 1) + .003 * Math.sin(t * 61); const j = Math.floor(p), x = j + 1 < a.length ? a[j] + (a[j + 1] - a[j]) * (p - j) : 0; if (!(i % 1500)) g = Math.random() < .16 ? .25 : 1; h += (g - h) * .004; o[i] = h * l.lp(Math.tanh((x * (1 + .35 * Math.sin(TAU * 47 * t)) + W() * .012) * 2.4)); } return done(o, .01, .3) }],
  // the night outside at a station here: crickets, through the glass
  bugs: [1, () => { const o = arr(4); const c = (f, per, n, w, g, off) => { for (let t = off; t < 4 - .001; t += per) for (let k = 0; k < n; k++) { const s = Math.floor((t + k * w * 1.9) * R), m = Math.floor(w * R); for (let i = 0; i < m; i++) o[(s + i) % o.length] += Math.sin(TAU * f * i / R) * Math.sin(Math.PI * i / m) ** 2 * g } }; c(4350, .5, 3, .016, 1, .05); c(3890, .8, 4, .013, .5, .21); c(5230, .032, 1, .015, .12, 0); let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); return o.map(v => v / m) }]
};
if (typeof document === 'undefined' && typeof postMessage === 'function') onmessage = e => { const [n, i] = e.data, d = MAKE[n][1](); postMessage([n, i, d], [d.buffer]) };
