// node tools/web/check-commute.mjs
// Exercise the real director, gangway transforms, effects and score offline.
// Station artwork, image decoding, WebGL and the HUD are outside this test.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { ready } from '../../src/load.js'
import { Train, PITCH } from '../../src/train.js'
import { Ride } from '../../src/ride.js'
import { Sound } from '../../src/sound.js'
import { scoreFor } from '../../src/score.js'
import { walkDirection } from '../../src/controls.js'
import { questions } from '../../src/js-questions.js'

const read = path => readFileSync(new URL('../../public/a/' + path, import.meta.url))
const people = JSON.parse(read('scene.json')).people
const route = JSON.parse(read('world/route.json'))
await ready
THREE.TextureLoader.prototype.load = function (_, done) {
  const t = new THREE.Texture()
  done?.(t)
  return t
}
const requests = []
globalThis.fetch = async path => {
  requests.push(path)
  throw new Error('unexpected asset fetch ' + path)
}
// A tiny DOM for the actual offer, handoff and end-card controllers.
const elements = new Map()
const element = id => {
  if (!elements.has(id)) elements.set(id, { hidden:true, dataset:{}, style:{}, focus() {}, querySelector:() => ({}) })
  return elements.get(id)
}
globalThis.document = { body: { classList: { toggle() {}, add() {}, remove() {} } }, getElementById:element }
globalThis.matchMedia = () => ({ matches:false })
globalThis.addEventListener = () => {}
const { Story } = await import('../../src/story.js')
const { thoughts } = await import('../../src/thoughts.js')
const { officeLook, OFFICE_LOOK_END } = await import('../../src/reactions.js')
const { canTake, pickUp } = await import('../../src/encounter.js')
const { Commute, journey, limitTime, TIMES, SHORT, GATES, RELEASE, COUNT, PREVIEWS, SIGNS, deal } = await import('../../src/commute.js')

const minutes = [36, 42, 50, 53, 57]
const stops = ['Palmerah', 'Kebayoran', 'Pondok Ranji', 'Jurangmangu', 'Sudimara']
const kinds = ['quiet', 'shadow', 'glass', 'blood', 'rooms', 'flood', 'blackout','eyes','crowd']
const deck = ['quiet','flood','shadow','glass','blood','crowd','rooms']
const sorted = a => [...a].sort()
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b)

// Check both ends of the aisle, including repeated turns and partial stick
// travel. The office keeps just the component parallel to the aisle.
{
  const drive={}
  for(const office of [false,true]) for(const turns of [-2,-1,0,1,2,3,4]) {
    const yaw=turns*Math.PI, sign=turns%2 ? -1 : 1
    for(const input of [-1,-.4,.4,1]) {
      walkDirection(drive,yaw,input,0,office)
      close(drive.x,0)
      close(drive.z,-sign*input)
      assert.ok(drive.moving)
      walkDirection(drive,yaw+Math.PI/2,input,0,office)
      close(drive.x,office?0:-sign*input)
      close(drive.z,0)
      assert.equal(drive.moving,!office)
      walkDirection(drive,yaw+Math.PI/2,0,input,office)
      close(drive.x,0)
      close(drive.z,-sign*input)
      assert.ok(drive.moving)
    }
    walkDirection(drive,yaw+Math.PI/4,1,1,office)
    close(drive.x,0)
    close(drive.z,-sign)
    walkDirection(drive,yaw,0,0,office)
    assert.equal(drive.moving,false)
  }
}

assert.deepEqual(TIMES, [0, 360, 840, 1020, 1260])
assert.deepEqual(SHORT, [0, 26, 54, 82, 110])
assert.deepEqual(GATES, [3, 5, 6, 7])
assert.equal(COUNT, deck.length)
assert.deepEqual(sorted(Object.keys(SIGNS)), sorted(kinds))
assert.deepEqual(sorted(PREVIEWS), sorted([...stops.map(s => s.replace(' ', '').toLowerCase()), ...kinds, 'javascript']))
assert.equal(scoreFor(0, 0, 0, 0), 0)
assert.equal(scoreFor(0, 100, 1, 0), 1000)
assert.equal(scoreFor(0, 100, 2, 0), 2000)
assert.equal(scoreFor(0, 100, 3, 0), 2000)
assert.equal(scoreFor(0, 100, 3, 1), 3250)
assert.equal(scoreFor(1, 100, 3, 1, true), 4000)
assert.equal(scoreFor(0, 100, 6, 3), 7750)
assert.equal(scoreFor(0, 100, 7, 2), 7500)
assert.equal(scoreFor(0, 100, 7, 3, true, true), 10950)
assert.equal(scoreFor(0, 100), 8950)
assert.equal(scoreFor(1, 100), 8700)
assert.equal(scoreFor(1, 101), 8699)
assert.equal(scoreFor(0, 350), 8846)
assert.equal(scoreFor(0, 501), 8836)
assert.equal(scoreFor(999, 86400), 0)
const gates = [15, 43, 71, 99]
{
  for (let n = 0; n <= COUNT; n++) {
    const limit = gates[RELEASE.findIndex(goal => n < goal)] ?? 9999
    assert.equal(limitTime(9999, n), limit)
    assert.equal(limitTime(limit - .5, n), limit - .5)
  }
  for (const [i,t] of SHORT.entries()) {
    const p = journey(t)
    assert.deepEqual([p.seconds, p.progress, p.v, p.parked, p.L, p.platform], [TIMES[i], i, 0, true, 0, i])
    if (i) close(journey(t - .00001).L, 0)
    if (i < 4) {
      const leave = t + (!i ? 4 : 6)
      assert.equal(journey(leave - .001).parked, true)
      assert.equal(journey(leave).parked, false)
      close(journey(gates[i]).progress, i + .5)
    }
  }
}

