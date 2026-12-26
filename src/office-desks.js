// Rigid workstation parts in metres. +Z faces the empty chair. The office
// builder folds these local transforms into its static geometry batches.
import { Vector3 } from 'three'
import { takeaway, sachet } from './office-coffee.js'
import { sandals } from './office-sandals.js'

const alloy=0xb7c1c4, edge=0xd1d7d7, steel=0x606c71, rubber=0x13181b
const frame=0x252e32, glass=0x0a0e12, cord=0x32393b, paper=0xd5ceaf

function cable(k,points,r=.003,c=cord) {
  for(let i=1;i<points.length;i++) k.rod(...points[i-1],...points[i],r,c,5)
}

// Transform the fixed rear grommet into the computer's local coordinates.
function socket(x,z,a) {
  return [-x*Math.cos(a)+(z+.36)*Math.sin(a),.003,-x*Math.sin(a)-(z+.36)*Math.cos(a)]
}

function badge(k,r,c,surface) {
  for(const side of [-1,1]) k.rod(side*r*.47,0,0,side*r*.47,0,.0007,r,c,10)
  k.rod(1.43*r,.36*r,.0007,1.43*r,.36*r,.001,.49*r,surface)
  k.box(.28*r,1.36*r,.0004,.86*r,.33*r,.0008,c,0,0,.84)
}

function keyboard(k,pitch,dark,plain=false) {
  const deck=dark?0x30383c:0x9fa9ad, key=dark?0x151a1e:0xe5e7e1
  k.box(0,0,0,15*pitch+.004,.002,5.7*pitch,deck)
  for(let row=0;row<6;row++) {
    const z=(row-2.65)*pitch
    // Read at an angle behind another keyboard, whole rows are enough.
    if(plain) { k.box(0,.0026,z,14.8*pitch,.003,pitch*(row===0?.5:.82),key); continue }
    // Modifier keys, a staggered QWERTY block and the space bar.
    const left=[1,1,1.5,1.8,2.35,1.2][row]
    const widths=row===5?[1,1,1,1.5,6,1.5,1,1,1]:[left,...Array(14-Math.ceil(left)).fill(1),1+Math.ceil(left)-left]
    let x=-7.5
    for(const w of widths) {
      k.box((x+w/2)*pitch,.0026,z,w*pitch-.002,.003,pitch*(row===0?.5:.86),key)
      x+=w
    }
  }
}

const flat=-Math.PI/2
// A 27-inch iMac: 65 cm wide, 5 mm at the rim and swelling behind, on one
// strip of aluminium bent into a foot. Black border, plain metal chin.
function imac(k,index,v) {
  const angle=.04*Math.sin(v*3.4), white=0xe9eae6
  const base=k.group(-.035,0,-.142,angle)
  const bend=[[0,.0032,.112,.198,.0052],[0,.0032,.05,.198,.0052],[0,.0032,-.052,.198,.0052]]
  for(let i=1;i<=6;i++){const a=i/6*1.40;bend.push([0,.0032+.030*(1-Math.cos(a)),-.052-.030*Math.sin(a),.198-.002*i,.0054])}
  bend.push([0,.10,-.0955,.180,.0056],[0,.19,-.0800,.172,.0056],[0,.262,-.0665,.168,.0056])
  base.sweep(bend,alloy)
  base.rod(0,.148,-.0915,0,.148,-.083,.021,0x3a4144,20)
  const body=base.group(0,.300,-.030,0,-.075)
  body.plate(0,0,0,.650,.460,.0052,.013,alloy)
  // The back leaves the thin rim almost flat, then swells to the hinge.
  const rear=[]
  for(let i=0;i<=16;i++) {
    const f=1-.97*i/16, h=.5-.5*Math.cos(Math.PI*Math.min(1,(1-f)/.80)), n=2/(3+9*f**4)
    rear.push(Array.from({length:56},(_,j)=>{
      const q=j/56*Math.PI*2, c=Math.cos(q), s=Math.sin(q)
      return [.3235*f*Math.sign(c)*Math.abs(c)**n,.2285*f*Math.sign(s)*Math.abs(s)**n,-.0022-.041*h]
    }))
  }
  body.loft(rear,alloy)
  body.mat('gloss').plate(0,.0335,.0030,.6485,.3915,.0012,.012,glass)
  body.screen(0,.0335,.00385,.597,.3365,index)
  body.rod(0,.216,.0036,0,.216,.0039,.0022,steel,8)
  badge(body.group(0,-.195,.0027),.0095,0x1a1f22,alloy)
  badge(body.group(0,.03,-.0432,Math.PI),.021,0x1a1f22,alloy)
  for(let i=0;i<4;i++) body.box(.190+.013*i,-.118,-.0290,.0065,.0135,.002,0x20262a,0,.35)
  if(v%3!==1) body.print('note'+(v+1)%4,-.255,-.212,.0042,.072,.072,.05,0,.06)
  if(v%4===3) body.print('note'+(v+2)%4,-.174,-.216,.0046,.072,.072,.05,0,-.05)
  k.shade(-.035,.0028,-.135,.26,.26,.5)
  k.tube([[-.035,.150,-.232],[-.06,.075,-.262],[-.075,.012,-.285],[-.05,.0045,-.325],[0,.003,-.36]],.0032,white)
  // Slim wireless keyboard, one clean aluminium wedge.
  const keys=k.group(-.031,.0052,.124,-.04+.04*Math.sin(v),.028)
  keys.plate(0,0,0,.2895,.1149,.0062,.010,alloy,flat)
  keyboard(keys.group(0,.0032,.0005),.0188,false)
  k.shade(-.031,.0032,.128,.33,.15,.4)
  if(v%2===0) {
    k.plate(-.262,.006,.123,.150,.112,.0065,.010,alloy,flat)
    k.plate(-.262,.0094,.123,.147,.109,.0008,.009,white,flat)
  }
}

