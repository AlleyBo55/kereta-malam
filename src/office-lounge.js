import { notebook } from './office-desks.js'
import { wordmark, plane } from './office-surfaces.js'

// The break area behind the first benches. The sofa and its low table sit on
// the right, the foosball table and unopened deliveries on the left.
const PI=Math.PI, ink=0x22292b, oak=0xba8154, chrome=0x99a3a1, steel=0x606c71
const rust=0xb8694a, piping=0x7e3f2b, teal=0x4d726e, cream=0xe3d8c3, card=0xb48a5c

// A box with rolled edges, for upholstery. r is the radius of the roll. Edges
// buried behind or below (front: only -Z shows) are left square.
function pad(k,x,y,z,w,h,d,r,c,{seam,front=false,top=false}={}) {
  const a=w/2-r,b=h/2-r,e=d/2-r
  k.box(x,y,z,w,2*b,2*e,c)
  k.box(x,y,z,2*a,h,2*e,c)
  k.box(x,y,z,2*a,2*b,d,c)
  for(const s of [-1,1])for(const t of [-1,1]) {
    if(!(front&&t>0)&&!(top&&s<0))k.rod(x-a,y+s*b,z+t*e,x+a,y+s*b,z+t*e,r,c,8)
    if(!(front&&t>0))k.rod(x+s*a,y-b,z+t*e,x+s*a,y+b,z+t*e,r,c,8)
    if(!(top&&t<0))k.rod(x+s*a,y+t*b,z-e,x+s*a,y+t*b,z+e,r,c,8)
    for(const u of [-1,1])if(!(front&&u>0)&&!(top&&t<0))k.sphere(x+s*a,y+t*b,z+u*e,r,r,r,c)
  }
  // Welt following the front face of the cushion.
  if(seam!=null)for(const s of [-1,1])
    k.rod(x-a,y+s*(h/2-.35*r),z-d/2+.27*r,x+a,y+s*(h/2-.35*r),z-d/2+.27*r,.0055,seam,4)
}

function couch(k) {
  // Local -Z is the front. It faces the table and the aisle.
  const g=k.group(5.16,0,8.32,PI/2)
  g.box(0,.205,.02,2.42,.13,.76,0x6b3827)
  for(const s of [-1,1]) {
    pad(g,s*1.17,.40,0,.21,.42,.86,.065,rust,{top:true})
    for(const a of [-1,1])g.rod(s*1.08,0,.33*a,s*1.1,.15,.31*a,.021,ink,10)
  }
  pad(g,0,.53,.352,2.2,.66,.17,.07,rust,{top:true})
  for(let i=-1;i<=1;i++) {
    const x=i*.712
    pad(g,x,.35,-.08,.70,.17,.72,.06,0xc77b57,{seam:piping,front:true})
    g.soft(x,.425,-.09,.29,.026,.28,0xc77b57)
    const back=g.group(x,.64,.205,0,.17)
    pad(back,0,0,0,.69,.44,.19,.085,0xc1734f,{seam:piping,front:true,top:true})
    // Stitched channels across each back cushion.
    for(const y of [-.055,.07])back.rod(-.30,y,-.0945,.30,y,-.0945,.004,piping,4)
  }
  const teals=g.group(.83,.62,-.045,-.2,.33,.18)
  teals.soft(0,0,0,.19,.19,.051,teal)
  pad(teals,0,0,0,.37,.37,.056,.027,teal)
  const mustard=g.group(-.42,.60,-.035,.14,.36,-.28)
  mustard.soft(0,0,0,.17,.17,.050,0xc99845)
  pad(mustard,0,0,0,.33,.33,.054,.026,0xc99845)
  // Knitted throw folded over one arm and trailing onto the seat.
  const wool=(x,y,z,w,h,d,rz=0)=>{
    g.box(x,y,z,w,h,d,cream,0,0,rz)
    for(const s of [-1,0,1])g.box(x,y,z+s*d*.29,w+.002,h+.002,.028,s?0x8b9d92:0xb8694a,0,0,rz)
  }
  wool(-1.17,.624,-.1,.22,.018,.52)
  g.rod(-1.265,.603,-.36,-1.265,.603,.16,.022,cream,10)
  g.rod(-1.075,.603,-.36,-1.075,.603,.16,.022,cream,10)
  wool(-1.286,.42,-.1,.016,.37,.52)
  wool(-1.052,.52,-.1,.016,.16,.52,.08)
  wool(-.93,.444,-.1,.25,.016,.52,-.03)
  for(let i=0;i<14;i++)g.rod(-1.286,.24,-.35+i*.0385,-1.29,.185,-.352+i*.039,.005,cream,4)
}

