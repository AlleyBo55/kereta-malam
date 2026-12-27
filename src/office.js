import * as T from 'three'
import { downloadScene } from './scene-stream.js'
import { officeLight } from './office-light.js'
import { officeKit } from './office-kit.js'
import { addDesk, chair, setWardrobe } from './office-desks.js'
import { lounge } from './office-lounge.js'
import { meeting, entrance } from './office-meeting.js'
import { pantry } from './office-pantry.js'
import { wordmark, paint, plane } from './office-surfaces.js'
import { officeUniforms, signMaterial, glassMaterial, floorMaterial, cityMaterial } from './office-material.js'

const PI=Math.PI, ink=0x22292b, oak=0xba8154, chrome=0x99a3a1
export const OFFICE_LAYER=7
// Suspended fittings: x, z, length and direction. Warm ones hang by the exit
// and over the games corner.
const tubes=[[-2.62,6.5,3.4,0],[2.62,4.25,3.4,0],[-2.62,3,3.4,0],[-2.62,-.6,3.4,0],[4,-3.15,2.76,PI/2],[-3,-6.4,2.65,0],[-2.8,9.75,1.7,0]]
const warm=z=>z<-5||z>9

function plant(k,x,z,h){
  const g=k.group(x,0,z)
  g.rod(0,.01,0,0,.39,0,.216,0x8d8172,16)
  g.rod(0,.35,0,0,.4,0,.23,0xada496,16)
  g.rod(0,.39,0,0,.409,0,.207,0x30261c,16)
  for(let i=0;i<17;i++){
    const stem=g.group(0,.395,0,2.4*i)
    const y=h*(.32+.034*i)-.17, reach=.118+.079*(i%4)
    stem.rod(0,0,0,0,y,reach,.007,0x46502c,5)
    const leaf=stem.group(0,y,reach,0,-.05*(i+3))
    leaf.sphere(0,.006,.12,.075,.017,.207,[0x668042,0x477252,0x376443][i%3])
    leaf.rod(0,.023,-.076,0,.025,.263,.003,0x8c974c,4)
  }
}

function architecture(k){
  const shell=k.with({step:.16})
  shell.mat('concrete').box(0,3.58,1.85,12,.2,19,0x77756f)
  shell.box(0,1.76,11.38,12,3.6,.1,0x9aa39d)
  shell.box(5.99,1.76,1.85,.1,3.6,19,0xd6d2c6)
  for(const y of [.1,.99,3.28]) k.box(-5.89,y,1.85,.18,.093,19,ink)
  for(let i=0;i<=16;i++){
    const z=-7.64+i*1.185
    k.box(-5.89,1.76,z,.15,3.52,.067,ink)
    if(i%5===0) {
      k.box(-5.72,1.76,z,.42,3.52,.46,0xb4b7b0)
      shell.mat('concrete').box(0,3.37,z,11.92,.32,.33,0x7c7b75)
    }
  }
  // Exposed air return, pipework, cable ladders and suspended task lights.
  for(const x of [-4.82,1.36]){
    k.mat('duct').with({step:.16}).rod(x,3.06,-7.6,x,3.06,11.3,.217,0x9ba5a1,16)
    for(let z=-7.1;z<11;z+=1.1) k.rod(x,3.06,z,x,3.06,z+.033,.229,0x505352,16)
  }
  for(const x of [-.96,-.86,4.33,4.52])k.rod(x,3.15,-7.6,x,3.15,11.3,.038,x<0?0x984332:ink)
  for(const x of [-1.49,-1.92])k.box(x,3,1.85,.049,.082,19,ink)
  for(let z=-7;z<11;z+=.29)k.box(-1.7,3,z,.42,.03,.04,ink)
  // Skirting, a ceiling full of access points, sprinklers, speakers and the
  // camera that watches the way out.
  k.box(5.92,.06,1.85,.05,.12,19,ink)
  for(const [x,z] of [[-2.6,4.75],[2.7,1.4],[-2.4,-2.6]]) {
    k.rod(x,2.96,z,x,3.48,z,.012,chrome)
    k.rod(x,2.925,z,x,2.96,z,.125,0xe3e5df,20)
    k.box(x+.06,2.922,z,.014,.006,.014,-0x46d6a0)
  }
  k.rod(.72,3.3,-7.6,.72,3.3,11.3,.024,0xa33c2e)
  for(let z=-6;z<11;z+=2.35) {
    k.rod(.72,3.3,z,.72,3.13,z,.012,0xa33c2e)
    k.rod(.72,3.115,z,.72,3.13,z,.034,chrome,10)
  }
  k.box(.72,3.05,-6.5,.12,.05,.12,0xd9dbd5)
  k.soft(.72,3.01,-6.5,.062,.055,.062,0x12181b)
  k.sphere(.755,2.985,-6.45,.007,.007,.007,-0xff3a28)
  for(const [x,z,l,ang] of tubes) {
    const light=k.group(x,2.57,z,ang)
    for(const s of [-1,1]) light.box(s*l*.4,.47,0,.012,.94,.012,ink)
    light.box(0,0,0,l,.105,.124,ink)
    light.with({power:warm(z)?34:42}).box(0,-.054,0,l-.046,.018,.108,warm(z)?-0xffc07a:-0xe2f1f2)
  }
}