// A preview may replace a card. It must not mutate later journeys.
const disposable = deal()
assert.deepEqual(disposable, deck)
disposable[0] = 'blackout'
assert.deepEqual(deal(), deck)

let frames = 0
const uniform = value => ({ value })
const vectors = n => uniform(Array.from({ length: n }, () => new THREE.Vector4()))
async function create({ preview = '', small = false } = {}) {
  elements.clear()
  const snd = new Sound(), sfx = []
  snd.on = false
  for (const key of ['say', 'platform', 'knock', 'chatter', 'laughter', 'sister', 'step', 'sceneChange']) {
    const fn = snd[key].bind(snd)
    snd[key] = (...args) => { sfx.push([key, ...args]); return fn(...args) }
  }
  const view = { g: new THREE.Group(), frame: () => ({ tx: 0, ty: 1 }) }
  const ride = new Ride(route), rake = new Train(view, ride, small, true)
  const folk = rake.folk = {
    setNight() {}, fitSeat() {},
    list: Object.entries(people).filter(([id]) => !['b04', 'd04'].includes(id)).map(([id, m]) => ({
      id, m: structuredClone(m), root: new THREE.Group(), head: new THREE.Vector3()
    }))
  }
  const ctx = {
    small, lit: uniform(new Float32Array(rake.K)), sync: uniform(0), dim: uniform(1), gl: uniform(1),
    hit: vectors(4), ev: vectors(rake.K), sh: vectors(4), pass: uniform(new THREE.Vector2()),
    fog: uniform(new THREE.Vector2()), wl: uniform(new THREE.Vector2()), bl: uniform(new THREE.Vector4()),
    outage: uniform(new THREE.Vector2()), sway: uniform(new THREE.Vector3()), tunnel: uniform(new THREE.Vector4())
  }
  const car = {
    lights: { full: {}, bare: {} }, full: { big: uniform(), rest: uniform() },
    doors: new THREE.Vector2(), T: { floor: {roughness: .6, envMapIntensity: 1}, screen: {} }
  }
  const me = { x: 0, z: 8.15, yaw: 0, ty: 0, pit: -.05, eye: 1.52 }
  const n = new Commute({ ctx, dark: true, car, view, ride, rake, folk, snd, me,
    calm: small, scene: new THREE.Scene() })
  rake.onCross = e => n.cross(e)
  n.preview = preview
  const loaded = new Set(), arrivals = [], open = new Set()
  n.plat = {
    load(i) { assert.ok(i >= 0 && i < 5); loaded.add(i); return true },
    drop(i) { loaded.delete(i) },
    show(i) { if (i >= 0) assert.ok(loaded.has(i), 'station unavailable: ' + i) }
  }
  await n.load()
  assert.deepEqual(requests, [], 'director loaded an unexpected asset')
  n.open()
  const story = new Story(n)
  assert.equal(n.wait, true)
  const first = n.t
  let time = 0
  function tick(dt) {
    const before = n.state.progress, seconds = n.state.seconds
    n.update(dt, time += dt)
    frames++
    checkEnvironment(n)
    const p = n.state
    assert.ok(p.progress >= before && p.progress <= 4 && p.seconds >= seconds)
    assert.equal(n.progress, p.progress)
    assert.ok(car.doors.y >= 0 && car.doors.y <= 1)
    if (!p.parked) assert.equal(car.doors.y, 0, 'doors open while moving')
    if (p.parked && car.doors.y === 1) open.add(p.i)
    if (p.parked && !arrivals.includes(p.i)) {
      arrivals.push(p.i)
      assert.equal(n.clock.getHours(), 23)
      assert.equal(n.clock.getMinutes(), minutes[p.i])
      assert.equal(n.text[1], n.kind === 'blackout' && n.started ? '20 metres' : stops[p.i])
    }
    if (!n.complete) assert.ok(!n.home && p.i < 4)
    assert.ok(!n.home || p.parked)
    const bonus = n.cleared === COUNT && n.solved === 3 ? (n.seconds<=300?250-Math.ceil(n.seconds/2):Math.max(0,100-Math.ceil((n.seconds-300)/15))) : 0
    const paid = deck.slice(0,n.cleared).filter(kind => kind!=='shadow' && kind!=='blood').length
    const base = Math.max(0, paid*1000 + n.solved*1250 + bonus - n.mistakes*250)
    assert.equal(n.score, base + (n.gift.given ? 1000 : 0) + (n.garpit?.given ? 1000 : 0))
  }
  tick(.05)
  assert.equal(n.elapsed, 0)
  assert.equal(n.t, first)
  n.board()
  assert.equal(n.t, first)
  // Cross at the actual car boundary, preserving the tiny overshoot in the
  // next local frame. A step exactly onto the seam must not count twice.
  function cross(direction) {
    const old = rake.k, entry = n.entry
    const nextLight = n.lit[1]
    me.z = direction * PITCH / 2
    assert.equal(rake.cross(me, time), false)
    me.z += direction * .03
    n.constrainEntrance()
    if (!n.inspected && direction !== entry && n.kind !== 'rooms') {
      assert.equal(rake.cross(me,time),false)
      assert.deepEqual([rake.k,n.entry,me.vz,n.entranceBlocked],[old,entry,0,true])
      close(me.z,-entry*(PITCH/2-.01))
      return
    }
    assert.equal(rake.cross(me, time), true)
    assert.equal(rake.k, old + direction)
    close(n.lit[0],nextLight)
    close(n.ctx.dim.value,nextLight)
    close(me.z, -direction * (PITCH / 2 - .03))
    assert.equal(rake.cross(me, time), false)
  }
  function advance(seconds, dt = .05) {
    for (let i = 0; i < Math.round(seconds / dt); i++) tick(dt)
  }
  return { n, story, tick, advance, cross, arrivals, open, sfx }
}