function lowTable(k) {
  const g=k.group(3.6,0,8.3)
  g.rod(0,.424,0,0,.449,0,.57,oak,32)
  g.rod(0,.41,0,0,.424,0,.54,0x7d5437,24)
  g.rod(0,.385,0,0,.41,0,.3,ink,20)
  for(let i=0;i<3;i++)g.group(0,0,0,.5+i*2.094).rod(.25,.40,0,.44,0,0,.021,ink,10)
  const t=g.group(0,.449,0)
  // Somebody's laptop, open towards the beanbags and still on Slack.
  const lap=t.group(-.23,0,.15,-1.12)
  notebook(lap,4,0x858f94)
  // Two pizza boxes, last night's on the bottom.
  const pizza=t.group(.19,0,-.2,.3)
  pizza.shade(0,.002,0,.52,.52,.55)
  for(const [y,ry,c] of [[.021,.11,0x9c774d],[.063,-.05,card]]) {
    const b=pizza.group(0,y,0,ry)
    b.box(0,0,0,.335,.038,.335,c)
    b.box(0,.012,.168,.337,.003,.002,0x6d5032)
    b.box(0,.012,-.168,.337,.003,.002,0x6d5032)
  }
  pizza.print('pizza',0,.083,0,.328,.328,-PI/2,-.05)
  const can=(x,z,c)=>{
    t.shade(x,.002,z,.12,.12,.55)
    t.rod(x,.004,z,x,.112,z,.032,c,14)
    t.rod(x,.112,z,x,.119,z,.028,0xb4bcbf,14)
    t.rod(x,.119,z,x,.121,z,.024,0x7d888c,12)
    t.box(x+.006,.123,z,.022,.002,.012,0xc8cfd1)
    t.rod(x,.045,z,x,.062,z,.0326,0xe6ddcc,14)
  }
  can(-.13,-.33,0xb5372c);can(-.24,-.25,0x2d6f54);can(.42,.02,0xb5372c)
  // One has been knocked over.
  t.rod(-.42,.033,-.12,-.36,.033,-.21,.032,0x315f9b,14)
  t.rod(-.36,.033,-.21,-.356,.033,-.216,.028,0xb4bcbf,14)
  for(const [x,z,c] of [[.45,.17,0xe8dfcf],[-.03,.46,teal]]) {
    t.shade(x,.002,z,.15,.15,.55)
    t.rod(x,.003,z,x,.092,z,.038,c,16)
    t.rod(x,.0915,z,x,.093,z,.032,0x2b1a12,14)
    t.rod(x+.036,.07,z,x+.062,.058,z,.006,c,6)
    t.rod(x+.062,.058,z,x+.06,.032,z,.006,c,6)
    t.rod(x+.06,.032,z,x+.035,.022,z,.006,c,6)
  }
  // An unfinished hand of cards. Two places are still dealt.
  const suits=[0xb93b32,0x1f2a2d]
  const playing=(x,z,a,i,up=true,y=.002)=>{
    const q=t.group(x,y,z,a)
    q.box(0,0,0,.055,.0012,.083,up?0xf0ebdf:0x9d3f36)
    if(up)for(const s of [-1,1])q.box(s*.015,.0009,s*.026,.009,.0006,.013,suits[i%2])
    else q.box(0,.0009,0,.043,.0006,.071,0xd5b596)
  }
  for(let i=0;i<5;i++) {
    playing(.17+.026*i,.36-.006*(i-2)**2,.24-.12*i,i,true,.002+i*.0014)
    playing(-.46+.017*i,.06+.0*i,.95-.13*i,i,false,.002+i*.0014)
  }
  for(let i=0;i<4;i++)playing(.17+.007*i,.13+.013*(i%2),i*.6,i,true,.002+i*.0014)
  const deck=t.group(.29,0,.12,.2)
  deck.box(0,.012,0,.056,.024,.084,0xe5dfd0);deck.box(0,.025,0,.056,.002,.084,0x9d3f36)
}

