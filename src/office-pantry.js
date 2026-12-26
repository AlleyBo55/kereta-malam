import { chiller } from './office-chiller.js'
import { waterCooler } from './office-water.js'

// The pantry wall: water, coffee, late snacks and the sign nobody obeys.
// Built in a wall frame where +x runs along the suite (world z), y is up and
// +z comes out of the plaster towards the aisle.
const ink=0x22292b, oak=0xba8154, oakDark=0x8d5d3a, steel=0xaab3b4, dark=0x14191b
const white=0xe6e3d8, stone=0xd6d2c6, cabinet=0x3f5f5a

// Stacked cylinders sharing one axis: [bottom, top, radius, colour].
const turn=(k,x,y,z,parts,seg=14)=>{
  for(const [a,b,r,c] of parts) k.rod(x,y+a,z,x,y+b,z,r,c,seg)
}

function mug(k,x,y,z,c,a=0) {
  const g=k.group(x,y,z,a)
  turn(g,0,0,0,[[0,.088,.038,c],[.088,.0895,.033,0x4b3426]],12)
  const p=[[.036,.072],[.062,.066],[.064,.034],[.036,.02]]
  for(let i=1;i<4;i++) g.rod(p[i-1][0],p[i-1][1],0,p[i][0],p[i][1],0,.0055,c,5)
}

function jar(k,x,y,z,h,r,fill,lid=oakDark) {
  turn(k,x,y,z,[[0,h*.72,r,fill],[h*.72,h*.9,r*.985,0xb9c8c6],[h*.88,h,r*1.05,lid]],14)
}

function noodles(k,x,y,z,c,n=1) {
  for(let i=0;i<n;i++) {
    const b=y+i*.112
    turn(k,x,b,z,[[0,.03,.036,white],[.03,.078,.042,c],[.078,.102,.046,white],[.102,.107,.049,0xd9d4c4]],14)
  }
}

function espresso(k,x,y) {
  const g=k.group(x,y,.31)
  k.shade(x,y+.002,.33,.68,.6,.6)
  for(const a of [-1,1])for(const b of [-1,1]) g.rod(a*.2,0,b*.15,a*.2,.03,b*.15,.016,dark,10)
  g.box(0,.052,0,.48,.05,.4,steel)
  g.box(0,.079,.06,.42,.006,.25,dark)
  for(let i=0;i<13;i++) g.box(-.186+i*.031,.084,.06,.008,.005,.24,0x7c8688)
  g.box(0,.22,-.12,.48,.29,.16,0xb7bfbf)
  g.box(0,.22,-.037,.4,.27,.006,0x596366)
  g.box(0,.352,.015,.5,.115,.36,0xc3cac9)
  g.box(0,.352,.198,.47,.085,.006,0x2f383b)
  // Pressure gauge, rocker switches and status lamp.
  g.rod(0,.352,.199,0,.352,.209,.033,steel,18)
  g.rod(0,.352,.209,0,.352,.211,.027,white,18)
  g.box(.006,.358,.212,.003,.022,.002,0xc0392b,0,0,-.6)
  for(const s of [-.19,-.15,.15]) g.rod(s,.352,.2,s,.352,.216,.012,0xd8dddb,10)
  g.sphere(.19,.352,.204,.006,.006,.006,-0xff7a2a)
  for(const s of [-1,1]) {
    const u=s*.105
    g.rod(u,.3,.075,u,.262,.075,.041,0x8b9596,16)
    g.rod(u,.264,.075,u,.24,.075,.045,steel,16)
    // Portafilter: basket, black grip, twin spout and the waiting cup.
    g.rod(u,.252,.115,u+s*.018,.236,.245,.0125,dark,10)
    g.sphere(u+s*.018,.236,.247,.015,.015,.017,dark)
    for(const t of [-1,1]) g.rod(u,.24,.075,u+t*.015,.214,.075,.006,0x818a8b,6)
    if(s<0) mug(g,u,.086,.075,0xe9e4d6,-.6)
  }
  g.rod(.218,.31,.15,.228,.27,.172,.006,steel,8)
  g.rod(.228,.27,.172,.216,.12,.19,.006,steel,8)
  g.rod(.232,.35,.18,.232,.35,.215,.018,dark,12)
  for(const z of [-.12,.13]) g.box(0,.423,z,.49,.012,.008,0x7c8688)
  for(let i=0;i<10;i++) {
    const u=-.192+i%5*.096,z=i<5?-.06:.055
    if(i===8)continue
    turn(g,u,.41,z,[[0,.055,.031,i%4===1?0xcd6b45:white],[.055,.057,.027,0x8c8b83]],12)
  }
}