// An open MacBook on the origin of k. Returns the lid for things stuck to it.
export function notebook(laptop,index,metal=alloy,plain=false) {
  // Machined slab with round corners, black keyboard well, wide trackpad.
  laptop.plate(0,.0084,0,.3557,.2481,.0118,.0135,metal,flat)
  for(const x of [-.145,.145])for(const z of [-.10,.10]) laptop.rod(x,0,z,x,.003,z,.008,rubber,10)
  laptop.mat('satin').plate(0,.0143,-.0505,.2795,.1135,.0005,.004,0x0c0f11,flat)
  keyboard(laptop.group(0,.0142,-.0505),.0181,true,plain)
  laptop.plate(0,.01432,.0665,.1560,.0960,.0003,.004,metal===alloy?0xa7b3b8:0x545a5e,flat)
  laptop.box(0,.0122,.1235,.052,.0042,.002,0x4a5154)
  for(const x of [-.1585,.1585])for(let i=-2;i<=2;i++) laptop.box(x+i*.0032,.01435,-.0505,.0012,.0004,.108,0x2b3033)
  // Two USB-C ports on each side, and the Touch Bar.
  for(const x of [-.1776,.1776])for(const z of [-.084,-.066]) laptop.box(x,.0088,z,.0012,.0032,.0092,0x15191b)
  laptop.mat('gloss').plate(-.006,.01475,-.1010,.2400,.0092,.0005,.002,0x07090a,flat)
  if(!plain) for(const [x,w,c] of [[-.112,.010,0x9aa6ac],[-.070,.052,0x5b666c],[.010,.070,0x5b666c],[.070,.012,0x3f86c9],[.088,.012,0x5b666c],[.106,.010,0x9aa6ac]])
    laptop.with({power:.55,standby:true}).box(x,.0151,-.1010,w,.0003,.0052,-c)
  laptop.rod(-.142,.0128,-.1205,.142,.0128,-.1205,.0046,0x15191b,12)
  const hinge=laptop.group(0,.0142,-.1195,0,-.27)
  const panel=hinge.group(0,.121,0)
  panel.plate(0,.003,0,.3557,.2440,.0042,.0125,metal)
  panel.mat('gloss').plate(0,.003,.0024,.3530,.2410,.0008,.0115,0x060809)
  panel.screen(0,.0068,.0030,.3410,.2131,index)
  panel.rod(0,.1187,.0028,0,.1187,.0030,.0011,0x1c2327,8)
  badge(panel.group(0,.003,-.0023,Math.PI),.017,0x15191b,metal)
  return panel
}