function beanbag(k,x,z,face,c,dark,s=1) {
  // Local -Z is the open side. The upright sack leans back and its filling has
  // slumped forward into a wide foot.
  const g=k.group(x,0,z,face)
  const body=g.group(0,.25*s,.07*s,0,.34)
  g.soft(0,.135*s,-.02*s,.465*s,.165*s,.455*s,c,-.04)
  g.soft(0,.20*s,.0,.455*s,.265*s,.425*s,c,.12)
  body.soft(0,0,0,.41*s,.55*s,.35*s,c)
  // Each panel seam follows one meridian from the floor to the gathered top.
  const seam=(m,phi,a,b,d,lo,hi,n)=>{
    let old
    for(let i=0;i<=n;i++) {
      const t=lo+(hi-lo)*i/n
      const q=[Math.cos(t)*Math.sin(phi)*a*s,Math.sin(t)*b*s,Math.cos(t)*Math.cos(phi)*d*s]
      if(old)m.rod(...old,...q,.0045,dark,4)
      old=q
    }
  }
  for(let i=0;i<5;i++) {
    seam(body,i*1.257,.41,.55,.35,-.1,1.47,9)
  }
  // Gathered neck, knotted off with a carrying loop.
  for(let i=0;i<6;i++)body.rod(.09*Math.sin(i)*s,.525*s,.08*Math.cos(i)*s,.022*Math.sin(i)*s,.563*s,.02*Math.cos(i)*s,.012*s,c,5)
  body.rod(0,.545*s,0,0,.60*s,0,.026*s,dark,9)
  body.rod(-.02*s,.585*s,0,-.05*s,.555*s,.10*s,.009,dark,5)
  body.rod(-.05*s,.555*s,.10*s,.03*s,.545*s,.09*s,.009,dark,5)
}

function guitar(k) {
  const g=k.group(5.36,0,6.68,-1.0)
  for(const s of [-1,1]) {
    g.rod(0,.42,-.1,s*.19,.012,.13,.011,ink,8)
    g.rod(s*.12,.165,.03,s*.12,.165,.17,.011,ink,8)
    g.rod(s*.12,.165,.165,s*.12,.2,.175,.012,0x3a4043,8)
  }
  g.rod(0,.42,-.1,0,.012,-.27,.011,ink,8)
  g.rod(0,.42,-.1,0,.70,-.1,.010,ink,8)
  // Lean the body back against the yoke.
  const b=g.group(0,.17,.09,0,-.17)
  const disc=(x,y,r,z0,z1,c,n=28)=>b.rod(x,y,z0,x,y,z1,r,c,n)
  for(const [z0,z1,o,c] of [[-.046,.046,0,0x6d3a20],[.046,.05,-.004,0xd9a05c]]) {
    disc(0,.2,.198+o,z0,z1,c)
    disc(0,.445,.146+o,z0,z1,c)
    b.box(0,.33,(z0+z1)/2,.262+2*o,.2,z1-z0,c)
  }
  disc(0,.36,.058,.05,.0512,0x7a4425,22)
  disc(0,.36,.049,.05,.052,0x17100c,22)
  b.soft(.078,.285,.0503,.036,.068,.002,0x3a2116,0,0,.35)
  b.box(0,.165,.054,.17,.024,.010,0x2b1912)
  b.box(0,.168,.061,.076,.004,.005,0xe8dfcb)
  b.box(0,.745,.052,.054,.67,.022,0x7d4a2a)
  b.box(0,.70,.064,.052,.60,.005,0x271a15)
  for(let i=0;i<14;i++)b.box(0,.985-.6*(1-Math.pow(.944,i+1)),.0672,.051,.003,.002,0xc5c9c2)
  for(const y of [.86,.79,.73])b.rod(0,y,.0665,0,y,.0675,.006,cream,8)
  const head=b.group(0,1.08,.049,0,-.2)
  head.box(0,.075,0,.074,.17,.017,0x5a301c)
  for(const s of [-1,1])for(let i=0;i<3;i++) {
    head.rod(s*.036,.03+i*.047,-.002,s*.058,.03+i*.047,-.002,.004,chrome,6)
    head.sphere(s*.064,.03+i*.047,-.002,.011,.013,.006,cream)
  }
  for(let i=0;i<6;i++)b.rod(-.028+i*.0112,.168,.065,-.019+i*.0076,1.075,.0688,.0009,0xd6cfb8,4)
}

