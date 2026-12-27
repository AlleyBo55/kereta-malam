import './reload.js'
import { poseCrowd } from './crowd.js'
import { initialQuality, sampleCadence, shouldRender, tune, viewport } from './quality.js'
import { loadRecordings } from './recordings.js'
import { updateGuide } from './guide.js'
import './guide.css'
import { fearResponse } from './panic.js'
import { loadRooms } from './rooms.js'
import { loadBlood } from './blood.js'
import { Commute, closestDoor, PREVIEWS } from './commute.js'
import { framePocong, loadPocong } from './pocong.js'
import { SceneStream, downloadScene } from './scene-stream.js'
import { preparePresence, warmPresence } from './shadow-presence.js'
import { performVisitor } from './visitor-motion.js'
import { officeLook, react } from './reactions.js'
import { kaiBody } from './kai-body.js'
import { Story } from './story.js'
import './story.css'
import './thoughts.css'
import { Pause } from './pause.js'
import './pause.css'
import { bindControls, touchDevice, walkDirection } from './controls.js'
import './controls.css'
import { Fatigue } from './fatigue.js'
import './fatigue.css'
import './rankings.css'
import { updateTape } from './tape.js'
import { initRankings } from './rankings.js'
import { drawDisplay } from './display.js';
import { Mirror } from './mirror.js'; import * as THREE from 'three'; import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'; import { ready, bytes, url } from './load.js'; import { car } from './car.js'; import { People } from './people.js'; import { Ride } from './ride.js'; import { Sound, nextStation } from './sound.js'; import { dust } from './dust.js'; import { Film, Hand } from './film.js'; import { Train, CARS } from './train.js'; import { STOPS } from './night.js'; import { Director } from './director.js';
const CAST = ['a01', 's08', 'c04', 'c03', 'b04', 'd04'], GUESTS = ['b04', 'd04'];   // four people are on the train. two are not
const $ = q => document.querySelector(q), P = new URLSearchParams(location.search)
let touch=touchDevice()
function lowMemory() { try { return !!sessionStorage.getItem('low') } catch { return false } }
const q=initialQuality({touch, shortEdge:Math.min(screen.width,screen.height), ua:navigator.userAgent,
  cores:navigator.hardwareConcurrency, memory:navigator.deviceMemory, forceLow:P.has('small')||lowMemory(), dpr:devicePixelRatio})