// The riser version keeps its charger on the desk behind the external monitor.
function macbook(k,index,v,riser=false,personal=false) {
  const angle=riser?.34:.13*Math.cos(v)
  const x0=riser?-.405:-.025, z0=riser?-.045:.059, lift=riser?.098:0
  const laptop=k.group(x0,lift,z0,angle,riser?.09:0)
  if(riser) {
    // Bent aluminium: a foot, two rising arms and lips at the front edge.
    const stand=k.group(x0,0,z0,angle)
    stand.box(0,.004,-.02,.235,.006,.205,alloy)
    for(const e of [-.092,.092]) {
      stand.box(e,.052,-.066,.034,.108,.006,alloy,-.31)
      stand.box(e,.095,-.004,.034,.005,.232,alloy,.09)
      stand.box(e,.091,.116,.034,.021,.005,edge,.09)
    }
    k.shade(x0,.0028,z0,.52,.42,.55)
  } else k.shade(x0,.0028,z0,.4,.3,.5)
  const panel=notebook(laptop,index,v%3===1?0x5b6064:alloy,riser)
  laptop.box(-.187,.0088,-.087,.018,.0055,.011,edge)
  if(personal) panel.print('note0',.176,.077,.0075,.07,.07,0,0,-.07)
  if(riser) {
    // USB-C drops off the raised hinge and runs along the desk to the monitor.
    const c=Math.cos(angle),n=Math.sin(angle), to=(x,y,z)=>[x0+x*c+z*n,y,z0-x*n+z*c]
    cable(k,[to(.19,lift+.013,-.087),to(.222,.075,-.105),to(.232,.012,-.135),[-.09,.004,-.262],[.09,.004,-.265],[.14,.004,-.25]],.0026)
  } else {
    cable(laptop,[[-.198,.008,-.087],[-.24,.004,-.11],[-.252,.004,-.16],[-.2,.004,-.24],[-.016,.004,-.275],[-.052,.004,-.34],socket(-.025,.059,angle)],.0022,edge)
  }
}

// A 27-inch office monitor with hair-thin borders, a moulded housing and a
// height-adjustable column, beside the open laptop that drives it.
function dual(k,index,second,v) {
  const base=k.group(.16,0,-.2,-.035-.03*Math.sin(v*2.3)), shell=0x23282b
  base.plate(0,.0055,.024,.245,.190,.0095,.016,v%2?shell:0xaeb4b6,flat)
  base.rod(0,.010,-.034,0,.016,-.034,.045,shell,24)
  base.sweep([[0,.012,-.034,.068,.032],[0,.12,-.036,.060,.030],[0,.30,-.040,.056,.028],[0,.415,-.043,.054,.026]],v%2?shell:0xaeb4b6)
  base.rod(0,.112,-.053,0,.112,-.049,.0165,0x0c0f11,20)
  base.box(0,.352,-.030,.112,.112,.030,shell)
  const panel=base.group(0,.352,.018,0,-.06)
  panel.plate(0,.0005,-.004,.6125,.3585,.012,.005,shell)
  panel.with({half:true}).pillow(0,-.012,-.0098,.440,.268,.074,5,shell)
  for(let i=0;i<9;i++) panel.box(0,.088-.0055*i,-.0463,.17,.0018,.002,0x0c0f11)
  panel.mat('gloss').plate(0,.0035,.0024,.6085,.3510,.0008,.003,0x060809)
  panel.screen(0,.0045,.0030,.5965,.3360,index)
  panel.box(0,-.1755,.0024,.034,.0045,.0006,0x8d9599)
  panel.box(.284,-.1768,.0027,.010,.0016,.0010,-0x8fd8ff)
  if(v%3!==0) panel.print('note'+v%4,-.252,-.186,.0040,.072,.072,.04,0,-.05)
  if(v%4===1) panel.print('note'+(v+2)%4,-.167,-.183,.0044,.072,.072,.04,0,.07)
  base.tube([[-.05,.262,-.040],[-.052,.17,-.075],[-.012,.112,-.062],[-.02,.03,-.085],[-.10,.004,-.11]],.0036,cord)
  cable(k,[[.06,.004,-.31],[.02,.004,-.335],[0,.003,-.36]],.004)
  macbook(k,second,v,true)
  k.shade(.16,.0028,-.18,.38,.3,.62)
  // Low-profile board on the shifted mat, its cable trailing under the stand.
  const keys=k.group(.105,.0055,.13,.03*Math.sin(v*1.7))
  keys.plate(0,0,0,.2895,.1149,.0078,.009,v%2?0x272c2f:alloy,flat)
  keyboard(keys.group(0,.004,.0005),.0188,v%2===1)
  cable(k,[[.06,.009,.072],[.052,.004,.02],[.075,.004,-.09]],.0025)
  k.shade(.105,.0032,.134,.36,.18,.5)
}

const shadeOf=(c,f)=>[16,8,0].reduce((t,s)=>t+(Math.min(255,Math.round((c>>s&255)*f))<<s),0)