function shelf(k) {
  // Low magazine rack along the timber wall, open side to the aisle.
  const g=k.group(5.56,0,10.42,-PI/2)
  for(const y of [.06,.37,.68])g.box(0,y,0,1.12,.026,.32,oak)
  for(const x of [-.55,0,.55])g.box(x,.37,0,.026,.62,.32,0x9c6a43)
  g.box(0,.37,-.153,1.1,.62,.012,0x5e4332)
  for(const x of [-.5,.5])g.box(x,.024,0,.05,.048,.28,ink)
  const hues=[0xb8694a,0x35565c,0xd2a550,0xe3d8c3,0x6f7f6c,0x7c3d3a,0x34405a]
  let n=0
  for(const [x0,x1,y] of [[-.525,-.12,.383],[.03,.4,.073],[.03,.31,.383]]) {
    for(let x=x0;x<x1;n++) {
      const w=.017+.011*(n*7%4)/2, h=.19+.022*(n*5%4), c=hues[n*3%7]
      g.box(x+w/2,y+h/2,.01+.006*(n%3),w-.002,h,.205,c)
      g.box(x+w/2,y+h*.76,.1138+.006*(n%3),w-.003,.013,.001,n%2?cream:ink)
      x+=w
    }
  }
  // One leaning book, then loose magazines and a board game underneath.
  g.box(-.075,.495,.02,.022,.215,.19,0x35565c,0,0,.24)
  g.box(.365,.49,.02,.02,.21,.19,0xd2a550,0,0,.3)
  for(let i=0;i<6;i++)g.box(-.29+.006*(i%3),.081+i*.012,.012,.3,.010,.23,hues[(i*4+1)%7],0,.05*Math.sin(i*4))
  g.box(-.27,.187,.01,.29,.06,.24,0x2f6b60);g.box(-.27,.187,.131,.16,.026,.002,cream)
  const top=g.group(0,.693,0)
  top.shade(-.37,.002,0,.3,.26,.5);top.shade(.36,.002,0,.26,.26,.5)
  // Office trophy for the fastest foosball round.
  top.box(-.37,.02,0,.095,.04,.095,ink)
  top.box(-.37,.021,.048,.06,.017,.002,0xd2a550)
  top.rod(-.37,.04,0,-.37,.095,0,.012,0xc79a45,10)
  top.sphere(-.37,.145,0,.045,.056,.045,0xd2a550)
  top.rod(-.37,.16,0,-.37,.196,0,.047,0xd2a550,18)
  top.rod(-.37,.1965,0,-.37,.1975,0,.04,0x5c4420,16)
  for(const s of [-1,1]) {
    top.rod(-.37+s*.043,.182,0,-.37+s*.074,.168,0,.005,0xd2a550,6)
    top.rod(-.37+s*.074,.168,0,-.37+s*.04,.12,0,.005,0xd2a550,6)
  }
  const photo=top.group(-.05,.09,.0,.18,-.16)
  photo.box(0,0,0,.21,.17,.014,ink);photo.print('photo',0,0,.008,.19,.15)
  top.rod(.36,0,0,.36,.10,0,.055,0xd8d0bf,18)
  top.rod(.36,.10,0,.36,.102,0,.047,0x30261c,16)
  for(let i=0;i<9;i++) {
    const a=i*2.4,r=.05+.045*(i%4)/3,y=.115+.012*(13-i)
    const x=.36+Math.cos(a)*r,z=Math.sin(a)*r
    top.rod(.36,.1,0,x,y,z,.0025,0x53663c,4)
    top.group(x,y,z,-a,0,-.5).sphere(.022,0,0,.038,.006,.025,i%2?0x5d8a4a:0x477252)
  }
}

function lamp(k) {
  const x=5.33,z=9.72
  k.rod(x,0,z,x,.022,z,.145,ink,20)
  k.rod(x,.022,z,x,1.5,z,.011,0x8a6a3c,10)
  k.with({power:4}).rod(x,1.31,z,x,1.6,z,.165,-0xc98d4c,30)
  // Lit fabric, with the rims in shade and the hot spot inside.
  for(const y of [1.312,1.6])k.rod(x,y-.004,z,x,y+.004,z,.168,0x9b7748,30)
  k.with({power:46}).rod(x,1.602,z,x,1.606,z,.13,-0xffc98a,24)
  k.rod(x+.05,1.31,z,x+.05,1.17,z,.002,0xcaa368,4)
  k.sphere(x+.05,1.165,z,.008,.008,.008,0xcaa368)
}