const {small,tablet}=q
const DARK = !['st', 'day', 'car'].some(k => P.has(k))
const COMMUTE = DARK
const PREVIEW = COMMUTE && PREVIEWS.includes(P.get('preview')) ? P.get('preview') : null
const cv = $('#c'), go = $('#go')
let loadTimer, loadFailed=false
function retryLoading(message) {
  clearTimeout(loadTimer)
  go.textContent=message
  go.disabled=false
  go.onclick=()=>location.reload()
}
function loading(message) {
  if(loadFailed)return
  go.textContent=message
  go.disabled=true
  clearTimeout(loadTimer)
  loadTimer=setTimeout(()=>retryLoading('Still loading · Retry'),45000)
}
function failLoading(error) {
  loadFailed=true
  retryLoading('Loading failed · Retry')
  console.error(error)
}
async function readJSON(name) {
  const response=await fetch(url(name))
  if(!response.ok)throw new Error(name+' '+response.status)
  return response.json()
}
const R = (() => {
  try {
    return new THREE.WebGLRenderer({ canvas:cv, antialias:P.has('nofilm'), powerPreference:small ? 'default' : 'high-performance', preserveDrawingBuffer:P.has('shot') })
  } catch (error) {
    $('#go').textContent = 'Enable WebGL 2 and hardware acceleration to play.'
    throw error
  }
})()
R.toneMapping = P.get('tm') === 'agx' ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping
R.toneMappingExposure = +(P.get('ex') || 1.22)
R.info.autoReset = true
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .07, 6000), sway = { value: new THREE.Vector3() }; cam.rotation.order = 'YXZ';
const noise = (() => { const n = 256, d = new Uint8Array(n * n * 4); let s = 7; for (let i = 0; i < d.length; i++) { s = Math.imul(s, 1103515245) + 12345 | 0; d[i] = (s >>> 16) & 255 } const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t })(), film = new Film(R, small, noise), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, hand = new Hand(calm);
const canvasTex = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return [c.getContext('2d'), t] }, [sx, screenT] = canvasTex(1024, 276), [lx, ledT] = canvasTex(512, 80);
loading('Loading route')
const route = await readJSON('world/route.json').catch(error=>{
  failLoading(error)
  throw error
})
const ctx = { small, quality:q, sway, dream:{value:new THREE.Vector4()}, outage:{value:new THREE.Vector2()}, tunnel:{value:new THREE.Vector4()}, pend: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0,0,0,0)) }, noise, screen: screenT, led: ledT, msaa: film.rt.samples > 0, lit: { value: new Float32Array((small ? 2 : 3) + 2).fill(1) }, pass: { value: new THREE.Vector2(99, 0) }, sync: { value: 0 }, dim: { value: 1 }, hk: { value: 1 }, gl: { value: .75 }, ra: { value: null }, rb: { value: null }, rm: { value: [new THREE.Matrix4(), new THREE.Matrix4()] }, ron: { value: new THREE.Vector2() }, wl: { value: new THREE.Vector2() }, fog: { value: new THREE.Vector2() }, sh: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, bl: { value: new THREE.Vector4() }, ev: { value: Array.from({ length: (small ? 2 : 3) + 2 }, () => new THREE.Vector4()) }, hit: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) } }, ride = new Ride(route), ST = route.stations.map(s => s[0]), snd = new Sound(), view = DARK ? { g: new THREE.Group(), sky: null, frame: () => ({ tx: 0, ty: 1 }), update() { }, peek() { }, fill() { }, prime: async () => { }, load: async () => { } } : new (await import('./world.js')).World(scene, ride, small), folk = new People(scene, ctx), rake = new Train(view, ride, small, P.has('still')); if (P.has('car')) { rake.k = +P.get('car'); rake.move() }
// ---------- the information screen: live clock, route progress, travel tips
let paint = -1, panelTick = -1
const NT = () => night?.on ? night : null
function screens(t, trainVisible) {
  const k = Math.floor(t * 12), panel = Math.floor(t * 2)
  if (trainVisible ? k === paint : panel === panelTick) return
  const N = NT(), V = N || (night?.after ? night : null)
  const d = N ? N.clock : new Date()
  const [title, value] = N ? N.text : [ride.wait > 0 ? 'Now at' : 'Next stop', ride.next]
  const destination = V ? 'Rangkasbitung' : 'Tanah Abang'
  const train = V ? 'KA 1804' : 'Commuter Line'
  if (trainVisible) {
    paint = k
    const i0 = Math.max(0, Math.min(ride.i - 1, ST.length - 5))
    const labels = V ? STOPS.map(a => a[0]) : ST.slice(i0, i0 + 5)
    const progress = N ? N.progress ?? (N.home || !N.pre ? 4 : Math.min(4, N.hop + (N.stn?.in && !N.stn.go ? 0 : .5))) : ride.i - i0 + ride.part
    const led = N ? N.led : 'TO ' + destination.toUpperCase() + '    NEXT ' + ride.next.toUpperCase() + '    '
    if (drawDisplay(sx, lx, { emptyCount:N?.emptyCount, dream: ctx.dream.value, clock: d, title, value, labels, progress, destination, speed: Math.round(ride.v * 3.6), train, led, car: N?.num ?? rake.k + 1, time: t })) screenT.needsUpdate = true
    ledT.needsUpdate = true
  }
  if (panelTick === panel) return
  panelTick = panel
  if (N) { const s = stamp(d); if ($('#vhs').textContent !== s) $('#vhs').textContent = s }
  $('#dir').textContent = train + ' to ' + destination + ' · ' + (N?.label || 'Car ' + (rake.k + 1) + ' of ' + CARS)
  $('#next').textContent = title + ' ' + value
  if (cc.on) {
    $('#ts').textContent = two(d.getDate()) + '-' + two(d.getMonth() + 1) + '-' + d.getFullYear() + ' ' + DAY[d.getDay()] + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds())
    $('#ch').textContent = 'CAR ' + two(N?.num ?? rake.k + 1) + '  CAM ' + (cc.i + 1)
  }
}
let stamp; const pick = $('#pick'); { const d = new Date(); stamp = d => { const h = d.getHours(); if (COMMUTE) return h + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0') + '  WIB'; return `${h < 12 ? 'AM' : 'PM'} ${String(h % 12 || 12).padStart(2)}:${String(d.getMinutes()).padStart(2, '0')}\n${d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()} ${d.getDate()} ${d.getFullYear()}` }; $('#vhs').textContent = stamp(new Date(d.setHours(23, 36, 0))); if (DARK) $('#jump').remove() } ST.forEach((n, i) => pick.add(new Option(i ? n : n + ' (departure)', i))); const go2 = i => { ride.jump(i, +(P.get('back') || 420)); pick.value = i; paint = -1; view.prime().then(() => view.fill(true)) }; pick.add(new Option('Last train, 23:36', 'x')); pick.onchange = () => { if (pick.value === 'x') night?.begin(); else if (!night?.on) go2(+pick.value); pick.blur() }; if (P.has('st')) { ride.jump(+P.get('st'), +(P.get('back') || 420)); pick.value = P.get('st') }
ride.on = e => { if (e === 'stop' && (ride.i + 2 >= ST.length || night?.after && ride.next === 'Sudimara')) setTimeout(() => night?.begin(), 6000); if (e === 'soon') snd.say(nextStation(ride.next)); if (e === 'go') snd.chime() };
// ---------- looking and walking
const fatigue = new Fatigue(snd, calm)
const runHint = $('#runHint'), breath = $('#breath'), energy = $('#energy'), breathText = $('#breathText')
const controlsLocked = () => night?.puzzle || story?.locked || story?.done
function resetControls() {
  for(const key in keys)keys[key]=0
  controls.reset()
}
function showFatigue() {
  const hide = !!(night.wait || controlsLocked() || night.home)
  const { down, energy:level, winded } = fatigue
  controls.sync(night,!!controlsLocked(),down)
  const hideHint = hide || touch || winded || down || night.wade >= .7
  if (runHint.hidden !== hideHint) runHint.hidden = hideHint
  if (!hideHint) runHint.classList.toggle('held', !!(keys.ShiftLeft || keys.ShiftRight))
  const hidden = hide || (!winded && level >= 1)
  if (breath.hidden !== hidden) breath.hidden = hidden
  if (hidden) return
  const text = down ? 'Catching breath' : winded ? (level < .5 ? 'Recovering' : touch ? 'Release Run' : 'Release Shift') :
    level < .25 ? 'Slow down' : 'Stamina'
  if (breathText.textContent !== text) breathText.textContent = text
  breath.classList.toggle('low', level < .25 || winded)
  energy.style.transform = 'scaleX(' + level.toFixed(3) + ')'
}

const me = { x: 0, z: 8.15, yaw: 0, pit: -.05, ty: 0, tp: -.05, vx: 0, vz: 0, step: 0, eye: 1.52, fear: 0 }, keys = {}; const pc = P.get('cam'); if (pc) { const [x, y, z, a, b] = pc.split(',').map(Number); Object.assign(me, { x, eye: y, z, yaw: a, ty: a, pit: b, tp: b }) }
let zoom=1
function adjustZoom(value){
  zoom=THREE.MathUtils.clamp(value,.45,1.3)
  controls.zoomState(zoom)
}
function touchHelp(){
  $('#walkHint').textContent='Move with the left stick. Drag on the right to look. Hold Run to sprint.'
  $('#how').textContent='Use the stick to walk or swim. Hold Run to sprint. You can drag your thumb on Run to look around. Tap Turn to look behind you or Zoom for a closer look.'
}
const controls=bindControls({
  canvas:cv,camera:cam,me,locked:()=>!!(controlsLocked()||fatigue.down),
  canRun:()=>!night?.wait&&!night?.home,adjustZoom,
  activateTouch:COMMUTE?()=>{
    if(touch)return
    touch=true
    if(story)story.touch=true
    touchHelp()
  }:null
})
cv.addEventListener('wheel',e=>{
  if(controlsLocked())return
  e.preventDefault()
  adjustZoom(zoom*Math.exp(e.deltaY*.001))
},{passive:false})
addEventListener('orientationchange',resetControls)
screen.orientation?.addEventListener?.('change',resetControls)
// ---------- the carriage's own ceiling cameras
const CAMS = [[.24, 2.10, 9.35, .04, -.44], [-.24, 2.10, -9.35, Math.PI + .04, -.44], [-.62, 2.12, 2.75, -.16, -.56]], cc = { on: false, i: 0, k: 0, back: null }, DAY = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'], two = n => String(n).padStart(2, '0');
function cctv(on) { if (COMMUTE || on === cc.on) return; cc.on = on; if (on) { cc.back = { k: rake.k, x: me.x, z: me.z, ty: me.ty, tp: me.tp }; me.ty = me.yaw = me.tp = me.pit = 0 } else { const b = cc.back; Object.assign(me, { x: b.x, z: b.z, ty: b.ty, yaw: b.ty, tp: b.tp, pit: b.tp, vx: 0, vz: 0 }); hop(b.k) } document.body.classList.toggle('cc', on); $('#eye').textContent = on ? 'Exit CCTV' : 'CCTV'; paint = -1; size() }
function hop(k) { if (k === rake.k) return; rake.k = k; rake.move(); rake.seat(); rake.key = '' }
function turn(d) { cc.i += d; if (cc.i >= CAMS.length) { cc.i = 0; hop((rake.k + 1) % CARS) } else if (cc.i < 0) { cc.i = CAMS.length - 1; hop((rake.k + CARS - 1) % CARS) } me.ty = me.yaw = me.tp = me.pit = 0; paint = -1 }
function overhead(dt) { const e = 1 - Math.exp(-dt * 6), c = CAMS[cc.i]; me.ty = THREE.MathUtils.clamp(me.ty, -.55, .55); me.tp = THREE.MathUtils.clamp(me.tp, -.35, .25); me.yaw += (me.ty - me.yaw) * e; me.pit += (me.tp - me.pit) * e; cam.position.set(c[0], c[1] + jolt * .0015, c[2]); cam.rotation.set(c[4] + me.pit + jolt * .0010, c[3] + me.yaw, 0) }
addEventListener('keydown', e => { if (!document.body.classList.contains('in') || controlsLocked() || e.target.closest?.('select,input,dialog')) return; if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return; keys[e.code] = 1; if (/Arrow|Space/.test(e.code)) e.preventDefault() }); addEventListener('keyup', e => keys[e.code] = 0); addEventListener('blur', resetControls);
const seatZ = [[-6.55, -3.1], [-1.72, 1.72], [3.1, 6.55], [7.85, 9.8], [-9.8, -7.85]];
const drive = {x:0,z:0,moving:false}
function walk(dt) {
  const {x:jx,y:jy}=controls.axis
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - jy
  const s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + jx
  const office=story && night.kind==='rooms'
  if (!fatigue.down) {
    if (keys.ArrowLeft || keys.KeyQ) me.ty += dt * 1.7
    if (keys.ArrowRight || keys.KeyE) me.ty -= dt * 1.7
  }
  // Undo only the automatic conversation framing. A deliberate look wins.
  if(story?.framedYaw!=null && (Math.abs(me.ty-story.framedYaw)>.012 || Math.abs(me.tp+.045)>.025 || Math.hypot(f,s)>.05)) {
    if(f>0 && night.kind==='shadow' && Math.abs(me.ty-story.framedYaw)<=.012) {
      const angle=(night.entry<0?0:Math.PI)-me.ty
      me.ty+=Math.atan2(Math.sin(angle),Math.cos(angle))
      if(calm) me.yaw=me.ty
    }
    story.framedYaw=null
  }
  walkDirection(drive,me.yaw,f,s,office)
  const sprint = !!(keys.ShiftLeft || keys.ShiftRight || controls.running)
  const water = Math.min(1, night?.wade || 0)
  const running = story ? fatigue.update(dt, drive.moving, sprint && !night.home, water) : sprint
  if (fatigue.down) {
    drive.x = drive.z = me.vx = me.vz = 0
    controls.reset()
  }
  const blinkSlow = story && !night.round && night.blinkAt != null && !night.woke
  const recoil = story && night.shock && (night.shock.t ?? night.age - night.shock.start) < .65 && !calm
  // Kai slows to locate the tapping pane. Looking and turning stay live.
  const listen = story && night.kind==='flood' && night.scareAge<4.15
  const v = (listen ? .32 : 1) * (blinkSlow ? .14 : recoil ? .48 : 1) * (running ? 2.28 : touch && story ? 1.72 : 1.52) * (1 - (night?.gift?.collected ? .34 : .48) * water)
  const k = 1 - Math.exp(-dt * 7)
  me.vx += (drive.x*v - me.vx)*k
  me.vz += (drive.z*v - me.vz)*k
  me.x += me.vx * dt
  // The exit recedes only when advancing into the emergency light.
  const stretch = story && night.kind === 'blackout' && me.vz*night.entry > 0 && night.inspected && !calm
  me.z += me.vz * dt * (stretch ? .36 : 1);
  if (story) night.constrainEntrance()
  if(story && night.complete) me.z=THREE.MathUtils.clamp(me.z,-9.42,9.42)
  // The doorway remains open. Only the small space occupied by the
  // passenger is solid, so walking down the aisle never stops Kai.
  if(story && night.walker) {
    const dx=me.x-night.walker.side,dz=me.z-night.walker.z
    if(Math.abs(dz)<.36) {
      const width=Math.sqrt(.36**2-dz**2)
      if(Math.abs(dx)<width) me.x=night.walker.side-Math.sign(night.walker.side)*width
    }
  }
  if(office){
    const along=me.z*night.entry
    me.z=night.entry*THREE.MathUtils.clamp(along,-10.03,6.66)
    if(along< -10.03 || along>6.66) me.vz=0
    me.x=0
  } else {
  for (const p of folk.list) { if (!p.on) continue; const dx = me.x - p.root.position.x, dz = me.z - p.root.position.z, r = p.m.stand ? .36 : 0, d = Math.hypot(dx, dz); if (r && d < r && d > 1e-4) { me.x += dx / d * (r - d); me.z += dz / d * (r - d) } }
  let lim = 1.08; for (const [a, b] of seatZ) if (me.z > a - .16 && me.z < b + .16) lim = Math.min(lim, .52); const az = Math.abs(me.z), e0 = Math.sign(me.z), open = rake.loop || rake.k + e0 >= 0 && rake.k + e0 < CARS; if (!pc || pc && window.__walk) { if (az > 8.6 && open && me.vz * e0 > .1) me.x *= Math.exp(-dt * 2.4); if (az > 9.42) { if (!open) me.z = e0 * 9.42; else if (Math.abs(me.x) > .32 && az < 9.6) me.z = e0 * 9.42; else lim = .24 } const atExit = story && !fatigue.down && night.home && night.car.doors.y > .96 && Math.abs(me.z - closestDoor(me.z)) < .38
    me.x = THREE.MathUtils.clamp(me.x, -lim, atExit ? 1.63 : lim); folk.avoid(me) } rake.cross(me, T); if (!night?.on && !night?.after && !cc.on && (rake.k === 0 && me.z < -6 || rake.k === CARS - 1 && me.z > 6)) night?.begin();
  }
  { const w = 15, z = .95; me.wy = (me.wy || 0) + ((me.ty - me.yaw) * w * w - 2 * z * w * (me.wy || 0)) * dt; me.wp = (me.wp || 0) + ((me.tp - me.pit) * w * w - 2 * z * w * (me.wp || 0)) * dt; me.yaw += me.wy * dt; me.pit += me.wp * dt } const sp = Math.hypot(me.vx, me.vz); me.step += sp * dt * 5.2;
  const phase = water > .62 ? me.step : (me.gaitPhase ?? me.step)
  const b = still ? 0 : 1, w = calm ? .3 : 1; hand.fear = me.fear; if (b) hand.move(dt, !!night?.on && !night.wait && night.lit[0] < .06, sp, phase, cam.fov / 62, ride.v / 23.5); me.fear = hand.fear; const sd = Math.sin(phase) * .012 * sp * w + hand.x; cam.position.set(me.x + sd * Math.cos(me.yaw) + sway.value.x * .10 * b, me.eye + (.5 - .5 * Math.cos(phase * 2 - .34 * Math.sin(phase * 2))) * .017 * sp * w + hand.y + jolt * .004, me.z - sd * Math.sin(me.yaw) + sway.value.y * .05); cam.rotation.set(me.pit + hand.pitch + jolt * .0022, me.yaw + hand.yaw, -sway.value.x * .10 * b - (me.wy || 0) * .005 * b * w + hand.roll + Math.sin(phase) * .0035 * sp * w)
  if (story && !calm && !still) react(cam,night,dt)
  if (story && night.floodExit && !calm && !still && !fatigue.down) {
    // Lift over the lip and settle on the opposite floor. The joint wraps
    // from +10.05 to -10.05 in the direction of travel.
    const f=night.floodExit, z=me.z*f.dir
    const step=f.crossed ? 1-THREE.MathUtils.smoothstep(z,-10.05,-9.38) :
      THREE.MathUtils.smoothstep(z,9.48,10.05)
    cam.position.y+=.049*step
    // Glance at the grate and the wet landing only if Kai is looking
    // straight ahead. Release immediately to deliberate mouse/touch aim.
    const {smoothstep}=THREE.MathUtils
    const glance=f.crossed ? 1-smoothstep(f.after,.21,1.33) : smoothstep(z,7.04,8.62)
    const forward=smoothstep(-Math.cos(me.yaw)*f.dir,.4,.91)
    const aim=1-smoothstep(Math.abs(me.tp-f.pitch),.02,.13)
    cam.rotation.x-=.029*step+.294*glance*forward*aim*(1-smoothstep(Math.abs(me.pit),.17,.51))
  }
  if (fatigue.down) {
    // Drop to one knee. Keep the lens above rising water, even at full depth.
    const t = fatigue.drop
    const low = calm ? me.eye - .30 : Math.max(.54, night.dr.level + .22)
    cam.position.y += (low - cam.position.y) * t
    if (!calm) {
      cam.rotation.x += (-.54 - cam.rotation.x) * t
      cam.rotation.z += (fatigue.falls % 2 ? -.13 : .13) * t
    }
  }
}
let T = 0, jolt = 0, jv = 0, lj = 0; const still = P.has('still');
/** the hand straps: four pendulums of slightly different length, and every strap hangs between two of them. Braking swings them forward, curves and rail joints sideways, and the ring follows its strap a little late */
const PW = [3.7, 4.05, 4.4, 4.8], pv = PW.map(() => [0, 0, 0, 0]), kick = [];
function straps(dt, k) {
  const n = Math.max(1, Math.ceil(dt / .009)), h = dt / n, t = T, lat = k * k * (Math.sin(t * .31) * .030 + Math.sin(t * .83 + 1.3) * .022 + Math.sin(t * 1.9 + .4) * .012), lon = -(ride.a || 0) * .102;
  for (let j = 0; j < 4; j++) { const p = ctx.pend.value[j], v = pv[j], w = PW[j], w2 = w * 1.9; for (const q of kick) if (!q.d[j] && t > q.t + j * .06) { q.d[j] = 1; v[0] += q.x * (1 - j * .13); v[1] += q.z * (.7 + j * .15) }
    for (let i = 0; i < n; i++) { const ax = (lat - p.x) * w * w - .17 * w * v[0], az = (lon - p.y) * w * w - .17 * w * v[1]; v[0] += ax * h; v[1] += az * h; p.x += v[0] * h; p.y += v[1] * h; v[2] += (-p.z * w2 * w2 - .30 * w2 * v[2] - ax * .55) * h; v[3] += (-p.w * w2 * w2 - .30 * w2 * v[3] - az * .55) * h; p.z += v[2] * h; p.w += v[3] * h } p.x = THREE.MathUtils.clamp(p.x, -.4, .4); p.y = THREE.MathUtils.clamp(p.y, -.4, .4) }
  while (kick.length && kick[0].t < t - 1) kick.shift()
}
function train(dt) { const k = ride.v / 23.5, s = sway.value; s.x = still ? 0 : (Math.sin(T * 1.27) * .5 + Math.sin(T * 2.13 + 1) * .3 + Math.sin(T * .43) * .5) * .075 * k; s.y = still ? 0 : -ride.a * .10 + Math.sin(T * 1.7) * .02 * k; s.z = T; const j = Math.floor(ride.x / 12.5); if (j !== lj) { lj = j; jv += k * 9; if (!still) kick.push({ t: T, x: (Math.random() - .5) * .16 * k, z: (Math.random() - .5) * .07 * k, d: [] }) } if (!still) straps(dt, k); jv += (-jolt * 700 - jv * 22) * dt; jolt = still ? 0 : THREE.MathUtils.clamp(jolt + jv * dt, -2, 2) }
let priorWidth=0,priorHeight=0,priorDpr=0,resizePending=false
function requestResize() { resizePending=true }
function size() {
  resizePending=false
  const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight)
  if(priorWidth!==w||priorHeight!==h||devicePixelRatio!==priorDpr){
    viewport(q,w,h,devicePixelRatio)
    priorWidth=w
    priorHeight=h
    priorDpr=devicePixelRatio
  }
  const pixelRatio=DARK ? Math.min(q.max,Math.sqrt(q.mp*1e6/(w*h))) :
    cc.on?Math.min(q.dpr,Math.max(.8,900/Math.min(w,h))):q.dpr
  if(cv.width!==Math.floor(w*pixelRatio)||cv.height!==Math.floor(h*pixelRatio)){
    R.setDrawingBufferSize(w,h,pixelRatio)
  }
  cam.aspect = w / h; cam.fov = cc.on ? THREE.MathUtils.clamp(2 * Math.atan(.86 / Math.min(1, Math.max(.62, cam.aspect * .8))) * 180 / Math.PI, 76, 100) * Math.min(1, zoom) : THREE.MathUtils.clamp(2 * Math.atan(Math.tan((COMMUTE ? 31.2 : 27.75) * Math.PI / 180) * Math.max(1, 1.25 / cam.aspect) ** .55) * 180 / Math.PI, 47, 78) * zoom; cam.updateProjectionMatrix() } addEventListener('resize', requestResize); size(); let lz = 1;
// ---------- frame: resolution follows the device so it stays smooth
let last = 0, ema = 16, held = 0, fr = 0; const fru = new THREE.Frustum(), pm = new THREE.Matrix4(), stat = { fatigue, q, ride, me, folk, R, view, go2, fps: 0, cam, scene, film, rake, ms: 0 };
if (import.meta.env.DEV || import.meta.env.MODE==='test' || PREVIEW || globalThis.__assets) window.__krl=stat
document.addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden) resetControls() })
const turnButton = $('#turn')
let inputPaused = false, lastPanel, lastPanelWidth, lastPanelHeight
function frame(now) {
  if (!document.hidden && (!run || story?.n.wait)) sampleCadence(q,now)
  requestAnimationFrame(frame)
  if (!shouldRender(now - last, cc.on || story?.n.wait)) return
  const raw = last ? now - last : 16.67; last = now; const dt = Math.min(.05, raw / 1000), routeDt = story ? Math.min(.25, raw / 1000) : dt; if (!run || document.hidden || story?.done || pause.active || story?.dialogue?.active && !story.dialogue.live && !story.dialogue.frame) return
  if (story && streamGate(stream.advance(night)))return
  T += dt; fr++; const c0 = performance.now(); if (!P.has('halt') && !night?.on) ride.step(dt); if(!story?.dialogue.active) night?.update(routeDt, T); train(dt)
  story?.update(routeDt)
  if(story) updateTape(night,story)

  if (story?.dialogue.active) {
    resetControls()
    me.vz=me.vx=0
    turnButton.disabled=true
    showFatigue()
    updateGuide(night,story)
    story.dialogue.frame=false
  }
  if (story && night.puzzle) {
    // Discard held keys and touches once at the modal boundary. Answering
    // must not move Kai straight through the gangway behind the puzzle.
    if (!inputPaused) {
      inputPaused = true
      resetControls()
      me.vx = me.vz = me.wy = me.wp = 0
      me.ty = me.yaw
      me.tp = me.pit
    }
    fatigue.update(routeDt,false,false)
  } else if (story?.locked) {
    cam.position.set(me.x, me.eye, me.z)
    cam.rotation.set(me.pit, me.yaw, 0)
    if(story.lookingAround) officeLook(cam,night)
    else if(story.exchange?.pocong || story.dialogue.active && story.dialogue.kind==='garpit') framePocong(night,cam,story.dialogue.active)
    else if(story.dialogue.active && !story.dialogue.conversation && !calm && !still) react(cam,night,0)
  } else if (cc.on) overhead(dt)
  else if (!story || !night.wait) {
    // Match the journey clock on slow devices. Keep each collision and
    // camera spring step at 50 ms or less, and stop at the first gangway.
    const steps = Math.ceil(routeDt / .05), car = rake.k
    for (let i = 0; i < steps; i++) {
      walk(routeDt / steps)
      if (rake.k !== car || night?.puzzle || story?.locked) break
    }
  }
  else { cam.position.set(me.x, me.eye, me.z); cam.rotation.set(me.pit, me.yaw, 0) }
  if (story) {
    if (!night.puzzle) inputPaused = false
    const blocked = !!(night.puzzle || fatigue.down)
    if (turnButton.disabled !== blocked) turnButton.disabled = blocked
    showFatigue()
    updateGuide(night,story)
    performVisitor(story,cam,dt)
    fearResponse(story,cam,routeDt,still || cc.on)
  }
  // Kai and the train are stationary underneath the puzzle. Keep the
  // story, keys, audio and clock live, reuse the last drawn 3D frame.
  if (!resizePending && night?.puzzle && story.panel.p && lastPanel===night.puzzle &&
      lastPanelWidth===cv.width && lastPanelHeight===cv.height) return
  lastPanel=night?.puzzle && story.panel.p
  lastPanelWidth=cv.width
  lastPanelHeight=cv.height
  if (story) {
    kaiBody(cam,night,routeDt)
    night.office?.update(cam,night)
  }
  // Changing the canvas dimensions clears WebGL's drawing buffer. Do it
  // only on a frame that will draw again before the browser presents it.
  if (resizePending || zoom !== lz) { lz = zoom; size() }
  if (!night?.on) { view.update(); hz?.update(dt, cam) }
  if (hz) hz.g.visible = !night?.on
  // Read the layer after the office cut so the first frame back in the
  // carriage already has the correct displays, exterior and reflections.
  const trainVisible = cam.layers.isEnabled(0)
  screens(T, trainVisible)
  snd.update(ride, me)
  if (trainVisible) D?.update(dt, T)
  cam.updateMatrixWorld()
  if (trainVisible) {
    night?.plat.present?.(cam)
    pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    fru.setFromProjectionMatrix(pm)
    if (night?.crowd?.present) poseCrowd(night, fru)
    rake.update(T, cam, fru, q.level)
    if (!night?.on && fr % 4 === 0) view.peek(cam, fru)
    folk.update(T, dt, cam, fru, q, fr)
    refl?.update(cam, fru, !!night?.on)
    night?.cctv(fr)
  }
  P.has('nofilm') ? R.render(scene, cam) : film.render(scene, cam, still, night?.on ? 0 : ride.v, cc.on ? 1 : 0, night?.fade ?? 1, night?.on ? night.vh : 0, dt, calm ? 0 : night?.on ? night.flick : .008, story ? night : null)
  stat.ms = stat.ms * .95 + (performance.now() - c0) * .05
  if (story?.n.wait) return
  ema+=(Math.min(100,raw)-ema)*.07
  stat.fps=1000/ema
  held+=dt
  if(DARK && !P.has('fix')){
    const previous=q.level
    const hold=story?.locked||night.puzzle||night.cut||night.crowd?.blink||night.age<.65
    if(tune(q,raw,hold)) {
      if(q.level!==previous) {
        refl?.setQuality(q.level)
        film.setLite(q.level==='low')
        ctx.msaa=film.rt.samples>0
      }
      requestResize()
    }
  } else if (held > 1.2 && T > 3 && !cc.on && !P.has('fix')) { if (ema > 21 && q.dpr > q.min) { q.dpr = Math.max(q.min, q.dpr * .88); held = 0; requestResize() } else if (ema < 17.4 && q.dpr < q.max && held > 7) { q.dpr = Math.min(q.max, q.dpr * 1.07); held = 0; requestResize() } }
}
// a graphics chip that gives up gets the light version instead of a frozen page
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); run = false; try {
  if (!lowMemory()) { sessionStorage.setItem('low', 1); location.reload(); return }
} catch { }
$('#start').inert = false; $('#start').classList.remove('off')
go.disabled = false
go.textContent = 'Graphics interrupted. Reload'
go.onclick = () => location.reload() });
let run = false, refl = null, D, hz, night = null, story = null; $('#how').textContent = touch ? 'Drag on the left to walk and on the right to look around.' : 'Drag to look, WASD to walk, scroll to zoom, C for CCTV.';
let titleMuted=false
const pause = new Pause({getStory:()=>story,snd,resetControls})
const credits = $('#artCredits')
$('#activityNote').hidden = !COMMUTE || location.protocol==='file:' || !!globalThis.__assets
$('#aboutButton').onclick = () => {
  credits.showModal()
  credits.querySelector('.creditsBody').scrollTop = 0
}
credits.onclick = event => {
  if(event.target!==credits) return
  const r=credits.getBoundingClientRect()
  if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) credits.close()
}
$('#helpButton').onclick = () => {
  const box = $('#help')
  box.hidden = !box.hidden
  $('#helpButton').setAttribute('aria-expanded', String(!box.hidden))
  if (!box.hidden) box.scrollIntoView({block:'nearest'})
}
if (COMMUTE) {
  if(touch)touchHelp()
  else $('#walkHint').textContent='Hold W to walk. Drag to look around. Press F to interact or Space to turn around.'
  loadRecordings()
  // Start the same continuous score on the title when autoplay is allowed.
  // The first trusted gesture resumes the same context in stricter browsers.
  if (!P.has('go')) {
    snd.start()
    snd.night(true)
    soundLabel()
  }
  document.body.classList.add('commute')
  initRankings()
  $('#warn').textContent = 'Headphones recommended · Blood, flooding, flashing lights and jump scares · AI voices'
  if (PREVIEW) {
    $('#premise').textContent = 'Scene preview. Start at Palmerah to play for a score.'
    $('#warn').textContent = 'Blood, flooding, flashing lights and jump scares · AI voices'
    $('#rute').hidden = true
  }
  if(!touch)$('#how').textContent='Move with WASD and drag to look around. Press Space to turn around or F to interact. Hold Shift to sprint. Let go before you run out of stamina.'
} else {
  $('#title').textContent = DARK ? 'Last train' : 'Commuter Line'
  $('#ka').textContent = DARK ? 'KA 1804 to Rangkasbitung' : 'To Tanah Abang'
  $('#premise').hidden = $('#rute').hidden = !DARK
  $('#warn').textContent = DARK ? 'Contains flashing lights and blood.' : ''
}
function far() { const tk = import.meta.env.VITE_CESIUM_ION_TOKEN; if (tk && !small && !P.has('nohz')) import('./horizon.js').then(m => { hz = stat.hz = new m.Horizon(scene, tk, view, ride); setInterval(() => { const c = hz.credit(); if (c) $('#osm').textContent = '© OpenStreetMap contributors · ' + c }, 4000) }).catch(e => console.warn('horizon', e)); }
/** the daylight half: scenery, light and faces arrive quietly during the night, so the ride can open at once */
let dawn = null; const rest = ms => new Promise(r => setTimeout(r, ms));
function morning(k) {
  if (!DARK) return k === 1 && night.set(0).catch(e => console.warn('morning', e)); night.dawn = false; dawn ||= Promise.all([night.set(0), view.load(route)]).then(() => { view.g.visible = view.sky.visible = !night.on });
  // building the city is heavy, so it waits for the dark carriage near the end
  return dawn.then(async () => { if (k < 2) return; ride.jump(ST.indexOf('Sudimara'), 900); await view.prime(); view.fill(true); view.g.visible = view.sky.visible = !night.on; await rest(60); await R.compileAsync(scene, cam); if (!hz) far(); night.dawn = true }).catch(e => { dawn = null; console.warn('morning', e) })
}
// The night scene is drawn to a linear target. Compiling against the
// screen first creates another program variant and blocks on the first draw.
async function warm() {
  const back=[], textures=new Set()
  const t=new THREE.WebGLRenderTarget(8,8,{type:film.rt.texture.type,samples:film.rt.samples})
  const texture=x=>{
    if(x?.isTexture && x.image && !x.isRenderTargetTexture && !x.isDepthTexture) textures.add(x)
  }
  scene.traverse(o=>{
    back.push([o,o.visible,o.frustumCulled,o.isInstancedMesh?o.count:-1])
    o.visible=true
    o.frustumCulled=false
    if(o.isInstancedMesh&&!o.count)o.count=1
    if(!o.material)return
    for(const mat of Array.isArray(o.material)?o.material:[o.material]){
      for(const k in mat)texture(mat[k])
      for(const k in mat.uniforms)texture(mat.uniforms[k].value)
    }
  })
  try {
    R.setRenderTarget(t)
    await R.compileAsync(scene,cam)
    let start=performance.now()
    for(const x of textures){
      R.initTexture(x)
      if(performance.now()-start>7){
        await rest(0)
        start=performance.now()
      }
    }
    await rest(0)
    R.render(scene,cam)
  } finally {
    R.setRenderTarget(null)
    for(const [o,v,f,c] of back){
      o.visible=v
      o.frustumCulled=f
      if(c>=0)o.count=c
    }
    t.dispose()
  }
}
// Upload texture atlases separately from the first frame of an encounter.
// A temporary scene keeps them out of culling and mirror passes until ready.
async function stageCast(visitor) {
  const group=new THREE.Scene()
  if(visitor) {
    await downloadScene(signal=>preparePresence(small,signal))
    warmPresence(night,group)
  } else await loadPocong(night,group)
  if(!group.children.length)throw Error("Cast unavailable")
  if(run){
    const maps=new Set()
    group.traverse(o=>{
      for(const u of Object.values(o.material?.uniforms||{}))
        if(u.value?.isTexture && !u.value.isRenderTargetTexture)maps.add(u.value)
    })
    for(const t of maps){
      await new Promise(requestAnimationFrame)
      R.initTexture(t)
    }
    await R.compileAsync(group,cam,scene)
  }
  scene.add(...group.children.slice())
}
const stream=new SceneStream([
  {kind:'shadow',ahead:n=>n.cleared===1 || (!n.cleared && n.age>1.5),prepare:()=>stageCast(true)},
  {kind:'blood',ahead:n=>n.cleared>=1 && n.cleared<4,prepare:()=>stageCast(false)},
  {kind:'rooms',ahead:n=>n.cleared>=3 && n.cleared<6,prepare:async()=>{
    const compact=small || tablet || q.level==='low' || !film.hdr
    const {prepareOffice}=await downloadScene(import('./office.js'))
    night.office=await prepareOffice(scene,R,compact,film.hdr,()=>night.puzzle || !run)
  }}
])
let gate
function streamGate(job) {
  if(!job) {
    if(gate) {
      gate.remove()
      gate=null
      resetControls()
      last=performance.now()
      cv.focus()
    }
    return false
  }
  if(!gate){
    resetControls()
    gate=document.createElement('div')
    gate.id='sceneGate'
    gate.setAttribute('role','status')
    const button=document.createElement('button')
    button.onclick=()=>stream.start(job)
    gate.append(button)
    document.body.append(gate)
  }
  const button=gate.firstChild
  if(button.disabled===!!job.error || !button.textContent) {
    button.disabled=!job.error
    button.textContent=job.error?'Couldn’t load this car · Retry':'Opening the door…'
    if(job.error)button.focus()
  }
  return true
}
async function boot() {
  loading('Loading train')
  loadRooms(); loadBlood()
  await ready; const [M, L] = await Promise.all([small ? 'scene_s.json' : 'scene.json', 'layout.json'].map(readJSON)), pr = { a: 0, b: 0, c: 0 }, tick = () => loading(`Loading ${Math.round((pr.a * .15 + pr.b * .45 + pr.c * .4) * 100)}%`); const ids = Object.keys(M.people).filter(i => CAST.includes(i) && (!COMMUTE || !GUESTS.includes(i)));
  const [cb, pb, env] = await Promise.all([bytes('car.bin', x => { if(x!=null)pr.a = x; tick() }), bytes(small ? 'people_s.bin' : 'people.bin', x => { if(x!=null)pr.b = x; tick() }), new HDRLoader().loadAsync(url(DARK ? 'env_n.hdr' : 'env.hdr')), DARK ? 0 : view.load(route)]); env.mapping = THREE.EquirectangularReflectionMapping; if (film.hdr) { const pg = new THREE.PMREMGenerator(R); scene.environment = pg.fromEquirectangular(env).texture; scene.environmentRotation.y = Math.PI / 2; pg.dispose() } env.dispose();
  folk.R = R; folk.fine = !small && !tablet; folk.night = DARK; folk.small = small; ctx.hk.value = DARK ? 1 : 1.7; if (!DARK) view.fill(true); const straps = await car(scene, cb, M.car, L, ctx, rake, DARK); let n = 0; const Q = ids.slice(); await Promise.all(Array.from({ length: small ? 1 : 2 }, async () => { while (Q.length) { const id = Q.shift(); await folk.add(id, M.people[id], pb, small, GUESTS.includes(id)); pr.c = ++n / ids.length; tick() } })); folk.list.sort((a, b) => a.id < b.id ? -1 : 1); rake.start(folk, L, straps); refl = stat.refl = new Mirror(scene, R, ctx, rake, folk, small || !film.hdr, film.rt.texture.type); refl.setQuality(q.level); night = stat.night = new (COMMUTE ? Commute : Director)({ ctx, car: straps, scene, R, rake, view, ride, snd, me, folk, dark: DARK, calm, morning }); if (COMMUTE) { night.fatigue = fatigue; night.preview = PREVIEW; story = stat.story = new Story(night,touch) } rake.onCross = e => night.cross(e); night.plat.cam = cam; if (DARK) { await night.load(); night.open(); if(COMMUTE) kaiBody(cam,night,0); } D = await dust(scene, small, ctx).catch(e => (console.warn('dust', e), null)); if (DARK) {
    loading('Preparing train')
    await rest(16)
    if(PREVIEW && night.kind!=='rooms') await stream.preview(night)
    await warm()
    if(PREVIEW && night.kind==='rooms') {
      loading('Preparing office')
      await stream.preview(night)
    }
  } else await R.compileAsync(scene,cam)
  clearTimeout(loadTimer)
  go.onclick=()=>enter()
  go.disabled = false; go.textContent = PREVIEW ? 'Enter preview' : 'Board train'; run = true; stat.ready = true; if (!DARK) far(); if (P.has('go')) enter(false) }