// Hoodies left on chairs. See tools/office/cloth.cpp for how they got there.
let wardrobe=[]
export const setWardrobe=list=>{wardrobe=list||[]}
function hoodie(back,color,v) {
  const it=wardrobe[v%wardrobe.length]
  if(!it) return
  const {position:p,index,uv,rib,zips,cords}=it
  const normal=it.normal||=(()=>{
    const n=new Float32Array(p.length), a=new Vector3(), b=new Vector3(), o=new Vector3()
    for(let i=0;i<index.length;i+=3) {
      o.fromArray(p,index[i]*3)
      a.fromArray(p,index[i+1]*3).sub(o).cross(b.fromArray(p,index[i+2]*3).sub(o))
      for(let j=0;j<3;j++){const q=index[i+j]*3;n[q]+=a.x;n[q+1]+=a.y;n[q+2]+=a.z}
    }
    for(let i=0;i<n.length;i+=3) a.fromArray(n,i).normalize().toArray(n,i)
    return n
  })()
  const cloth=back.mat('knit')
  cloth.skin(p,normal,uv,index,color,{shift:.0013,dim:rib})
  // Both sides occupy slots in office.bin. Omitting the lining shifts
  // every later vertex and the second light channel on the whole room.
  cloth.skin(p,normal,uv,index,shadeOf(color,.93),{shift:-.0013,flip:true})
  const spot=i=>[0,1,2].map(q=>p[i*3+q]+normal[i*3+q]*.0024)
  for(const side of zips) back.mat('metal').tube([...side].filter((_,i)=>i%2===0).map(spot),.0021,0x606c71,5)
  for(const cord of cords) {
    const line=Array.from({length:cord.length/3},(_,i)=>[...cord.subarray(i*3,i*3+3)])
    // Tucked inside the collar. Their points keep the baked light in step.
    back.mat('knit').tube(line,.00002,color,6)
    const [a,b]=line.slice(-2)
    back.rod(...a,...b,.00002,color,8)
  }
}