// Check every frame, including threshold crossings and the entire wait for
// Sudimara. No extra figure may appear, even on reflection-only layers.
function checkEnvironment({dr, person, ctx, kind}) {
  assert.ok(person == null)
  assert.equal(ctx.pass.value.y,0,'a travelling light swept the aisle')
  assert.ok(!dr.man.visible && !dr.man.children.length && !dr.eyes?.visible && !dr.giant?.visible)
  assert.equal(dr.palm, 0)
  assert.equal(ctx.fog.value.y, 0)
  assert.ok(ctx.sh.value.every(v => v.lengthSq() === 0))
  if (kind !== 'shadow') assert.equal(ctx.tunnel.value.x, 0)
  if (kind !== 'blackout') assert.equal(ctx.tunnel.value.z, 0)
  if (kind !== 'blood' && kind !== 'rooms') assert.ok(ctx.ev.value.every(v => !v.lengthSq()))
}

// Hold the train between stations, where the player can linger indefinitely.
// A single power dip in car five and the window shadow in car three must
// settle even if Kai never moves on.
for (const small of [false,true]) {
  for (const preview of ['blood','shadow']) {
    const {n,advance,tick}=await create({preview,small})
    n.t=gates[RELEASE.findIndex(goal => n.cleared < goal)]
    n.outageAt=1.75
    advance(1)
    const lit=n.lit[0]
    advance(2)
    if(preview==='blood') assert.ok(n.lit[0]<lit && n.lit[0]>lit*.45)
    advance(9)
    n.ride.x=2900 // span the old exterior texture reset at 3 km
    const level=n.lit[0], phase=n.ctx.tunnel.value.y, distance=n.ride.x
    for(let j=0;j<240;j++){
      tick(.05)
      close(n.lit[0],level)
      close(n.ctx.tunnel.value.y,phase)
      close(n.tm.uniforms.uX.value,n.ride.x)
    }
    assert.ok(n.ride.x-distance>290)
  }
}

function checkClear(n) {
  checkEnvironment(n)
  assert.ok(!n.dr.g.visible)
  assert.equal(n.ctx.tunnel.value.x, 0)
  assert.equal(n.ctx.tunnel.value.z, 0)
  assert.equal(n.ctx.fog.value.lengthSq(), 0)
  assert.ok([...n.ctx.sh.value, ...n.ctx.hit.value, ...n.ctx.ev.value].every(v => !v.lengthSq()))
  assert.deepEqual([n.dr.level, n.wade, n.ctx.wl.value.x], [0, 0, 0])
  close(n.car.T.floor.roughness, .6)
}

function checkEffect({ n, tick }) {
  const { dr, ctx, kind } = n
  const e = ctx.ev.value[0]
  const tunnel = ctx.tunnel.value
  assert.equal(dr.g.visible, kind === 'flood')
  if (kind === 'quiet') checkClear(n)
  if (kind === 'eyes') assert.ok(dr.eyeGlass.visible && ctx.bl.value.x === 1)
  if (kind === 'crowd') assert.ok(n.crowd.present && !n.crowd.vanished)
  if (kind === 'blood') assert.deepEqual(e.toArray(), [1, 0, 1, 0])
  if (kind === 'rooms') assert.deepEqual(e.toArray(), [0, 0, 0, 1])
  if (kind === 'glass') {
    assert.ok(ctx.fog.value.x > .75)
    assert.equal(dr.hits.filter(v => v.w > 0).length, 3)
  }
  if (kind === 'shadow') {
    assert.equal(tunnel.x, 1)
    assert.equal(tunnel.w, n.entry)
    const phase = tunnel.y
    tick(.1)
    assert.ok(Number.isFinite(tunnel.y) && tunnel.y !== phase, 'window shadows did not move')
  }
  if (kind === 'flood') {
    assert.ok(dr.water.mesh.visible && dr.water.jets.visible)
    assert.equal(dr.hits.filter(v => v.w > 0).length, 1)
    assert.ok(n.fracture.broken)
    assert.ok(dr.level > .3 && n.wade > 0 && n.car.T.floor.roughness < .6)
    close(ctx.wl.value.x, dr.level)
  }
  if (kind === 'blackout') {
    assert.equal(tunnel.z, 1)
    assert.equal(tunnel.w, n.entry)
    assert.deepEqual(n.text, ['Distance to next car', '20 metres'])
  }
}