function grinder(k,x,y) {
  k.shade(x,y+.002,.3,.3,.36,.5)
  k.box(x,y+.02,.3,.135,.04,.22,dark)
  k.box(x,y+.15,.255,.12,.24,.12,0x343d40)
  k.box(x,y+.225,.33,.07,.07,.07,0x23292b)
  k.rod(x,y+.19,.345,x,y+.165,.345,.018,steel,10)
  turn(k,x,y,.27,[[.27,.29,.063,dark],[.29,.335,.05,0x6f4a30],[.335,.41,.072,0x5b3b28],[.41,.437,.073,0xa7b4b2],[.437,.452,.077,dark]],16)
  k.box(x,y+.105,.317,.06,.016,.004,-0x74d9c0)
}

function counter(k) {
  const x=3.575,w=2.75
  k.shade(x,.006,.4,3.2,1.25,.75)
  k.box(x,.05,.26,w-.04,.1,.46,dark)
  k.box(x,.475,.275,w,.77,.54,0x2c413f)
  for(let i=0;i<5;i++) {
    const u=2.2+w*(i+.5)/5
    if(i===2) for(let j=0;j<3;j++) {
      k.box(u,.232+j*.255,.55,w/5-.012,.243,.018,cabinet)
      k.box(u,.318+j*.255,.565,.16,.012,.016,oak)
    } else {
      k.box(u,.487,.55,w/5-.012,.753,.018,cabinet)
      k.box(u+(i%2?-1:1)*.22,.72,.565,.012,.17,.016,oak)
    }
  }
  k.box(x,.881,.3,w+.03,.038,.6,stone)
  k.box(x,.862,.598,w+.03,.004,.006,0x8f8c83)
  // Handmade tile. A few glazes came out greener than the rest.
  k.box(x,1.165,.006,w,.53,.012,0xa9aca2)
  const tones=[0xd9ddd0,0xcfd8cb,0xe2e1d4,0xb9cfc4,0xd6dacd]
  for(let r=0;r<5;r++) for(let i=0;i<15;i++) {
    const a=Math.max(2.202,2.2+(i-(r%2)*.5)*.19), b=Math.min(4.948,2.2+(i+1-(r%2)*.5)*.19)
    if(b-a>.02) k.box((a+b)/2,.953+r*.105,.015,b-a-.006,.099,.008,tones[(i*7+r*3)%5])
  }
  const y=.9
  // Microwave, still counting down somebody's dinner.
  k.shade(2.5,y+.002,.31,.72,.56,.55)
  for(const s of [-1,1]) k.box(2.5+s*.18,y+.007,.31,.03,.014,.3,dark)
  k.box(2.5,y+.153,.29,.49,.275,.36,0xc9ccc7)
  k.box(2.455,y+.153,.473,.37,.25,.01,0x20272a)
  k.box(2.445,y+.153,.479,.28,.175,.004,0x0d1214)
  k.box(2.445,y+.074,.4815,.27,.007,.002,-0x5b3a1a)
  k.box(2.628,y+.153,.492,.012,.21,.018,steel)
  k.box(2.693,y+.233,.473,.074,.035,.004,-0x2fae8c)
  for(let i=0;i<12;i++) k.box(2.671+i%3*.022,y+.18-Math.floor(i/3)*.031,.473,.016,.02,.004,0x5e696b)
  k.box(2.5,y+.312,.29,.25,.044,.18,0xe5b63e); k.box(2.52,y+.353,.29,.23,.038,.17,0xc8402e)
  // Kettle.
  k.shade(2.905,y+.002,.29,.28,.28,.5)
  turn(k,2.905,y,.29,[[0,.022,.077,dark],[.022,.1,.076,0xbac2c2],[.1,.17,.069,0xbac2c2],[.17,.206,.06,0xaab3b4],[.206,.217,.05,dark],[.217,.236,.012,dark]],18)
  k.rod(2.96,y+.168,.29,3.0,y+.198,.29,.013,steel,8)
  for(const [a,b,c,d] of [[-.056,.19,-.108,.18],[-.108,.18,-.115,.075],[-.115,.075,-.072,.052]]) k.rod(2.905+a,y+b,.29,2.905+c,y+d,.29,.01,dark,8)
  noodles(k,3.055,y,.2,0xd13c2b,2); noodles(k,3.16,y,.22,0xe2a835,2); noodles(k,3.1,y,.345,0x3b8a56)
  // Undermount sink, swan-neck tap and an overflowing dish rack.
  k.box(3.45,y+.0015,.33,.36,.003,.32,0x8f999a); k.box(3.45,y+.0035,.33,.325,.002,.285,0x465154)
  k.rod(3.45,y+.004,.33,3.45,y+.006,.33,.022,0x20282a,12)
  turn(k,3.45,y,.11,[[0,.02,.026,steel],[.02,.24,.0115,steel]],12)
  let py=.24,pz=.11
  for(let i=1;i<=7;i++){
    const a=Math.PI*i/7, ny=.24+.075*Math.sin(a), nz=.185-.075*Math.cos(a)
    k.rod(3.45,y+py,pz,3.45,y+ny,nz,.0115,steel,8); py=ny; pz=nz
  }
  k.rod(3.45,y+.24,.26,3.45,y+.2,.26,.013,steel,10)
  k.rod(3.476,y+.05,.11,3.52,y+.07,.11,.006,steel,6)
  turn(k,3.575,y,.13,[[0,.12,.027,0x76b46d],[.12,.145,.011,white],[.145,.155,.02,white]],12)
  const rack=k.group(3.785,y,.31)
  k.shade(3.785,y+.002,.31,.4,.44,.45)
  for(const h of [.02,.095]) {
    for(const s of [-1,1]) { rack.rod(-.125,h,s*.155,.125,h,s*.155,.004,steel,5); rack.rod(s*.125,h,-.155,s*.125,h,.155,.004,steel,5) }
  }
  for(let i=0;i<8;i++) for(const s of [-1,1]) rack.rod(-.11+i*.0315,.02,s*.155,-.11+i*.0315,.095,s*.155,.0025,steel,4)
  for(let i=0;i<4;i++) rack.rod(-.095+i*.032,.115,-.065,-.087+i*.032,.115,-.065,.082,i%2?0xdedbd0:0x9fb9b4,18)
  mug(rack,-.075,.028,.085,0xcd6b45,2.4); mug(rack,.03,.028,.095,0x557f86,.8); mug(rack,.085,.028,.01,0xe1b04b,-.7)
  // Fruit, cutlery, grinder and the machine that keeps the roadmap alive.
  k.shade(4.055,y+.002,.4,.31,.31,.5)
  turn(k,4.055,y,.4,[[0,.014,.05,oakDark],[.014,.035,.085,oak],[.035,.062,.118,oak]],20)
  for(const [a,b,h,c] of [[-.05,.02,.082,0xe58a2b],[.045,.042,.082,0xe07c22],[.01,-.052,.082,0x9db83f],[.0,.004,.128,0xc9402f]]) k.soft(4.055+a,y+h,.4+b,.041,.039,.041,c)
  for(let i=0;i<3;i++) for(let j=0;j<4;j++) {
    const at=t=>[4.0+i*.02+.13*t,y+.1+.055*Math.sin(Math.PI*t)+i*.007,.47-i*.02]
    k.rod(...at(j/4),...at((j+1)/4),.0145,0xe8c63f,7)
  }
  grinder(k,4.235,y)
  espresso(k,4.565,y)
  turn(k,4.875,y,.36,[[0,.12,.037,0x6b7f7c],[.12,.121,.032,dark]],14)
  for(let i=0;i<6;i++) {
    const a=i*1.05,u=4.875+.018*Math.cos(a),z=.36+.018*Math.sin(a),v=4.875+.04*Math.cos(a),q=.36+.04*Math.sin(a)
    k.rod(u,y+.1,z,v,y+.2,q,.003,steel,5); k.sphere(v,y+.207,q,.009,.017,.006,steel)
  }
  jar(k,4.885,y,.16,.17,.046,0x4a2f20,dark)
  // Socket strip and the tea towel over a handle.
  k.box(3.05,1.31,.026,.24,.075,.018,white)
  for(let i=0;i<3;i++) k.rod(2.98+i*.07,1.31,.035,2.98+i*.07,1.31,.037,.022,0xaaa99f,12)
  k.rod(2.98,1.31,.037,2.92,1.0,.06,.005,dark,5); k.rod(2.92,1.0,.06,2.905,.915,.21,.005,dark,5)
  k.box(2.727,.6,.582,.11,.3,.012,0xd9d3c0)
  for(const h of [.5,.53,.68]) k.box(2.727,h,.589,.11,.011,.002,0xc85d3d)
}