const coats=[0x34455c,0x8c4332,0x59654f,0xb98a34,0x5f3642,0x85878a]
// A mesh-backed task chair: polished star base on twin castors, waterfall
// seat, padded adjustable arms and netting stretched over a bent frame.
export function chair(k,v,{jacket}={}) {
  const fabric=[0x2c3639,0x25323c,0x33363a,0x2b3836][v%4], base=v%2?0xa9b0b3:0x1c2124, shell=0x1c2124
  k.rod(0,.068,0,0,.118,0,.036,base,20)
  for(let i=0;i<5;i++) {
    const arm=k.group(0,0,0,1.256637*i+.3)
    arm.sweep([[0,.103,.012,.054,.036],[0,.101,.10,.044,.030],[0,.090,.21,.034,.024],[0,.076,.300,.028,.018],[0,.072,.324,.022,.012]],base)
    const wheel=arm.group(0,0,.315,(i*1.9+v)%6.28)
    wheel.rod(0,.052,0,0,.084,0,.0075,steel,10)
    wheel.pillow(0,.046,-.016,.034,.032,.052,2.6,shell)
    for(const x of [-.0165,.0165]) {
      wheel.rod(x-.0085,.029,-.018,x+.0085,.029,-.018,.029,rubber,20)
      wheel.rod(x*1.02+Math.sign(x)*.0078,.029,-.018,x*1.02+Math.sign(x)*.0092,.029,-.018,.016,shell,14)
    }
  }
  k.rod(0,.110,0,0,.268,0,.026,shell,20)
  k.rod(0,.262,0,0,.385,0,.0145,0x99a3a1,16)
  const swivel=k.group(0,0,0,[.12,-.54,.37,-.21,.76,-.05][v%6])
  swivel.pillow(0,.392,.020,.170,.062,.270,5,shell)
  swivel.rod(.05,.392,-.02,.235,.386,-.035,.0055,shell,10)
  swivel.pillow(.250,.386,-.036,.054,.012,.026,4,shell)
  // Seat pan and cushion, rolling down at the front edge.
  swivel.pillow(0,.424,-.006,.462,.040,.440,6,shell)
  const cushion=[]
  for(let i=0;i<=16;i++) {
    const t=i/16, z=.212-.452*t, w=.243*(1-Math.abs(2*t-1)**7*.42), drop=.030*Math.max(0,(t-.72)/.28)**2+.006*Math.sin(t*3.14)
    const thick=.052*(1-Math.abs(2*t-1)**6)+.004
    cushion.push(Array.from({length:30},(_,j)=>{
      const q=j/30*Math.PI*2, c=Math.cos(q), s=Math.sin(q), X=w*Math.sign(c)*Math.abs(c)**.42
      const dish=s>0?.011*(X/w)**2-.005:0
      return [X,.462-drop+Math.sign(s)*Math.abs(s)**.55*thick/2+dish,z]
    }))
  }
  swivel.mat('fabric').loft(cushion,fabric)
  // Arms: bracket under the seat, telescopic post, soft pad.
  for(const s of [-1,1]) {
    swivel.sweep([[s*.10,.402,.03,.050,.014],[s*.235,.402,.03,.050,.014],[s*.281,.412,.03,.050,.016],[s*.292,.45,.028,.050,.017],[s*.292,.54,.022,.048,.019]],shell,[0,0,1])
    swivel.sweep([[s*.292,.52,.022,.036,.012],[s*.292,.655,.014,.036,.012]],0x3a4144,[0,0,1])
    swivel.pillow(s*.288,.672,-.018,.088,.030,.262,4.5,rubber)
  }
  // Back: a spine from the mechanism to a bent frame, narrower at the waist.
  swivel.sweep([[0,.385,.12,.080,.026],[0,.392,.215,.074,.024],[0,.430,.268,.066,.024],[0,.520,.283,.062,.022],[0,.640,.278,.070,.018],[0,.74,.268,.110,.014]],shell)
  const back=swivel.group(0,.498,.206,0,.144)
  const shape=(a,grow=0)=>{
    const c=Math.cos(a), s=Math.sin(a), up=Math.sign(s)*Math.abs(s)**.62, y=.250+(.262+grow)*up
    const w=(.222-.026*((y-.32)/.3)**2-.018*Math.max(0,.25-y)/.25+grow)
    const x=w*Math.sign(c)*Math.abs(c)**.55
    return [x,y,surface(x,y)]
  }
  // The net bulges into the small of the back and wraps at the sides.
  const surface=(x,y)=>.022-1.05*x*x-.034*Math.exp(-(((y-.13)/.12)**2))+.030*Math.max(0,y-.33)
  const rim=Array.from({length:49},(_,i)=>shape(i/48*Math.PI*2+Math.PI/2))
  back.tube(rim,.0125,shell,10,1)
  back.tube([[-.205,.115,surface(.205,.115)+.022],[-.10,.120,.030],[0,.122,.036],[.10,.120,.030],[.205,.115,surface(.205,.115)+.022]],.011,shell,10,4)
  for(const s of [-1,1]) back.tube([[0,.205,.062],[s*.07,.27,.050],[s*.15,.335,.022],[s*.214,.372,surface(.214,.372)]],.0085,shell,9,4)
  back.net(Array.from({length:19},(_,j)=>{
    const t=j/18*2-1, y=.250+.258*t, u=Math.abs(t)**(1/.62), half=Math.sqrt(Math.max(0,1-u*u))**.55
    const w=(.222-.026*((y-.32)/.3)**2-.018*Math.max(0,.25-y)/.25)*Math.max(.05,half)
    return Array.from({length:17},(_,i)=>{const x=w*(i/8-1);return [x,y,surface(x,y)]})
  }),0x30383c)
  if(jacket) hoodie(back,jacket===true?coats[v%6]:jacket,v)
}

const hues=[0xb39954,0x59747c,0xb35841,0x6c8270]