// A car gives credit at the crossing. The puzzle awards its own credit only
// after the final input. A failed attempt must be recoverable at the same gate.
function solvePuzzle(n, gate, fail, sfx) {
  const { puzzle, score, cleared, round, mistakes } = n
  assert.ok(puzzle && Array.isArray(puzzle.answer) && puzzle.answer.length)
  assert.equal(n.solved, gate)
  assert.equal(puzzle.id, ['route','javascript','clock'][gate])
  if (gate === 0) assert.deepEqual(puzzle.answer, stops.slice(1,4))
  if (gate === 1) {
    const item=questions[puzzle.question]
    assert.equal(puzzle.clue,item.code)
    assert.deepEqual(sorted(puzzle.choices),sorted(item.choices))
    assert.deepEqual(puzzle.answer,[item.answer])
  }
  if (gate === 2) assert.equal(puzzle.answer.join(''), '2336')
  assert.equal(n.answer('invalid'), false)
  assert.equal(puzzle.input.length, 0)
  const answer = [...puzzle.answer]
  const knocks = () => sfx.filter(([key]) => key === 'knock').length
  const count = knocks()
  n.cross(-n.entry)
  assert.deepEqual([n.puzzle, n.cleared, n.round, n.mistakes], [puzzle, cleared, round, mistakes])
  if (fail) {
    const bad = [...answer]
    bad[bad.length - 1] = puzzle.choices.find(x => !answer.includes(x)) ?? puzzle.choices.find(x => x !== answer.at(-1))
    for (const x of bad) n.answer(x)
    assert.ok(n.puzzle)
    assert.equal(n.mistakes, mistakes + 1)
    assert.equal(n.solved, gate)
    assert.equal(n.score, score - 250)
    assert.equal(knocks(), count, 'wrong puzzle triggered a gangway knock')
  }
  for (const x of answer.slice(0, -1)) {
    n.answer(x)
    assert.equal(n.solved, gate)
    assert.ok(n.puzzle)
  }
  n.answer(answer.at(-1))
  assert.equal(n.puzzle, null)
  assert.equal(n.solved, gate + 1)
  assert.equal(n.mistakes, mistakes + Number(fail))
  assert.equal(n.score, score + 1250 - (fail ? 250 : 0))
  assert.deepEqual([n.cleared, n.round], [cleared, round])
}

// Step into the light. Passing the first doors does not unlock the third
// car until the actual reveal, even when the player has already reached it.
function reveal({n, tick, advance, story}) {
  const d = n.entry
  n.me.z = -5.4*d
  tick(.05)
  assert.equal(n.inspected, false)
  assert.equal(n.cutAt, null)
  n.me.z = -5.08*d
  tick(.05)
  assert.equal(n.revealed, false)
  assert.equal(n.inspected, false)
  assert.ok(!n.walker && !story.canOffer)
  advance(.45)
  assert.equal(n.revealed, false)
  advance(1.7)
  assert.ok(n.revealed && n.inspected && n.walker)
  assert.equal(n.shock.source, 'shadow')
  assert.equal(n.walker.z, -2.41*d)
  n.me.z = n.walker.z
  tick(.05)
}

// Kai can react without an item or a nearby visitor. Reading never makes
// a gift decision, even on the last page or during a retry.
for (const [kind,lines] of Object.entries(thoughts)) {
  if (kind==='offer'||kind==='garpit') continue
  const {story,n}=await create()
  const panel=story.dialogue
  assert.equal(panel.show('offer'),false)
  assert.ok(panel.show(kind))
  for(const [id,en] of lines) {
    assert.equal(panel.active,true)
    assert.equal(panel.choosing,false)
    assert.equal(element('thoughtID').textContent,id)
    assert.equal(element('thoughtEN').textContent,en)
    panel.advance()
  }
  assert.deepEqual([panel.active,story.locked,n.gift.collected,n.gift.kept,n.gift.given],[false,false,false,false,false])
}

// Hold backwards while boarding, through the blink, and after waking.
// A real wrong turn after inspection still gives a playable retry.
for (const touch of [false,true]) {
  const {n,cross,story,tick,advance}=await create({small:touch})
  story.touch=touch
  for (let i=0;i<170;i++) {
    n.me.vz=1
    cross(-n.entry)
    tick(.05)
  }
  assert.ok(n.woke && n.shock && n.rake.empty)
  assert.deepEqual([n.num,n.cleared,n.mistakes,n.round],[1,0,0,0])
  story.directions('',1)
  assert.match(element('rule').textContent,touch?/stick up/:/Hold W/)
  story.directions('',-1)
  assert.match(element('rule').textContent,touch?/Tap Turn/:/Space/)
  n.me.z=4
  n.constrainEntrance()
  tick(.05)
  assert.ok(!n.entranceBlocked && n.inspected)
  cross(-n.entry)
  assert.ok(n.woke && !n.shock && n.mistakes===1)
  advance(.85)
  story.update(.05)
  assert.equal(story.dialogue.kind,'empty')
  while (story.dialogue.active) story.dialogue.advance()
  n.me.z=0
  tick(.05)
  story.update(.05)
  cross(n.entry)
  assert.equal(n.kind,'flood')
}
for (const preview of deck.slice(1,-1)) {
  const {n,cross}=await create({preview})
  const age=n.age
  for(const direction of [-1,1]) {
    n.entry=direction
    cross(-direction)
    assert.deepEqual([n.kind,n.age,n.mistakes,n.puzzle],[preview,age,0,null])
  }
}
{
  const rig=await create({preview:'shadow'})
  reveal(rig)
  rig.n.shock=null
  assert.ok(rig.story.canOffer)
  assert.ok(rig.story.react())
}