function shelf(k) {
  const y=1.5
  k.box(3.575,y,.135,2.5,.034,.25,oak); k.box(3.575,y-.001,.262,2.5,.034,.004,0xd09b6a)
  for(const x of [2.55,3.575,4.6]) {
    k.box(x,y-.085,.018,.024,.17,.012,ink); k.box(x,y-.022,.13,.024,.01,.23,ink)
    k.rod(x,y-.155,.022,x,y-.025,.2,.006,ink,6)
  }
  // Under-shelf strip light.
  k.with({power:34}).box(3.575,y-.023,.215,2.3,.012,.02,-0xffcf94)
  const b=y+.018
  jar(k,2.46,b,.15,.2,.05,0xcaa468); jar(k,2.575,b,.14,.17,.05,0x5a3a26); jar(k,2.69,b,.15,.2,.05,0xb1573c); jar(k,2.8,b,.14,.15,.045,0xe2d5b3)
  for(const [x,w,h,c,a] of [[2.935,.13,.25,0xd23f2e,.06],[3.065,.1,.21,0xe5b63e,-.08],[3.18,.1,.24,0x2f6ea8,.04]]) {
    k.box(x,b+h/2,.13,w,h,.12,c,0,a); k.box(x,b+h*.62,.192,w*.74,h*.26,.003,0xf3ead6,0,a)
  }
  k.box(3.375,b+.05,.14,.2,.1,.17,0x3b8a56); k.box(3.375,b+.05,.227,.15,.05,.003,0xf1e8cf)
  k.box(3.365,b+.139,.14,.19,.078,.16,0xc86c35); k.box(3.365,b+.139,.222,.13,.036,.003,0xf1e8cf)
  ;[0xcd6b45,0xe6e1d3,0x557f86,0xe1b04b,0xe6e1d3].forEach((c,i)=>mug(k,3.575+i*.112,b,.15,c,-.9+i*.17))
  mug(k,3.63,b+.09,.15,0x557f86,.4); mug(k,3.86,b+.09,.15,0xe6e1d3,-.3)
  noodles(k,4.17,b,.15,0xd13c2b,2); noodles(k,4.275,b,.15,0xd13c2b,2); noodles(k,4.38,b,.14,0xe2a835)
  // Pothos spilling over the end of the timber.
  turn(k,4.66,b,.14,[[0,.11,.066,0xd9d2c2],[.11,.125,.072,0xe7e1d2],[.125,.127,.063,0x35271f]],16)
  const greens=[0x5d8f45,0x7fae57,0x457a49]
  for(let i=0;i<9;i++) {
    const a=i*.7+.1, dir=[Math.cos(a)*.085,Math.abs(Math.sin(a))*.1]
    const drop=[.14,.25,.17,.28,.1,.22,.26,.18,.2][i]
    let p=[4.66,b+.12,.14]
    for(let j=1;j<=6;j++) {
      const t=j/6, q=[4.66+dir[0]*Math.min(1,t*1.8)+.012*Math.sin(j*2+i),b+.12+.07*Math.sin(Math.min(1,t*2)*Math.PI)-drop*t*t,.16+dir[1]*Math.min(1,t*1.6)+.03*t]
      k.rod(...p,...q,.0028,0x55703a,4)
      k.group(q[0]+(j%2?.02:-.02),q[1],q[2]+.012,.3*(j%2?1:-1),.35,j%2?.6:-.6).sphere(0,0,0,.026,.032,.007,greens[(i+j)%3])
      p=q
    }
  }
}