// Desk objects sit at the origin of their own group and fit a 20 cm circle,
// apart from the notebook and papers which are A5 and A4.
const things={
  notebook(k,v) {
    const hue=hues[v%4], book=k.group(0,0,0,-.08-.25*Math.sin(v))
    k.shade(0,.0026,0,.27,.33,.5)
    book.box(0,.011,0,.169,.018,.232,paper)
    for(const y of [.0015,.021]) book.box(0,y,0,.174,.003,.238,hue)
    book.box(-.083,.011,0,.009,.022,.238,hue)
    book.box(.061,.0231,0,.006,.0015,.238,frame)
    book.rod(-.051,.027,-.048,.018,.027,.079,.004,frame,6)
    book.rod(.018,.027,.079,.024,.027,.089,.002,alloy,6)
  },
  papers(k,v) {
    const papers=k.group(0,0,0,.15)
    k.shade(0,.0022,0,.29,.34,.35)
    papers.box(0,.002,0,.187,.004,.24,0xddd8c9)
    papers.box(.008,.0046,-.004,.181,.001,.245,paper,0,-.2)
    for(let i=0;i<7;i++) papers.box(-.018+.006*(i%3),.0053,-.075+i*.02,.115-.02*(i%3),.0004,.004,0x7f8583,0,-.2)
    papers.print('note'+v%4,.05,.0062,.068,.068,.068,-Math.PI/2,0,.2)
  },
  coffee:takeaway,
  mug(k,v) {
    const hue=[0xd9d3c4,0x3f6f73,0xd2683f][v%3]
    k.shade(0,.0026,0,.2,.2,.6)
    k.rod(0,0,0,0,.089,0,.041,hue,16)
    k.rod(0,.0885,0,0,.0896,0,.036,0x2b1a12,14)
    const ear=k.group(.04,.046,0,.5)
    const pts=[[0,.026,0],[.019,.024,0],[.027,0,0],[.019,-.024,0],[0,-.026,0]]
    cable(ear,pts,.0052,hue)
  },
  tumbler(k,v) {
    const hue=[0x2f6e72,0xd8c9b2,0x2c3438,0xc06a55][v%4]
    k.shade(0,.0026,0,.18,.18,.6)
    k.rod(0,0,0,0,.012,0,.034,alloy,16)
    k.rod(0,.012,0,0,.192,0,.036,hue,16)
    k.rod(0,.192,0,0,.200,0,.034,alloy,16)
    k.rod(0,.200,0,0,.230,0,.031,rubber,16)
    k.box(0,.238,0,.012,.018,.046,rubber)
    k.box(0,.11,.0355,.026,.034,.002,0xf0ead9)
  },
  headphones(k,v) {
    // Cups swivelled flat on the desk, padded band curving away behind them.
    const c=v%2?0x2b3236:0xcfcabe, g=k.group(0,0,.035,.35*Math.sin(v*2)+.2)
    k.shade(0,.0026,0,.28,.29,.5)
    let last
    for(let i=0;i<=11;i++) {
      const a=Math.PI*i/11, p=[.075*Math.cos(a),.015+.012*Math.sin(a),-.018-.108*Math.sin(a)]
      if(last) g.rod(...last,...p,i>2&&i<10?.0115:.0065,i>2&&i<10?c:steel,7)
      last=p
    }
    for(const e of [-1,1]) {
      const cup=g.group(e*.064,0,.014,0,0,e*.09)
      cup.rod(0,.003,0,0,.017,0,.037,rubber,16)
      cup.rod(0,.017,0,0,.032,0,.0385,c,16)
      cup.rod(0,.032,0,0,.0328,0,.025,steel,14)
    }
  },
  duck(k) {
    const g=k.group(0,0,0,.45)
    k.shade(0,.0026,0,.16,.18,.6)
    g.soft(0,.028,0,.034,.029,.046,0xf0c22f)
    g.sphere(0,.043,-.043,.014,.015,.017,0xf0c22f)
    for(const e of [-1,1]) g.sphere(e*.031,.034,-.006,.009,.016,.027,0xdba91f)
    g.soft(0,.069,.022,.025,.024,.025,0xf4c936)
    g.box(0,.064,.050,.022,.006,.018,0xe07b28)
    for(const e of [-1,1]) g.sphere(e*.0115,.075,.042,.0042,.0048,.004,glass)
  },
  plant(k,v) {
    k.shade(0,.0026,0,.2,.2,.6)
    k.rod(0,0,0,0,.010,0,.050,0x8a7c69,14)
    k.rod(0,.006,0,0,.074,0,.043,[0xd6cdbb,0xb8664a][v%2],14)
    k.rod(0,.074,0,0,.075,0,.038,0x2d231b,12)
    for(let i=0;i<11;i++) {
      const ring=i<7, leaf=k.group(0,.072,0,i*(ring?.898:1.571)+v,ring?.92:.36)
      leaf.sphere(0,ring?.050:.056,0,.0135,ring?.047:.055,.0065,i%2?0x568a58:0x77a365)
    }
  },
  tissue(k,v) {
    const g=k.group(0,0,0,-.2), hue=[0x5d93a0,0xcf8f86][v%2]
    k.shade(0,.0026,0,.31,.2,.55)
    g.box(0,.036,0,.206,.072,.106,hue)
    g.box(0,.0725,0,.206,.001,.106,0xe8e4da)
    g.box(0,.036,.0535,.118,.036,.001,0xeae6dc)
    g.box(0,.0735,0,.112,.001,.038,frame)
    for(let i=0;i<4;i++) g.box((i-1.5)*.021,.092+.007*(i%2),.003*(i%3-1),.034,.046,.005,0xf2f0ea,.24*(i%2?1:-1),.35*(i-1.5),.22*(1.5-i))
  },
  snack:sachet
}
const place=(k,name,x,z,v,ry=0)=>things[name](k.group(x,0,z,ry),v)