// The exposed services run between the slab and the suspended luminaires.
// One additional rigid batch keeps the original vertex-lighting indices intact.
function services({k:batch,finish}) {
  const k=batch.with({step:2})
  const steel=k.mat('brushed'), painted=k.mat('powder'), jacket=k.mat('rubber')
  for(const x of [-4.82,1.36]){
    // Saddle outlets face the aisle. Seat the neck through the curved duct
    // wall and inset the dark throat behind six pitched damper blades.
    for(const z of [-3.25,.05,3.35,6.65,9.95]){
      const g=k.group(x,3.06,z,0,0,x>0?-.54:.54)
      const frame=g.mat('powder')
      frame.box(0,-.213,0,.236,.086,.600,0x535b5c)
      frame.box(0,-.256,0,.266,.022,.638,0xabb3b0)
      g.box(0,-.268,0,.213,.008,.590,0x111819)
      for(let i=0;i<6;i++)frame.box((i-2.5)*.034,-.278,0,.009,.027,.585,0x929a99,0,0,.46)
      if(!k.small)for(const side of [-1,1]) {
        frame.box(0,-.280,.104*side,.214,.024,.009,0xb0bab8)
        for(const edge of [-1,1])g.rod(edge*.117,-.266,side*.303,edge*.117,-.271,side*.303,.004,chrome,6)
      }
    }
    for(let i=1;i<17;i+=3){
      const z=-7.1+1.1*i+.0165
      painted.box(x,2.815,z,.594,.035,.042,0x656c6b)
      for(const s of [-1,1]){
        const u=x+s*.259
        steel.rod(u,2.783,z,u,3.48,z,.007,0x707a7a,6)
        painted.box(u,3.466,z,.086,.031,.067,ink)
        if(!k.small)steel.rod(u,2.782,z,u,2.799,z,.014,0x7c8888,6)
      }
    }
  }
  // Tied cable runs resting on the ladder rungs. A flexible drop feeds
  // each of the three pendants closest to the tray.
  for(const [x,r,color] of [[-1.81,.023,0x353739],[-1.763,.019,0x596d74],[-1.71,.022,0x2b3335],[-1.61,.017,0x764d38]]){
    jacket.rod(x,3.015+r,-7.61,x,3.015+r,11.34,r,color,8)
  }
  for(let i=1;i<62;i+=9){
    const z=-7+i*.29
    painted.box(-1.705,2.946,z,.52,.027,.038,0x454b4c)
    for(const x of [-1.92,-1.49])steel.rod(x,2.92,z,x,3.48,z,.006,0x818c8c,6)
    jacket.box(-1.708,3.06,z,.271,.01,.026,ink)
  }
  for(const z of [6.5,3,-.6]){
    painted.box(-1.472,3.006,z,.12,.106,.18,0x585957)
    jacket.tube([[-1.47,2.96,z],[-1.47,2.88,z+.027],[-1.40,2.745,z+.062],[-1.335,2.68,z],[-1.335,2.62,z]],.008,0x242628,6,2)
    painted.box(-1.335,2.625,z,.054,.028,.06,0x727878)
  }
  // Diffuse ceiling bounce in the two existing circuits. The new metals
  // still receive the room probes and actual line-light highlights.
  const {shadeA,shadeB}=finish()
  shadeA.fill(52)
  shadeB.fill(14)
}