function enter(s = true) { $('#start').classList.add('off'); document.body.classList.add('in'); last = 0; $('#start').inert = true
  if(story)night.deviceHint=tablet?'tablet':q.profile.startsWith('mobile')?'phone':'desktop'
  if (s) {
    snd.start()
    if(titleMuted) snd.mix.music=0
    soundLabel()
  }
  else {
    snd.on = false
    $('#snd').textContent = 'Tap for sound'
    const unlock = e => {
      if (pause.active || e.target?.closest?.('#pauseButton') || snd.c || e.target === $('#snd') || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      $('#snd').onclick({target:$('#snd')})
    }
    for (const event of ['pointerdown','keydown','touchend']) addEventListener(event,unlock,{passive:true})
  }
  if (night?.pre) night.board(); cv.focus?.() } $('#eye').onclick = () => { cctv(!cc.on); cv.focus?.() }; $('#nxt').onclick = () => turn(1); addEventListener('keydown', e => { if (!document.body.classList.contains('in') || e.repeat) return; if (e.code === 'KeyC') cctv(!cc.on); if (cc.on && e.code === 'Escape') cctv(false); if (cc.on && e.code === 'ArrowRight') turn(1); if (cc.on && e.code === 'ArrowLeft') turn(-1) }); stat.cctv = cctv; stat.turn = turn; stat.cc = cc; $('#snd').onclick = e => {
  const unlocking = !snd.c
  if (unlocking) {
    snd.on = true
    snd.start()
    if (snd.ok && night?.on && !story?.done) {
      snd.night(true)
      night.resumeScene?.()
    }
  } else if (snd.on && snd.c.state !== 'running') snd.resume()
  else snd.toggle()
  if (snd.on) snd.testSound()
  soundLabel()
  if (unlocking && snd.ok && story && !night.preview && !night.round && !story.done && !night.woke) {
    story.index = 0
    story.until = 0
  }
};
function soundLabel() {
  const label = () => {
    if (!document.body.classList.contains('in')) {
      const playing=!titleMuted && snd.on && snd.c?.state==='running' && !!snd.mix.music
      $('#testAudio').textContent = playing ? 'Music on' : 'Play music'
      $('#testAudio').setAttribute('aria-pressed',String(!!playing))
    }
    $('#snd').textContent = !snd.on ? 'Sound off' : snd.c?.state === 'running' ? 'Sound on' : 'Tap for sound'
  }
  if (snd.c) snd.c.onstatechange = label
  label()
}
// WebKit can resume on pointerdown before the click. Toggle the state
// the player actually saw when pressing the control.
let musicPressed
$('#testAudio').onpointerdown = () => { musicPressed=$('#testAudio').getAttribute('aria-pressed')==='true' }
$('#testAudio').onclick = () => {
  const playing = musicPressed ?? ($('#testAudio').getAttribute('aria-pressed')==='true')
  musicPressed=undefined
  snd.start()
  if (!snd.dark) snd.night(true)
  if(!snd.c) return
  if(!snd.on) snd.toggle()
  if(!snd.mix.music) snd.setMix('music',80)
  snd.music.gain.setTargetAtTime(playing ? 0 : (snd.mix.music/80)**2,snd.now(),.05)
  titleMuted=playing
  soundLabel()
}
requestAnimationFrame(frame); boot().catch(failLoading)
