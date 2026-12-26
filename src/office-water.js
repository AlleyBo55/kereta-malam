// Rigid pantry fittings, in metres. All surfaces join the office light bake.
const porcelain=0xe6e8e4, coolGrey=0xb8c2c6, graphite=0x252e35, recess=0x151f27

// Profile adapted from gallon() in Jaga Minimarket's src/stores.ts.
// Each pair is [height, radius] in millimetres. Split the skin at the mould
// lines so the thin ribs pick up more light than the deep blue water.
function jug(k,x,y,z,yaw,mounted=false) {
  const at=k.group(x,y,z,yaw)
  const g=mounted ? at.group(0,.513,0,0,0,Math.PI) : at
  const plastic=g.mat('gloss')
  const ring=([h,r])=>Array.from({length:32},(_,i)=>{
    const a=i*Math.PI/16
    // The flat on the barrel seats the front label without floating corners.
    const front=h>=151 && h<=280 ? 106 : r
    return [Math.sin(a)*r/1000,h/1000,Math.min(front,Math.cos(a)*r)/1000]
  })
  const shell=(c,...rows)=>plastic.loft(rows.map(ring),c,false)
  const blue=0x3486b6, dense=0x1d608f, edge=0x77c0dd
  // Recessed base, standing ring and air space at the top of the cooler.
  plastic.loft([[8,93],[6,105],[0,118],[3,128],[13,134],[35,134],[42,130]].map(ring),
    mounted ? 0x89bfd3 : dense,false)
  plastic.rod(0,.008,0,0,.009,0,.093,mounted?0x98cbdc:blue,32)
  shell(mounted ? edge : blue,[42,130],[46,129])
  for(const h of [58,106,318,365]) {
    shell(dense,[h-12,129],[h-6,134],[h,137])
    shell(h===58&&mounted?0xa3d3e3:edge,[h,137],[h+9,137],[h+13,135])
    shell(blue,[h+13,135],[h+16,133],[h+22,129])
  }
  shell(blue,[80,129],[94,129])
  shell(blue,[128,129],[137,130],[151,131],[280,131],[291,130],[306,129])
  shell(blue,[340,129],[353,129])
  shell(mounted ? blue : 0x61a6c8,[387,129],[396,129],[411,126],[422,120],[433,110],[443,94])
  shell(mounted ? dense : 0x94c6d6,[443,94],[453,67],[460,41],[464,30],[480,28])
  plastic.loft([[480,28],[482,33],[488,33],[491,28],[513,28]].map(ring),edge)
  if(!mounted) {
    plastic.loft([[490,31],[495,31],[497,30],[501,31],[519,31],[522,28]].map(ring),0x144da3)
    plastic.rod(0,.495,0,0,.498,0,.0315,0x72a3d6,24)
  }
  g.mat('paper').plate(0,.215,.1065,.151,.093,.0016,.004,0xeef5f2)
  g.print('galon',0,.215,.108,.149,.090)
}

function taps(g) {
  const metal=g.mat('chrome'), trim=g.mat('gloss')
  // Slotted drip grid over a removable tray with a raised front lip.
  g.plate(0,.569,.335,.243,.026,.168,.011,graphite)
  g.box(0,.582,.345,.219,.003,.126,recess)
  for(let i=-9;i<=9;i++) metal.box(i*.011,.585,.345,.006,.003,.12,0x99a5a8)
  g.plate(0,.575,.419,.238,.021,.005,.008,coolGrey)
  for(const [s,c] of [[-1,0xc63229],[1,0x175db2]]) {
    const x=s*.059
    trim.rod(x,.795,.246,x,.795,.271,.032,coolGrey,16)
    trim.rod(x,.795,.268,x,.795,.354,.021,porcelain,16)
    trim.rod(x,.746,.346,x,.819,.346,.019,porcelain,16)
    trim.rod(x,.746,.346,x,.762,.346,.02,c,16)
    metal.rod(x,.732,.346,x,.747,.346,.010,0xaab4b6,12)
    g.rod(x,.731,.346,x,.734,.346,.007,recess,12)
    trim.rod(x,.814,.346,x,.828,.346,.011,c,12)
    trim.plate(x,.818,.375,.040,.011,.072,.005,c,.24)
    // The red lever has an additional child lock.
    if(s===-1) trim.box(x,.827,.367,.014,.012,.023,porcelain,.24)
    trim.plate(x,.706,.26,.033,.103,.011,.012,c,-.12)
    trim.rod(x,.902,.386,x,.902,.391,.009,graphite,12)
    g.with({power:3,standby:true}).sphere(x,.902,.391,.005,.005,.003,s<0?-0xff572b:-0x74e5ac)
  }
}

export function waterCooler(k) {
  const g=k.group(1.75,0,0)
  const body=g.mat('satin'), trim=g.mat('gloss')
  k.shade(1.75,.006,.21,.4,.4,.74)
  // Plinth, compressor cabinet and two cheeks flanking the open tap bay.
  g.mat('rubber').plate(0,.026,.201,.311,.052,.303,.015,graphite)
  body.plate(0,.303,.199,.336,.522,.334,.019,porcelain)
  body.plate(0,.707,.142,.336,.303,.22,.012,coolGrey)
  body.plate(0,.707,.252,.269,.301,.006,.016,graphite)
  for(const s of [-1,1]) body.plate(s*.149,.707,.306,.038,.306,.126,.009,porcelain)
  body.plate(0,.901,.2,.336,.108,.336,.019,porcelain)
  trim.plate(0,.902,.371,.276,.079,.03,.027,graphite)
  g.mat('brushed').plate(0,.902,.387,.052,.015,.002,.006,0x99aaaf)
  trim.plate(0,.954,.2,.34,.026,.34,.011,coolGrey)
  trim.rod(0,.964,.2,0,.984,.2,.095,graphite,28)
  trim.rod(0,.982,.2,0,.996,.2,.076,porcelain,28)
  g.mat('rubber').rod(0,.996,.2,0,.998,.2,.034,recess,20)
  // Storage door, pull and ventilation slots.
  g.plate(0,.352,.368,.292,.375,.01,.019,graphite)
  trim.plate(0,.352,.377,.284,.367,.016,.016,0xd7e0e2)
  g.plate(0,.497,.386,.18,.034,.007,.015,recess)
  g.mat('brushed').plate(0,.509,.394,.183,.014,.021,.006,coolGrey)
  for(let i=0;i<6;i++) g.box(0,.075+i*.013,.367,.222,.005,.003,graphite)
  taps(g)
  jug(g,0,.967,.2,-.08,true)
  for(const [x,z,angle] of [[1.415,.2,.22],[1.125,.23,-.32]]) {
    k.shade(x,.005,z,.39,.39,.68)
    jug(k,x,0,z,angle)
  }
}