// A denied context must leave boarding and another audio attempt available.
{
  const prior=globalThis.AudioContext
  let attempts=0
  globalThis.AudioContext=class { constructor(){ attempts++; throw Error('device busy') } }
  try {
    const sound=new Sound()
    sound.start()
    sound.night(true)
    sound.start()
    assert.equal(attempts,2)
    assert.ok(!sound.c && !sound.ok)
  } finally {
    if(prior===undefined) delete globalThis.AudioContext
    else globalThis.AudioContext=prior
  }
}

// A frozen Web Audio clock must not keep the JavaScript panel hidden.
// Also simulate a healthy slow decode that finishes after the subtitle.
for(const mode of ['pa','suspended','stalled','playing']) {
  const {n,story}=await create({preview:'javascript'})
  n.preview=''
  const s=n.snd
  s.on=true
  s.c={currentTime:61,state:mode==='suspended'?'suspended':'running'}
  story.index=6
  if(mode==='pa') s.paUntil=62
  s.sister=()=>{ s.call={}; s.callUntil=s.now(5) }
  story.panel.tick=()=>{story.panel.p=n.puzzle; return 'active'}
  for(let i=0;i<150 && !story.panel.p;i++) {
    if(mode==='playing')s.c.currentTime+=.05
    story.update(.05)
  }
  assert.equal(story.index,7)
  assert.equal(story.panel.p,n.puzzle,mode)
  if(mode==='playing') assert.ok(story.time>=5.44 && s.call)
  else assert.ok(!s.call)
}

// Let the player see the shoes, both sides of the office and the aisle
// before any text takes over. The order also holds with reduced motion.
for (const small of [false,true]) {
  const {n,story,advance}=await create({preview:'rooms',small})
  const cam=new THREE.PerspectiveCamera()
  const z=n.me.z
  const yaw=n.me.ty
  for(const t of [.45,2.05,3.75,4.95]) {
    advance(t-n.age)
    story.update(.05)
    assert.ok(story.lookingAround && story.locked && !story.dialogue.active)
    assert.ok(element('turn').hidden)
    story.turn()
    close(n.me.ty,yaw)
    assert.equal(n.me.z,z)
    assert.equal(n.shock?.source,'rooms')
    for(const yaw of [0,Math.PI]) {
      cam.position.set(0,n.me.eye,z)
      cam.rotation.set(n.me.pit,yaw,0,'YXZ')
      officeLook(cam,n)
      if(t<1) assert.ok(cam.rotation.x < -1.47)
      else if(t<3) assert.ok(cam.rotation.y-yaw > .72)
      else if(t<4) assert.ok(cam.rotation.y-yaw < -.8)
      else {
        close(cam.rotation.x,n.me.pit)
        close(cam.rotation.y,yaw)
        close(cam.rotation.z,0)
      }
    }
  }
  advance(OFFICE_LOOK_END+.1-n.age)
  story.update(.05)
  assert.ok(!story.lookingAround && story.dialogue.active)
  assert.equal(story.dialogue.kind,'rooms')
  assert.equal(element('thoughtEN').textContent,thoughts.rooms[0][1])
  story.turn()
  close(n.me.ty,yaw)
  story.dialogue.close(false)
  story.touch=small
  story.update(.05)
  assert.equal(element('turn').hidden,false)
  for (const turns of [1,2]) {
    story.turn()
    close(n.me.ty,yaw+turns*Math.PI)
    if (small) close(n.me.yaw,n.me.ty)
    else n.me.yaw=n.me.ty // camera spring has settled
    story.update(.05)
    const hint=turns===1 ? (small?'Tap Turn':'Press Space') : (small?'Push the stick up':'Hold W')
    assert.ok(element('rule').textContent.startsWith(hint))
  }
}