// Low cupboards under the windows: files, a printer and whatever nobody has
// taken home yet.
function storage(k) {
  for(const z of [4.75,1.2]) {
    const g=k.group(-5.36,0,z,PI/2)
    g.box(0,.36,0,1.7,.64,.42,0xc9c5b8)
    g.box(0,.02,0,1.64,.04,.36,ink)
    g.box(0,.695,0,1.74,.03,.45,oak)
    for(const x of [-.57,0,.57]) {
      g.box(x,.36,.213,.55,.6,.012,0xdcd9ce)
      g.box(x+.2,.57,.222,.1,.012,.012,ink)
    }
  }
  const p=k.group(-5.36,.71,4.6,PI/2)
  p.shade(0,.003,0,.72,.6,.6)
  p.box(0,.13,0,.5,.26,.4,0xd7d9d5)
  p.box(0,.285,-.02,.48,.05,.36,0x3a4348)
  p.box(0,.09,.21,.4,.025,.1,0x2a3236)
  p.box(0,.107,.235,.23,.006,.16,0xf0efe8)
  p.box(-.13,.325,.12,.16,.012,.07,-0x5d9db0,.35)
  p.box(.2,.24,.204,.012,.012,.004,-0x55e29a)
  // Lever files and books, some of them leaning.
  const row=(g,x,n,lean)=>{
    for(let i=0;i<n;i++){
      const h=.23+.05*((i*7)%3)/2,w=.034+.012*(i%3),c=[0x2f5a62,0xc3623c,0xd9b35a,0x3a4348,0xe4ded0,0x5f7d75][(i*5+n)%6]
      g.box(x+i*.05,h/2,0,w,h,.2,c,0,0,i===n-1?lean:0)
      g.box(x+i*.05,h*.62,.101,w*.62,h*.2,.003,0xefe9d9,0,0,i===n-1?lean:0)
    }
  }
  row(k.group(-5.36,.71,1.55,PI/2),-.2,9,.2)
  const tray=k.group(-5.36,.71,.72,PI/2)
  tray.shade(0,.003,0,.5,.44,.5)
  for(let i=0;i<3;i++){
    tray.box(0,.012+i*.07,0,.3,.006,.24,ink)
    tray.box(.01,.024+i*.07,.01,.22,.016,.2,0xe9e6da)
    for(const s of [-1,1])tray.box(s*.15,.035+i*.07,0,.006,.07,.24,ink)
  }
  const pot=k.group(-5.36,.71,5.35,.4)
  pot.shade(0,.003,0,.36,.36,.6)
  pot.rod(0,0,0,0,.14,0,.085,0xc46f4a,14)
  for(let i=0;i<11;i++) pot.group(0,.13,0,i*2.4,.35+.09*(i%4)).box(0,.12,0,.035,.26,.007,i%2?0x5d8c4d:0x86a75c)
}