function pendants(k) {
  for(const [x,z,y] of [[3.42,8.52,2.12],[3.83,8.24,1.97],[3.4,8.0,2.28]]) {
    k.rod(x,y+.13,z,x,3.48,z,.006,ink,6)
    k.rod(x,y+.12,z,x,y+.17,z,.022,0x9b7748,12)
    // A spun shade, stepped from a narrow collar to a wide lip.
    for(let i=0;i<5;i++)k.rod(x,y+.112-i*.024,z,x,y+.138-i*.024,z,.042+.021*i,0x9a5c39,22)
    k.rod(x,y+.012,z,x,y+.018,z,.13,0xc98a55,24)
    k.with({power:52}).sphere(x,y+.012,z,.066,.052,.066,-0xffb966)
  }
}

function festoon(k) {
  const ends=[[5.78,3.12,6.45],[1.62,2.99,7.45],[5.78,3.12,8.6],[1.62,2.99,9.75],[5.78,3.12,10.8]]
  for(let i=1;i<ends.length;i++) {
    const a=ends[i-1],b=ends[i], n=14
    const at=j=>{const t=j/n;return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-1.24*t*(1-t),a[2]+(b[2]-a[2])*t]}
    for(let j=0;j<n;j++) {
      k.rod(...at(j),...at(j+1),.0045,0x15191b,3)
      if(j%2) {
        const [x,y,z]=at(j)
        k.rod(x,y+.004,z,x,y-.032,z,.012,0x15191b,6)
        k.with({power:24}).rod(x,y-.032,z,x,y-.072,z,.0175,-0xffb35c,7)
      }
    }
  }
  for(const p of ends)k.rod(p[0],p[1]-.01,p[2],p[0],p[1]+.05,p[2],.008,chrome,6)
}

function foosball(k) {
  const g=k.group(-2.8,0,9.75,.05), wood=0x4a3329, red=0xb8392f, blue=0x2d5f94
  for(const s of [-1,1])for(const t of [-1,1]) {
    g.rod(s*.60,.68,t*.27,s*.66,.03,t*.33,.034,ink,12)
    g.rod(s*.66,0,t*.33,s*.66,.035,t*.33,.042,0x14181a,12)
    g.box(s*.675,.80,t*.355,.055,.27,.055,wood)
  }
  for(const s of [-1,1]) {
    g.rod(s*.63,.27,-.3,s*.63,.27,.3,.015,steel,8)
    g.box(0,.80,s*.355,1.4,.25,.035,wood)
    g.box(0,.928,s*.355,1.41,.012,.048,0x8a5b3b)
    g.box(s*.69,.80,0,.035,.25,.72,wood)
    g.box(s*.69,.928,0,.048,.012,.75,0x8a5b3b)
    g.box(0,.80,s*.374,1.12,.05,.002,s>0?rust:blue)
    // Goal mouth, ball return and the abacus of ten beads.
    g.box(s*.671,.812,0,.003,.075,.2,0x080b0c)
    g.box(s*.709,.755,0,.004,.075,.115,0x080b0c)
    for(const t of [-.17,.17])g.rod(s*.69,.934,t,s*.69,.985,t,.005,chrome,6)
    g.rod(s*.69,.978,-.17,s*.69,.978,.17,.004,chrome,6)
    for(let i=0;i<10;i++) {
      const z=-.15+i*.0225+(i>(s>0?5:3)?.09:0)
      g.rod(s*.69,.978,z,s*.69,.978,z+.018,.013,s>0?red:blue,6)
    }
  }
  g.box(0,.69,0,1.36,.04,.70,ink)
  g.box(0,.768,0,1.345,.012,.675,0x3e8452)
  g.box(0,.7748,0,.006,.0015,.675,0xdce6d5)
  for(let i=0;i<24;i++) {
    const a=i*PI/12
    g.box(.105*Math.cos(a),.7749,.105*Math.sin(a),.006,.0015,.029,0xdce6d5,0,-a)
  }
  for(const s of [-1,1]) {
    g.box(s*.47,.7748,0,.006,.0015,.36,0xdce6d5)
    for(const t of [-.18,.18])g.box(s*.57,.7748,t,.205,.0015,.006,0xdce6d5)
  }
  // Goalkeepers at the ends, then the interleaved lines of three and five.
  ;[1,2,3,5,5,3,2,1].forEach((n,i)=>{
    const x=(i-3.5)*.168, team=[0,0,1,0,1,0,1,1][i], side=team?-1:1, c=team?blue:red
    const slide=.022*Math.sin(i*2.7), tilt=.33*Math.sin(i*4.1)
    g.rod(x,.872,-.43+slide,x,.872,.43+slide,.0075,0xc2cbcd,8)
    g.rod(x,.872,side*.43+slide,x,.872,side*.545+slide,.0165,0x15191b,8)
    g.rod(x,.872,side*.52+slide,x,.872,side*.548+slide,.0195,0x15191b,8)
    for(const s of [-1,1])g.rod(x,.872,s*.373,x,.872,s*.383,.019,0x22292b,6)
    const gap=n===5?.118:n===3?.18:.22
    for(let j=0;j<n;j++) {
      const p=g.group(x,.872,(j-(n-1)/2)*gap+slide,0,0,tilt)
      p.box(0,-.01,0,.02,.062,.034,c)
      p.box(0,-.058,0,.015,.045,.026,team?0xe4e2d8:0x23282a)
      p.box(0,-.082,0,.029,.018,.024,0x14181a)
      p.sphere(0,.037,0,.0145,.0165,.0145,0xc58d66)
      p.box(0,.050,0,.021,.012,.021,0x231c19)
    }
  })
  g.soft(.09,.790,.115,.016,.016,.016,0xf1eadb)
  // The loser's coffee was left on the rail.
  g.rod(-.66,.934,.355,-.66,1.02,.355,.034,0xe8dfcf,14)
  g.rod(-.66,1.02,.355,-.66,1.03,.355,.037,0x2c2623,14)
}