// An iPhone 11 lying face up, sometimes still showing its lock screen.
function phone(k,x,z,v,ry,lit) {
  const g=k.group(x,0,z,ry), color=[0x1b1f21,0xe6e5df,0x8e1f26,0xa7c9b4][v%4]
  g.plate(0,.0044,0,.0757,.1509,.0078,.0112,color,flat)
  g.mat('gloss').plate(0,.0086,0,.0738,.1490,.0007,.0104,0x050607,flat)
  if(!lit) return
  const glow=g.with({power:.5,standby:true})
  glow.plate(0,.00905,0,.0664,.1416,.0002,.0072,-0x1d3345,flat)
  g.plate(0,.0093,-.0688,.0330,.0048,.0002,.0022,0x050607,flat)
  const bright=g.with({power:1.3,standby:true})
  bright.box(0,.0093,-.0440,.030,.0002,.0105,-0xcfdce2)
  bright.box(0,.0093,-.0335,.024,.0002,.0022,-0x9fb2bc)
  for(let i=0;i<2;i++) glow.plate(0,.0093,.0020+i*.0165,.0590,.0142,.0002,.003,-0xa9b8bf,flat)
}

function clutter(k,v,kind) {
  const tall=['plant','tumbler','duck','tissue','coffee'], flat=['notebook','headphones','papers','snack']
  const a=tall[(v*3+1)%5], b=tall[(v*3+3)%5], front=flat[(v+(v>>2))%4], other=flat[(v+(v>>2)+2)%4]
  if(kind==='dual') {
    // The laptop fills the left. Keep only flat things in front of it.
    place(k,a,.645,-.215,v)
    if(front==='notebook'||front==='papers') place(k,front,.655,.13,v)
    else place(k,front,.645,.12,v)
    if(v%3) place(k,'mug',-.655,.22,v)
    phone(k,-.345,.255,v,1.3+.2*Math.sin(v),v%2===0)
    cable(k,[[-.27,.005,.25],[-.215,.003,.205],[-.185,.003,.05],[-.12,.003,-.262]],.002,edge)
  } else {
    place(k,a,-.60,-.21,v)
    if(v%4!==1) place(k,b,.575,-.225,v)
    place(k,front,-.56,.14,v)
    if(v%3) place(k,other,.61,.12,v)
    else place(k,'mug',.52,.03,v)
    if(v%2) phone(k,.425,.215,v,-.13,v%4===1)
  }
}

// Kai's own things: family photograph, office badge and an unfinished coffee.
function belongings(k,v) {
  const photo=k.group(.53,0,-.2,-.32)
  k.shade(.53,.0028,-.19,.32,.2,.6)
  const frameKit=photo.group(0,.004,0,0,-.2)
  frameKit.box(0,.087,0,.226,.182,.012,0x5a3a26)
  frameKit.box(0,.087,.0064,.202,.158,.001,0xeae4d6)
  frameKit.print('photo',0,.087,.0076,.186,.146)
  photo.box(0,.055,-.052,.036,.118,.004,0x3d291d,.33)
  // Badge face up. The lanyard loops back over itself towards the edge.
  const pass=k.group(-.545,0,.18,.3)
  k.shade(-.545,.0026,.18,.2,.24,.4)
  const loop=[[-.006,.004,-.047],[-.05,.003,-.09],[-.105,.003,-.07],[-.128,.003,.01],[-.098,.003,.09],[-.03,.003,.125],[.055,.003,.11],[.09,.003,.045],[.076,.004,-.03],[.035,.005,-.082],[.006,.005,-.047]]
  for(let i=1;i<loop.length;i++) {
    const [x,y,z]=loop[i-1],[u,,w]=loop[i], len=Math.hypot(u-x,w-z)
    pass.box((x+u)/2,y,(z+w)/2,len+.004,.0016,.012,0xe8683f,0,-Math.atan2(w-z,u-x))
  }
  pass.box(0,.006,-.045,.018,.005,.014,alloy)
  pass.box(0,.006,.010,.064,.003,.096,0xf4eee1)
  pass.print('badge',0,.0082,.010,.060,.090,-Math.PI/2)
  place(k,'coffee',.44,-.03,v)
  place(k,'notebook',.62,.13,v)
  phone(k,.395,.2,v,-.2,true)
}