function waterStation(k) {
  waterCooler(k)
  // Pedal bin with a noodle cup balanced on the lid.
  k.shade(.68,.006,.23,.5,.5,.65)
  turn(k,.68,0,.23,[[0,.03,.13,dark],[.03,.5,.137,0x86908f],[.5,.535,.142,0x2d3639],[.535,.55,.11,0x2d3639]],20)
  k.box(.68,.028,.38,.06,.014,.06,dark); noodles(k,.71,.55,.21,0xd13c2b)
  k.print('wifi',1.95,1.67,.006,.34,.231,0,0,.025)
  for(const s of [-1,1]) k.box(1.95+s*.155,1.785,.008,.06,.022,.002,0xe8d9a0,0,0,s*-.5)
}

function television(k) {
  const x=1.05,y=2.15
  k.box(x,y,.012,.26,.24,.024,ink); k.box(x,y,.05,.09,.13,.07,ink)
  k.box(x,y,.095,1.23,.78,.034,dark); k.box(x,y,.0755,1.0,.6,.03,0x272e31)
  k.screen(x,y+.006,.1135,1.184,.74,5)
  k.box(x,y-.377,.1135,.05,.004,.003,0x9aa4a5); k.sphere(x+.56,y-.379,.114,.003,.003,.003,-0xff4a30)
  // The cable takes the direct route down to the dispenser socket.
  const run=[[1.25,1.8,.05],[1.3,1.72,.012],[1.31,1.2,.01],[1.42,1.13,.01],[1.52,1.12,.012]]
  for(let i=1;i<run.length;i++) k.rod(...run[i-1],...run[i],.0055,dark,5)
  k.box(1.56,1.12,.01,.12,.08,.02,white)
}