// Both gangways reach car six. Only the handover earns the bonus.
for (const branch of ['walk','keep','give']) for (const back of [true,false]) {
  const {n,story,tick,cross,sfx}=await create({preview:'blood'})
  n.me.z=5.18
  tick(.05)
  assert.equal(n.inspected,true)
  assert.equal(story.canAsk,false)
  if(back || branch!=='walk') {
    n.me.yaw=n.me.ty=Math.PI
    tick(.05)
    assert.equal(story.canAsk,true)
  }
  const before=n.score, give=branch==='give'
  if(branch!=='walk') {
    assert.ok(story.interact())
    const p=story.dialogue
    for(const [,id,en] of thoughts.garpit) {
      assert.equal(element('thoughtID').textContent,id)
      assert.equal(element('thoughtEN').textContent,en)
      if(!p.choosing)p.advance()
    }
    assert.match(element('thoughtNext').textContent,/GarPit/)
    if(give) {
      p.advance()
      for(let i=0;i<41;i++)story.update(.10)
      assert.equal(n.score,before)
      assert.equal(story.locked,true)
      for(let i=0;i<74;i++)story.update(.10)
      assert.match(element('callID').textContent,/tech lead/)
      assert.ok(n.garpit.speaking && story.locked)
      for(let i=0;i<20;i++)story.update(.10)
      assert.match(element('callID').textContent,/lembur bareng di Pulang/)
      for(let i=0;i<22;i++)story.update(.10)
      assert.match(element('callID').textContent,/Tertawa/)
      assert.ok(n.garpit.laughing && story.locked)
      for(let i=0;i<24;i++)story.update(.10)
      assert.ok(!n.garpit.line && !n.garpit.laughing && !n.garpit.speaking)
    } else p.close(false)
    assert.equal(story.canAsk,false)
    story.decideSmoke(!give)
  }
  assert.equal(story.locked,false)
  assert.equal(n.garpit.given,give)
  assert.equal(n.garpit.kept,branch==='keep')
  const points=before+(give?1000:0)
  assert.equal(n.score,points)
  cross(back ? -n.entry : n.entry)
  assert.deepEqual([n.num,n.cleared,n.kind,n.mistakes],[6,5,'crowd',0])
  assert.deepEqual(n.verdict,{ok:true,kind:'blood',back,id:1})
  assert.equal(n.score,points)
  solvePuzzle(n,1,false,sfx)
  assert.equal(n.score,points+1250)
}

// Go through the real bilingual dialogue and choose on its last page.
function choose({n, story, tick}, give) {
  const before = n.score
  assert.ok(story.canOffer && story.interact())
  const panel = story.dialogue
  for (const [i, [,id,en]] of thoughts.offer.entries()) {
    assert.equal(panel.active, true)
    assert.equal(element('thoughtID').textContent,id)
    assert.equal(element('thoughtEN').textContent,en)
    assert.equal(panel.choosing, i === thoughts.offer.length - 1)
    if (!panel.choosing) panel.advance()
  }
  if (give) {
    panel.advance()
    story.transform(.70)
    assert.equal(n.gift.given, false)
    assert.ok(n.packet.visible)
    assert.equal(n.score, before)
    story.transform(.10)
    assert.equal(n.score, before+1000)
    assert.ok(!n.packet.visible)
    assert.equal(n.gift.tear,0)
    assert.match(element('callID').textContent,/kelilipan/)
    story.transform(.8)
    assert.ok(story.exchange)
    story.transform(.48)
    assert.match(element('callID').textContent,/^Itu kan temen gue di startup/)
    assert.doesNotMatch(element('line').textContent,/Rani/i)
    assert.equal(story.exchange,null)
  } else panel.keep.onclick({stopPropagation(){}})
  tick(.05)
  assert.equal(panel.active,false)
  assert.equal(n.gift.given,give)
  assert.equal(n.gift.kept,!give)
  assert.equal(n.walker.guide,give)
  assert.equal(story.canOffer,false)
  story.decide(!give)
  assert.equal(n.score,before+(give ? 1000 : 0))
}

function leaveTrain({n, story, sfx}, give) {
  const score = n.score
  n.me.x = 0
  n.me.z = 0
  story.use()
  assert.ok(!story.out)
  n.me.z = 7.23
  assert.ok(story.canLeave)
  story.use()
  assert.ok(n.exitStarted)
  const stepsOut = () => sfx.filter(([k,scene]) => k==='sceneChange' && scene==='platform').length
  assert.equal(stepsOut(),0)
  let down=false, opacity=0
  const subtitles=new Set()
  for (let i=0; i<430 && !story.done; i++) {
    story.arrival(.05)
    assert.equal(stepsOut(),n.me.x>=1.62?1:0)
    if(n.me.x>1.41 && n.me.x<1.88 && n.me.pit < -1.25 && n.car.doors.y>.98) down=true
    if(!element('platformFade').hidden) {
      assert.ok(n.me.x>3)
      subtitles.add(element('callID').textContent)
      const value=Number(element('platformFade').style.opacity)
      assert.ok(value>=opacity && value<=1)
      if(story.out.callTime<4.6)assert.equal(value,0)
      if(story.out.callTime<14.42)assert.equal(Number(story.readout.style.opacity),1)
      if(story.out.callTime>15.12)assert.equal(Number(story.readout.style.opacity),0)
      opacity=value
    }
  }
  assert.ok(down)
  assert.equal(opacity,1)
  assert.deepEqual([...subtitles],[
    'Loh… tiba-tiba di Sudimara?', 'Udah sampe, Kak. Ini baru sampe di Sudimara.',
    'Barusan gue abis ngalamin kejadian yang bener-bener aneh.',
    'Ketiduran kali lo?', 'Udah, buruan pulang. Dah malem.'
  ])
  assert.ok(element('platformFade').hidden)
  assert.ok(n.me.step>13)
  assert.ok(story.done)
  assert.equal(n.car.doors.y,0)
  assert.equal(element('ending').textContent, give ? 'Two forks' : 'Two knocks')
  assert.match(element('last').textContent, give ? /two forks/ : /packet/)
  if(give) assert.match(element('last').textContent,/Pulang ID badge/)
  assert.equal(sfx.filter(([k]) => k === 'sister').length,0)
  assert.equal(n.score, score)
}