// Larger belongings on the carpet, in desk coordinates.
function backpack(k,x,z,v,ry) {
  const c=[0x3b5566,0x8d4a34,0x4c5a45,0x34373c][v%4], g=k.group(x,0,z,ry,-.13)
  k.shade(x,.004,z,.56,.44,.62)
  const cloth=g.mat('fabric')
  cloth.pillow(0,.205,0,.290,.425,.180,3.4,c)
  cloth.pillow(0,.130,.078,.225,.205,.085,3.6,c)
  cloth.tube([[-.128,.10,.052],[-.122,.30,.060],[-.06,.392,.052],[.06,.392,.052],[.122,.30,.060],[.128,.10,.052]],.0035,shadeOf(c,.6),6,6)
  g.box(0,.212,.117,.15,.006,.007,edge)
  cable(g,[[-.042,.405,-.012],[-.034,.442,-.012],[.034,.442,-.012],[.042,.405,-.012]],.008,rubber)
  for(const s of [-1,1]) cable(g,[[s*.07,.36,-.076],[s*.094,.22,-.115],[s*.098,.08,-.095]],.017,rubber)
  g.box(.06,.155,.122,.034,.022,.004,0xe0d6bf)
}

function helmet(k,x,z,v,ry) {
  const c=[0xcf4b35,0xe6e2d6,0x2f6f63][v%3], g=k.group(x,0,z,ry)
  k.shade(x,.004,z,.44,.46,.65)
  g.soft(0,.142,-.008,.122,.128,.142,c)
  g.rod(0,.018,-.012,0,.075,-.012,.112,c,18)
  g.rod(0,.006,-.012,0,.022,-.012,.115,rubber,18)
  g.soft(0,.150,.004,.1250,.054,.140,0x11181c)
  for(const s of [-1,1]) g.rod(s*.112,.142,.012,s*.126,.142,.012,.018,steel,10)
}

// For a back-to-back pair, rotate the second desk by π, offset its centre by
// .79 m and pass sharedBack on that desk to tie it to the first desk's legs.
export function addDesk(kit,kind,screen,variant=0,{sharedBack=false,seat=true,second=4,personal=false}={}) {
  const v=Math.abs(variant|0)
  // Oak veneer on birch ply, edges left open, on a powder-coated frame.
  kit.mat('ply').plate(0,.7345,0,1.594,.784,.0270,.006,0xc9a877,flat)
  kit.mat('wood').plate(0,.7490,0,1.594,.784,.0020,.006,0xb58b5c,flat)
  for(const x of [-.713,.713]) {
    for(const z of sharedBack?[.31]:[-.31,.31]) {
      kit.box(x,.363,z,.048,.688,.048,frame)
      kit.box(x,.011,z,.055,.022,.055,rubber)
    }
    for(const y of [.072,.697]) kit.box(x,y,sharedBack?-.060:0,.049,.036,sharedBack?.792:.672,frame)
  }
  for(const z of [-.303,.284]) kit.box(0,.683,z,1.426,.048,.034,frame)
  kit.box(0,.565,-.302,1.18,.034,.107,frame)
  kit.box(0,.614,-.34,1.18,.083,.019,steel)
  if(!sharedBack) cable(kit,[[0,.563,-.31],[.386,.554,-.301],[.624,.482,-.306],[.69,.30,-.315],[.69,.006,-.32]],.005)
  const top=kit.group(0,.75,0)
  top.rod(0,.0001,-.36,0,.0015,-.36,.023,frame,10)
  const twin=kind==='dual'
  top.mat('fabric').plate(twin?.18:.015,.0012,.096,.660,.350,.0024,.008,0x34383a,flat)
  if(twin) dual(top,screen,second,v)
  else if(kind==='macbook') macbook(top,screen,v,false,personal)
  else imac(top,screen,v)
  const mouse=top.group(twin?.42:.24,.002,.111+.055*Math.sin(v*3),-.17)
  mouse.shade(0,.0011,0,.1,.15,.5)
  mouse.mat('gloss').pillow(0,.0105,0,.0575,.0215,.1135,2.7,0xeeeeea)
  if(personal) belongings(top,v)
  else clutter(top,v,kind)
  // Sixteen bays cycle through who left what behind.
  const bay=v%16
  if(personal||[0,2,5,9,12,15].includes(bay)) backpack(kit,personal?.47:-.47,.10,v,(personal?-.35:.3)+.1*Math.sin(v))
  if([1,7,10,12].includes(bay)&&!personal) helmet(kit,.49,.12,v,-.35)
  if([3,6,8,13].includes(bay)&&!personal) sandals(kit,.47,.17,v)
  if(seat) chair(kit.group(.108*Math.sin(v*5),0,.743+.117*Math.sin(v*1.8)),v,
    {jacket:[1,3,6,8,11,14].includes(bay)&&coats[[1,3,6,8,11,14].indexOf(bay)]})
}