function deliveries(k) {
  // Monitors and swag that nobody has unpacked, beside the window mullions.
  const parcel=(x,y,z,w,h,d,ry,c,label=true)=>{
    const g=k.group(x,y,z,ry)
    g.box(0,h/2,0,w,h,d,c)
    g.box(0,h+.0007,0,.052,.0015,d+.003,0xd4b67f)
    for(const s of [-1,1])g.box(0,h-.05,s*(d/2+.0007),.052,.1,.0015,0xd4b67f)
    g.box(0,h+.0004,0,.003,.0025,d,0x6d4e30)
    if(label) {
      g.print('label',w*.17,h*.5,d/2+.003,.2,.117)
      g.print('label',w/2+.003,h*.52,.02,.18,.105,0,PI/2)
    }
    // Hand holes cut in both short sides.
    for(const s of [-1,1])g.box(s*(w/2+.0004),h*.79,0,.002,.028,.085,0x3a281a)
  }
  parcel(-5.28,0,10.42,.74,.46,.52,.06,card)
  parcel(-5.25,.462,10.45,.62,.40,.44,-.09,0xa57d51)
  parcel(-5.32,.864,10.44,.38,.24,.31,.2,0xc09868)
  parcel(-5.14,0,9.93,.48,.32,.36,.32,0xbe9563)
  // Open carton with the packing still in it.
  const o=k.group(-4.6,0,10.55,-.22)
  o.box(0,.012,0,.46,.02,.36,0x8c683f)
  for(const s of [-1,1]) {
    o.box(s*.226,.15,0,.008,.3,.36,card);o.box(0,.15,s*.176,.46,.3,.008,card)
    o.box(s*.292,.262,0,.155,.007,.35,0xc79f70,0,0,s*-.52)
    o.box(0,.245,s*.234,.44,.007,.15,0xc79f70,s*.8)
  }
  for(let i=0;i<9;i++)o.sphere(-.18+.36*((i*.618)%1),.22+.018*(i%3),-.13+.26*((i*.377)%1),.07,.05,.062,i%3?0xddd7c8:0xc9c2b2)
  o.box(.06,.285,.02,.17,.13,.017,0x2c3336,.12,.4,.1)
}

export function lounge(k,root,look) {
  couch(k)
  lowTable(k)
  beanbag(k,2.12,7.62,-2.35,0x39696b,0x234447,1.02)
  beanbag(k,2.2,9.22,-1.05,0xc7943f,0x835c22)
  guitar(k)
  shelf(k)
  lamp(k)
  pendants(k)
  festoon(k)
  // Acoustic slats over dark felt, with the company mark above the sofa.
  k.box(5.915,1.65,8.57,.03,3.3,4.98,0x2a2522)
  for(let i=0;i<42;i++) k.box(5.86,1.65,6.14+i*.119,.082,3.3,.075,oak)
  k.box(5.85,.05,8.57,.13,.1,4.98,ink)
  plane(root,5.78,1.76,8.44,2.84,.71,look.sign(wordmark(),{lit:1.5,cut:true}),-PI/2)
  foosball(k)
  deliveries(k)
}