// Single-stroke script. One unit is the height of a lowercase o; every glyph
// returns its strokes and its advance. Bends are kept round like glass tube.
const arc=(x,y,rx,ry,a,b,n=10)=>Array.from({length:n+1},(_,i)=>{
  const t=(a+(b-a)*i/n)*Math.PI/180
  return [x+rx*Math.cos(t),y+ry*Math.sin(t)]
})
const bowl=()=>arc(.42,.5,.4,.5,42,360,14)
const tail=(x,y=.24)=>arc(x+.17,y,.17,y,180,285,5)
const glyphs={
  a:()=>[[bowl(),[[.82,1],[.82,.24],...tail(.82)]],1.12],
  u:()=>[[[[.04,1],[.04,.4],...arc(.42,.4,.38,.4,180,360,10),[.8,1]],[[.8,.45],[.8,.24],...tail(.8)]],1.1],
  n:()=>[[[[.04,1],[.04,0]],[[.04,.55],...arc(.41,.6,.37,.4,180,0,10),[.78,.24],...tail(.78)]],1.08],
  g:()=>[[bowl(),[[.82,1],[.82,-.3],...arc(.44,-.3,.38,.36,0,-160,9)]],1.14],
  p:()=>[[[[.04,1],[.04,-.66]],arc(.46,.5,.4,.5,140,-140,14)],1.06],
  e:()=>[[[[.06,.52],[.8,.52],...arc(.43,.5,.38,.5,4,318,14)]],1.02],
  l:()=>[[[[.08,1.72],[.08,.24],...tail(.08)]],.46],
  t:()=>[[[[.22,1.5],[.22,.28],...arc(.42,.28,.2,.28,180,300,6)],[[-.02,1.02],[.52,1.02]]],.72],
  k:()=>[[[[.04,1.72],[.04,0]],[[.68,1],[.08,.42]],[[.25,.58],[.72,0]]],.92],
  w:()=>[[[[0,1],[.25,.02],[.52,.86],[.79,.02],[1.04,1]]],1.24]
}
function neon(k) {
  const unit=.198, slant=.13, z=.075, tube=-0xff3d1c
  const glow=k.with({power:11,standby:true})
  const word=(str,cx,y)=>{
    const letters=[...str].map(ch=>ch===' '?[[],.52]:glyphs[ch]())
    let x=cx-unit*(letters.reduce((s,l)=>s+l[1],0)-.2)/2
    for(const [strokes,advance] of letters) {
      for(const points of strokes) {
        const at=points.map(([u,v])=>[x+(u+slant*v)*unit,y+v*unit])
        for(let i=1;i<at.length;i++) glow.rod(...at[i-1],z,...at[i],z,.0135,tube,5)
        // Clear stand-offs at both electrodes.
        for(const [u,v] of [at[0],at.at(-1)]) k.rod(u,v,.03,u,v,z,.006,0x8c8784,5)
      }
      x+=advance*unit
    }
  }
  // Charcoal board on four stand-offs keeps the tube readable on pale plaster.
  k.box(3.575,2.51,.026,2.62,1.1,.018,0x1c2427)
  for(const a of [-1,1])for(const b of [-1,1]) k.rod(3.575+a*1.24,2.51+b*.48,.03,3.575+a*1.24,2.51+b*.48,.042,.014,steel,10)
  word('pulang',3.575,2.665)
  word('tepat waktu',3.575,2.225)
  k.box(4.93,2.07,.02,.14,.09,.04,0x353d40)
  k.rod(4.93,2.1,.02,4.86,2.3,.03,.004,dark,5); k.rod(4.93,2.03,.02,4.93,1.42,.012,.004,dark,5)
}

export function pantry(k,root,glass) {
  const wall=k.group(5.94,0,0,-Math.PI/2)
  chiller(wall,root,glass)
  counter(wall)
  shelf(wall)
  waterStation(wall)
  television(wall)
  neon(wall)
}