function exitWall(k,root,rnd,look) {
  const shell=k.with({step:.16})
  for(const s of [-1,1]) {
    shell.box(s*3.42,1.74,-7.7,5.25,3.52,.11,0x5f7d75)
    k.box(s*.81,1.18,-7.52,.098,2.36,.28,ink)
    k.box(s*.76,1.18,-7.38,.023,2.36,.025,chrome)
    k.box(s*3.4,.075,-7.55,5.13,.15,.095,ink)
  }
  k.box(0,2.95,-7.65,1.64,1.26,.12,0x5f7d75)
  k.with({power:1.5,standby:true}).box(0,1.18,-7.77,1.71,2.36,.09,-0xcaeff1)
  k.box(0,2.38,-7.5,1.75,.165,.315,ink)
  k.box(0,.009,-7.45,1.62,.018,.32,chrome)
  k.box(0,2.63,-7.508,.99,.307,.11,ink)
  const exit=paint(640,176,c=>{
    c.fillStyle='#007556'; c.fillRect(0,0,640,176)
    c.fillStyle='#e3ffe1'; c.font='bold 107px Arial'
    c.fillText('KELUAR',176,127)
    c.strokeStyle=c.fillStyle;c.lineWidth=16
    c.beginPath();c.moveTo(87,146);c.lineTo(87,32);c.moveTo(32,92);c.lineTo(87,32);c.lineTo(142,92);c.stroke()
  })
  plane(root,0,2.63,-7.45,.94,.26,look.sign(exit,{lit:2.4}))
  // Timber fins, a backlit wordmark, employee badge reader and a long planter.
  for(let i=0;i<43;i++) k.box(-1.1-.11*i,1.76,-7.59,.066,3.52,.134,oak)
  plane(root,-3.08,1.72,-7.503,2.88,.72,look.sign(wordmark(),{lit:1.5,cut:true}))
  k.box(-3.22,.25,-7.24,3.56,.5,.48,0x656462)
  for(let j=0;j<58;j++){
    const leaf=k.group(-4.9+3.32*rnd(),.47,-7.32+.25*rnd(),rnd()*6,.24+rnd()*.7)
    leaf.sphere(0,.17,0,.053,.233,.037,j%2?0x70a355:0x477455)
  }
  k.box(-1.03,1.26,-7.43,.155,.28,.086,ink)
  k.box(-1.03,1.342,-7.382,.087,.014,.009,-0x7affaf)
  // Frosted film on glass: the lift lobby behind it is only soft light.
  const scale=k.small?.5:1
  const frosted=side=>paint(512*scale,1490*scale,c=>{
    const w=512,h=1490
    c.scale(scale,scale)
    c.fillStyle='#51605f'; c.fillRect(0,0,w,h)
    c.save()
    c.filter='blur('+30*scale+'px)'
    // Seen straight through both leaves, so each draws half of the lobby.
    c.translate(side<0?0:-w,0)
    const g=c.createLinearGradient(0,0,0,h)
    g.addColorStop(0,'#aebfba'); g.addColorStop(.16,'#8a9d99'); g.addColorStop(.62,'#6d7f7b'); g.addColorStop(.68,'#3d4a49'); g.addColorStop(1,'#586663')
    c.fillStyle=g; c.fillRect(-60,-60,w*2+120,h+120)
    c.fillStyle='#fbfff4'
    for(const [x,y,u,t] of [[250,70,524,34],[330,172,364,20],[392,236,240,12]]) c.fillRect(x,y,u,t)
    c.fillStyle='#c4a67c'; c.fillRect(70,330,200,650)
    c.fillStyle='#9fadab'; c.fillRect(430,420,170,570)
    c.fillStyle='#46514f'; c.fillRect(508,420,12,570)
    c.fillStyle='#35403b'; c.fillRect(800,640,120,360)
    c.fillStyle='#4c6a4e'; c.beginPath(); c.ellipse(860,600,120,150,0,0,7); c.fill()
    c.fillStyle='#e8f1e8'; c.globalAlpha=.42; c.fillRect(300,1090,424,260)
    c.restore()
    // Clear lines cut from the film, and a speckle finer than the eye.
    c.fillStyle='#1d2726'; c.globalAlpha=.5
    for(let i=0;i<7;i++) c.fillRect(0,690+i*15,w,2+i*.8)
    c.globalAlpha=.05
    for(let i=0;i<26000;i++){c.fillStyle=i%2?'#fff':'#000';c.fillRect(rnd()*w,rnd()*h,1.5,1.5)}
  })
  const label=paint(256,96,c=>{
    c.fillStyle='#e9ece6'; c.fillRect(0,0,256,96)
    c.fillStyle='#1c2426'; c.font='bold 40px Arial'; c.textAlign='center'
    c.fillText('DORONG',128,46); c.font='24px Arial'; c.fillText('PUSH',128,78)
  })
  const note=look.sign(label,{})
  // Head closer and floor springs carry two 12 mm glass leaves.
  k.box(0,2.345,-7.44,1.60,.060,.090,0xaab3b4)
  for(const s of [-1,1]) k.plate(s*.70,.0195,-7.52,.16,.07,.003,.006,0xaab3b4,-PI/2)
  return [-1,1].map(s=>{
    const obj=new T.Group()
    root.add(obj)
    plane(obj,0,1.163,0,.780,2.270,look.sign(frosted(s),{lit:.80,rough:.22}))
    plane(obj,-s*.150,1.32,.0095,.112,.042,note)
    const {k,finish}=look.kit(obj)
    const g=k.group(0,0,.010), steel=g.mat('brushed'), shine=g.mat('chrome')
    // Patch rails top and bottom, polished edges, a brush seal between.
    steel.box(0,.062,0,.788,.118,.040,0x99a9a1)
    steel.box(0,2.276,0,.788,.062,.040,0x99a9a1)
    for(const e of [-1,1]) g.box(e*.392,1.170,-.004,.005,2.12,.012,0x6f8f88)
    g.box(-s*.3965,1.17,-.004,.004,2.30,.010,0x15191b)
    // Full-height tubular pulls on standoffs.
    shine.rod(-s*.300,.52,.078,-s*.300,1.86,.078,.0160,0x99a3a1,24)
    for(const y of [.66,1.72]) {
      shine.rod(-s*.300,y,.006,-s*.300,y,.078,.0095,0x99a3a1,16)
      shine.rod(-s*.300,y,.004,-s*.300,y,.011,.0200,0x99a3a1,24)
    }
    // Lock in the bottom rail.
    steel.rod(-s*.300,.062,.018,-s*.300,.062,.0265,.0145,0xb4bcbf,20)
    g.box(-s*.300,.062,.0270,.0025,.0100,.0008,ink)
    const {material}=finish()
    material.uniforms.place.value.set(s*.397,0,-7.53,0)
    return obj
  })
}