// Retry one wrong door wherever possible. In car five, take the opposite
// valid exit on retry runs to exercise both routes for the rest of the ride.
async function rideOnce(small, fail, give) {
  const rig = await create({ small })
  const { n, story, tick, advance, cross, arrivals, open, sfx } = rig
  assert.equal(n.here.length, 4)
  assert.deepEqual([n.score, n.cleared, n.solved, n.puzzle], [0, 0, 0, null])
  assert.equal(n.rake.loop, true)
  assert.deepEqual(n.cards, deck)
  assert.equal(n.kind, 'quiet')
  const directions = new Set(), solved = [], errors = new Set()
  for (const direction of [1, -1]) {
    advance(1)
    assert.equal(n.inspected, false)
    cross(direction)
    assert.deepEqual([n.cleared, n.round, n.mistakes], [0, 0, 0])
  }
  const dt = fail ? .25 : .05
  while (!n.complete) {
    const { kind, entry, round, cleared, mistakes } = n
    assert.ok(round < 2*COUNT)
    assert.equal(kind,deck[cleared])
    assert.equal(n.num,cleared+1)
    assert.equal(n.inspected,false)
    Object.assign(n.me,{z:-entry*6, yaw:entry<0 ? 0 : Math.PI, vx:0, vz:0})
    if(kind==='flood'){
      advance(2.5,dt)
      assert.ok(n.fracture.hit && !n.fracture.broken)
      assert.equal(n.dr.level,0)
      assert.equal(canTake(n),false)
      advance(2,dt)
      assert.ok(n.fracture.broken && n.dr.level>0)
      const {water,level}=n.dr
      assert.ok(water.depth(-.3,-4.28*entry,level)>water.depth(0,7*entry,level))
      assert.equal(water.depth(0,7*entry,level),0)
      advance(3,dt)
    } else advance(4,dt)
    assert.equal(n.inspected,false,'gangway counted as inspected')
    checkEffect(rig)
    if (kind === 'shadow') {
      reveal(rig)
      if (!errors.has(kind)) choose(rig,give)
      else {
        assert.equal(story.canOffer,false)
        assert.equal(n.walker.guide,give)
      }
    } else if (kind === 'flood') {
      assert.equal(canTake(n),false)
      if (!n.gift.collected) {
        assert.ok(n.packet.visible)
        n.me.z=-entry*2.5
        tick(dt)
        assert.ok(canTake(n))
        if (give) story.interact()
        else { n.me.z=0; tick(dt) }
      } else { n.me.z=0; tick(dt) }
      assert.ok(n.gift.collected && !n.packet.visible)
      assert.equal(pickUp(n),false)
      advance(1,dt)
      assert.ok(n.surge?.caught)
    } else {
      n.me.z = 0
      tick(dt)
      if (kind === 'blood') {
        assert.ok(n.prints.heard && !n.prints.seen)
        n.me.yaw += Math.PI
        advance(2.5,dt)
        assert.ok(n.prints.seen && n.prints.hit)
      } else if (kind === 'crowd') {
        for (let i=0; i<3/dt && n.crowd.present; i++) tick(dt)
        assert.equal(n.crowd.blink,1)
        assert.ok(!n.crowd.present && n.crowd.vanished)
        advance(1.5,dt)
        assert.equal(n.crowd.blink,0)
        assert.ok(n.dr.eyeGlass.visible)
      }
    }
    assert.equal(n.inspected,true)
    const back = kind === 'blood' && !fail
    const wrong = fail && kind !== 'blood' && !errors.has(kind)
    const gate = GATES.indexOf(cleared+1)
    const release = RELEASE.indexOf(cleared+1)
    if (release >= 0) {
      const budget = Math.ceil((gates[release]-n.t)/dt)+1
      for (let i=0; i<budget && n.t<gates[release]; i++) tick(dt)
      assert.equal(n.t,gates[release],'route stalled before its next gate')
      const elapsed = n.elapsed, distance = n.ride.x
      advance(1,dt)
      assert.equal(n.t,gates[release])
      close(n.state.progress,release+.5)
      close(n.elapsed,elapsed+1)
      assert.ok(n.ride.x > distance,'train should still move in the loop')
    }
    const direction = wrong === back ? entry : -entry
    directions.add(direction)
    const inventory = [n.gift.collected,n.gift.given,n.gift.kept]
    if (kind === 'rooms' && !wrong) {
      const physical = n.rake.k
      n.me.z = entry*6.64
      tick(dt)
      assert.equal(n.complete,false)
      n.me.z = entry*6.65
      tick(dt)
      assert.ok(n.complete)
      assert.equal(n.rake.k,physical,'entered a non-existent eighth carriage')
    } else cross(direction)
    assert.deepEqual(n.verdict,{ok:!wrong,kind,back:wrong!==back,id:round+1})
    assert.equal(n.cleared,cleared+Number(!wrong))
    assert.equal(n.mistakes,mistakes+Number(wrong))
    assert.equal(n.here.length,0)
    assert.equal(n.entry,direction)
    assert.deepEqual([n.gift.collected,n.gift.given,n.gift.kept],inventory)
    assert.ok(!n.walker && !n.crowd && !n.packet.visible)
    checkClear(n)
    if (!wrong && gate>=0 && gate<3) {
      const elapsed=n.elapsed, time=n.t
      tick(.25)
      assert.equal(n.t,time)
      close(n.elapsed,elapsed+(gate===0 ? 0 : .25))
      solvePuzzle(n,gate,fail,sfx)
    } else assert.equal(n.puzzle,null)
    if (wrong) {
      assert.equal(n.kind,kind)
      errors.add(kind)
    } else solved.push(kind)
    assert.deepEqual(n.cards,deck)
    tick(.05)
    checkClear(n)
  }
  assert.deepEqual(solved,deck)
  assert.deepEqual(directions,new Set([1,-1]))
  assert.equal(n.solved,3)
  assert.equal(n.mistakes,fail ? COUNT-1+3 : 0)
  assert.equal(n.score,scoreFor(n.mistakes,n.seconds,COUNT,3,give))
  for (const key of ['chatter','laughter']) assert.equal(sfx.filter(([k]) => k===key).length,fail?2:1)
  const final = [n.score,n.seconds,n.elapsed,n.round]
  n.cross(-1)
  n.cross(1)
  advance(15,dt)
  assert.equal(n.home,1)
  assert.equal(n.state.i,4)
  assert.equal(n.car.doors.y,1)
  assert.deepEqual([n.score,n.seconds,n.elapsed,n.round],final,'score changed after last decision')
  assert.deepEqual(arrivals,[0,1,2,3,4])
  assert.deepEqual([...open],arrivals)
  assert.equal(sfx.filter(([k]) => k==='say').length,5)
  assert.deepEqual(sfx.filter(([k]) => k==='platform'),
    arrivals.flatMap(i => i===4 ? [['platform',i,true]] : [['platform',i,true],['platform',i,false]]))
  checkClear(n)
  leaveTrain(rig,give)
}