// The city outside: a photograph on a wide arc, far enough away to hold still
// while Kai walks. Its horizon sits at eye level.
function city(root,photo) {
  const wide=84*PI/180, r=300, tall=r*wide/1.5
  const g=new T.CylinderGeometry(r,r,tall,48,1,true,PI*1.5-wide,wide*2)
  const uv=g.attributes.uv
  for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)*2-.5)
  // Past its own edges the photo carries on as a mirror image.
  photo.wrapS=T.MirroredRepeatWrapping
  photo.needsUpdate=true
  const obj=new T.Mesh(g,cityMaterial(photo))
  obj.position.set(0,1.5+tall*.075,1.85)
  root.add(obj)
}

// Give the foreground game a chance to paint between work batches.
const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
export async function prepareOffice(scene,R,small,hdr,canBuild) {
  const staging=new T.Scene()
  const light=await downloadScene(signal=>officeLight(small,signal))
  const studio=await createOffice(staging,small,light,hdr,canBuild)
  await studio.capture(R)
  scene.add(studio.root)
  return studio
}

// light: the traced light from tools/office, and the photograph.
export async function createOffice(scene,small,light,hdr=true,canBuild=()=>true){
  // Build in the original vertex order for the baked lighting, but let
  // the menu paint and handle input between groups of furnishings.
  let sliceStart=performance.now()
  async function yieldBuild() {
    if(performance.now()-sliceStart<(canBuild()?8:3))return
    if(!canBuild())await nextFrame()
    else if(globalThis.scheduler?.yield)await globalThis.scheduler.yield()
    else await new Promise(resolve=>setTimeout(resolve,0))
    sliceStart=performance.now()
  }
  const root=new T.Group()
  root.name='Pulang / product studio'
  setWardrobe(light.cloth)
  root.visible=false
  scene.add(root)
  let seed=2336
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const shared=officeUniforms(light)
  const lamp=(x,y,z,r,dir,half,c,power)=>{
    const tone=new T.Color(c)
    shared.lampAt.value.push(new T.Vector4(x,y,z,r))
    shared.lampAxis.value.push(new T.Vector4(dir[0],0,dir[1],half))
    // Radiance times the width it shows, spread along the tube.
    const area=half?2*half*2*r:PI*r*r
    shared.lampTone.value.push(new T.Vector3(tone.r,tone.g,tone.b).multiplyScalar(power*area))
  }
  for(const [x,z,l,a] of tubes) lamp(x,2.51,z,.045,[Math.cos(a),-Math.sin(a)],l/2-.03,warm(z)?0xffc07a:0xe2f1f2,warm(z)?34:42)
  lamp(-2.04,1.12,-4.15,.045,[1,0],0,0xffc773,46)
  const lamps=shared.lampAt.value.length
  const look={
    glass:glassMaterial(shared,{small}),
    sign:(map,o)=>signMaterial(shared,map,{lamps,small,...o}),
    kit:group=>officeKit(group,small,shared,{lamps,fixed:true})
  }
  const {k,finish}=officeKit(root,small,shared,{lamps})
  plane(root,0,0,1.85,12,19,floorMaterial(shared,lamps,small),0,-PI/2)
  city(root,light.photo)
  plane(root,-5.965,1.76,1.85,19,3.5,glassMaterial(shared,{rain:true,small}),PI/2)
  architecture(k)
  lounge(k,root,look)
  await yieldBuild()
  meeting(k,root,rnd,look)
  await yieldBuild()
  pantry(k,root,look.glass)
  await yieldBuild()
  storage(k)
  entrance(k)
  const leaves=exitWall(k,root,rnd,look)
  await yieldBuild()
  // Bench rows of four, back to back over a shared power rail. The seat by
  // the aisle carries the screen Kai passes at arm's length.
  // Screens: 0 Figma, 1 VS Code, 2 Stack Overflow, 3 Jira, 4 Slack, 5 live.
  let v=0
  for(const [side,z,seats] of [
    [-1,6.5,[['imac',0],['dual',3,4],['dual',4,0],['imac',0]]],
    [1,4.25,[['dual',1,4],['imac',2],['dual',5,1],['dual',1,2]]],
    [-1,3,[['imac',3],['dual',4,0],['dual',5,3],['macbook',4]]],
    [-1,-.6,[['dual',2,1],['imac',1],['macbook',5],['dual',1,4]]]
  ]){
    const x=side*2.62, island=k.group(x,0,z)
    island.box(0,.783,0,3.22,.071,.13,ink)
    for(const s of [-1,1]){
      island.box(s*.8,.818,0,.41,.063,.105,chrome)
      for(let i=-1;i<=1;i++)island.box(s*.8+.116*i,.852,0,.072,.005,.068,ink)
    }
    for(const [i,[kind,screen,second]] of seats.entries()) {
      const back=i>1, u=(i%2?side:-side)*.805, d=back?-1:1
      addDesk(island.group(u,0,d*.396,back?PI:0),kind,screen,v++,{sharedBack:back,second})
      await yieldBuild()
    }
  }
  // Kai's design station faces across the aisle towards the review room.
  const design=k.group(-1.79,0,-4.19,.75)
  addDesk(design,'macbook',0,4,{seat:false,personal:true})
  // The lamp Kai told his sister he had taken to work.
  design.rod(-.55,.75,-.25,-.55,.775,-.25,.105,ink,14)
  design.rod(-.55,.77,-.25,-.646,1.07,-.21,.011,ink)
  design.rod(-.646,1.07,-.21,-.41,1.26,-.176,.014,ink)
  design.sphere(-.646,1.07,-.21,.024,.024,.024,chrome)
  design.rod(-.41,1.26,-.176,-.36,1.15,-.14,.074,0xaf6334,16)
  design.with({power:46}).sphere(-.36,1.15,-.14,.047,.04,.047,-0xffc773)
  const seat=new T.Group()
  root.add(seat)
  const movable=look.kit(seat)
  chair(movable.k,0)
  const chairBuilt=movable.finish(light.chair), rolling=chairBuilt.material.uniforms
  // The light under the seat moves with it.
  const contact=new T.Mesh(new T.PlaneGeometry(1.1,1.1),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,blending:T.CustomBlending,
    vertexShader:'varying vec2 U; void main(){ U=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:'varying vec2 U; void main(){ float d=max(0.,1.-dot(U,U)); gl_FragColor=vec4(0.,0.,0.,.62*d*d); }'
  }))
  contact.position.y=.004
  contact.rotation.x=-PI/2
  seat.add(contact)
  let movedAt
  for(const a of [[-5.25,2.95,1.5],[1.42,1.62,1.36],[-4.82,-4.24,1.81],[5.35,6.12,1.6],[-5.2,7.9,1.89]])plant(k,...a)
  await yieldBuild()
  const built=finish(light.vertex)
  await yieldBuild()
  services(look.kit(root))
  root.traverse(obj=>obj.layers.set(OFFICE_LAYER))
  function show(cam,on){
    root.visible=on
    if(on){cam.layers.disable(0);cam.layers.enable(OFFICE_LAYER)}
    else {cam.layers.disable(OFFICE_LAYER);cam.layers.enable(0)}
  }
  // What polished things reflect: three views down the aisle, taken once.
  const probes=[7.4,1.4,-4.6].map((z,i)=>{
    const t=new T.WebGLCubeRenderTarget(small?64:192,{type:hdr?T.HalfFloatType:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
    return [z,t]
  })
  const inverse=new T.Matrix4(), eye=new T.Vector3(), throw_=new T.Vector2()
  function place(cam) {
    root.updateMatrixWorld()
    inverse.copy(root.matrixWorld).invert()
    shared.suite.value.copy(inverse)
    shared.eye.value.copy(cam.getWorldPosition(eye)).applyMatrix4(inverse)
  }
  async function capture(R) {
    // One bounce sampled at three positions. Draw individual cube faces on
    // separate frames. Never leave the live renderer pointing at a probe.
    const rig=new T.CubeCamera(.05,900,probes[0][1])
    rig.coordinateSystem=R.coordinateSystem
    rig.updateCoordinateSystem()
    rig.children.forEach(c=>c.layers.set(OFFICE_LAYER))
    root.visible=true
    pose(0,-1.326,-3.69,.75)
    shared.probed.value=0
    const renderTo=(target,face,render)=>{
      const prev=R.getRenderTarget(), side=R.getActiveCubeFace(), level=R.getActiveMipmapLevel()
      try {
        R.setRenderTarget(target,face)
        return render()
      } finally { R.setRenderTarget(prev,side,level) }
    }
    try {
      await renderTo(probes[0][1],0,()=>R.compileAsync(scene,rig.children[0]))
      const textures=new Set()
      root.traverse(o=>{
        for(const u of Object.values(o.material?.uniforms||{}))
          if(u.value?.isTexture && !u.value.isRenderTargetTexture)textures.add(u.value)
      })
      for(const texture of textures){
        await nextFrame()
        R.initTexture(texture)
      }
      for(const [z,target] of probes){
        rig.position.set(0,1.45,z)
        rig.updateMatrixWorld(true)
        place(rig)
        for(let face=0;face<6;face++){
          await nextFrame()
          target.texture.mipmapsAutoUpdate=face===5
          renderTo(target,face,()=>R.render(scene,rig.children[face]))
        }
      }
      probes.forEach(([,t],i)=>{shared['probe'+i].value=t.texture})
      shared.probed.value=1
      shared.clip.value=2.6
    } finally { root.visible=false }
  }
  function pose(open,x,z,turn) {
    seat.position.set(x,0,z)
    seat.rotation.y=turn
    rolling.place.value.set(x,0,z,0)
    rolling.turn.value.setFromMatrix4(inverse.makeRotationY(turn))
    leaves.forEach((door,i)=>door.position.set((i?1:-1)*(.397+.82*open),0,-7.53))
  }
  return {
    root, capture, built, chairBuilt, shared,
    // Which way, in the world, the ceiling lights throw a shadow from here.
    away(x,z) {
      const flip=Math.cos(root.rotation.y), X=x*flip, Z=z*flip
      let u=0,v=0,sum=0
      for(const [a,b,l,turn] of tubes) {
        const half=l/2,c=Math.cos(turn),s=-Math.sin(turn)
        const k=T.MathUtils.clamp((X-a)*c+(Z-b)*s,-half,half),dx=X-a-k*c,dz=Z-b-k*s
        const w=1/(1.5+dx*dx+dz*dz)**2
        u+=dx*w; v+=dz*w; sum+=w
      }
      return throw_.set(u/sum*flip,v/sum*flip).clampLength(0,1)
    },
    // How strongly the camera throws things out of focus in here.
    get lens(){return root.visible?.85:0},
    update(cam,n) {
      const exit=n.officeExit
      // Keep the carriage behind the clock until its last digit is accepted.
      const active=n.kind==='rooms'&&!n.puzzle || !!exit&&!exit.crossed
      if(active!==root.visible) show(cam,active)
      if(!active) return
      root.rotation.y=n.entry<0?0:PI
      // One empty chair rolls out once. Its wheels stop short of the aisle.
      if(!n.wait&&!n.puzzle&&n.me.z*n.entry>-.8&&movedAt==null){
        movedAt=n.age
        n.snd.roomSound('chair',-.6)
      }
      const since=exit||n.calm?2:movedAt==null?0:n.age-movedAt
      const roll=T.MathUtils.smoothstep(since,0,.89)
      const t=exit?.open||0
      pose(t,-1.326+roll*.626,-3.69+roll*.485,.75-.99*T.MathUtils.smoothstep(since,.19,1.41))
      // Keep the desk lamps steady until the exit opens.
      shared.lights.value=1-.68*t
      place(cam)
    }
  }
}