for (const small of [false,true]) for (const fail of [false,true]) {
  for (const give of [false,true]) await rideOnce(small,fail,give)
}
for (const preview of PREVIEWS) {
  const rig = await create({ preview, small:true })
  const { n, tick, advance } = rig
  if (preview==='javascript') {
    assert.equal(n.num,6)
    assert.equal(n.ranked,null)
    solvePuzzle(n,1,true,rig.sfx)
    advance(2)
    assert.ok(n.crowd?.present)
    continue
  }
  assert.equal(n.puzzle,null)
  if (kinds.includes(preview)) {
    const previous = Math.max(0,deck.indexOf(preview))
    assert.equal(n.cleared,previous)
    assert.equal(n.solved,[3,5,6].filter(g => previous>=g).length)
    assert.equal(n.num,previous+1)
    assert.equal(n.kind,preview)
    assert.equal(n.t,preview==='rooms'?90:15)
    assert.ok(!n.state.parked)
    advance(preview==='flood'?7:4)
    checkEffect(rig)
    if (preview==='shadow') {
      reveal(rig)
      choose(rig,true)
    }
    if(preview==='rooms'){
      n.office={}
      assert.equal(n.state.i,3)
      assert.equal(n.text[1],'Sudimara')
      // On a muted device the entire question still appears once, even
      // if calls from car six are queued when the office is revealed.
      n.me.z=0
      tick(.05)
      rig.story.seen.add('rooms')
      rig.story.index=9
      rig.story.readout.hidden=true
      rig.story.react()
      assert.equal(element('callID').textContent,'Kai, kamu udah sampe mana? Kok lama banget? Emang kamu mampir?')
      rig.story.readout.hidden=true
      rig.story.react()
      assert.equal(rig.story.readout.hidden,true)
      n.me.z=n.entry*6.66
      const car=n.rake.k
      tick(.05)
      const score=n.score
      assert.ok(n.complete && rig.story.locked)
      for(let i=0;i<72&&!rig.story.out;i++) {
        tick(.05)
        rig.story.update(.05)
        if(n.exitStarted)assert.ok(n.car.doors.y>.96 && n.home)
      }
      assert.equal(n.rake.k,car)
      assert.equal(n.officeExit,null)
      assert.ok(rig.story.out && n.exitStarted)
      assert.equal(n.score,score)
      assert.equal(n.me.z,7.23*n.entry)
      const cues = () => rig.sfx.filter(([k])=>k==='sceneChange').map(([,scene])=>scene)
      assert.deepEqual(cues(),['rooms','threshold'])
      for(let i=0;i<40;i++)rig.story.update(.05)
      assert.ok(n.me.onPlatform && n.me.pit < -1.25)
      assert.deepEqual(cues(),['rooms','threshold','platform'])
      continue
    }
    // Later previews keep previous gate credits but board at the first
    // midpoint. Follow them to the next actual station to catch preload gaps.
    if (previous >= 3) {
      advance(10)
      assert.equal(n.cleared,previous)
      assert.equal(n.state.i,1)
      assert.equal(n.car.doors.y,1)
      assert.deepEqual(rig.arrivals,[1])
    }
  } else {
    const i = PREVIEWS.indexOf(preview)
    assert.equal(n.state.i,i)
    assert.equal(n.cleared,GATES[i-1] || 0)
    assert.equal(n.solved,Math.min(i,3))
    assert.equal(n.car.doors.y,1)
    assert.equal(Boolean(n.home),i===4)
    tick(.1)
  }
}
assert.deepEqual(requests,[])
console.log('Passed 8 journeys, '+PREVIEWS.length+' previews and '+frames+' simulated frames. Both render profiles and endings, seven cars, three puzzles, gift scoring and retries.')
