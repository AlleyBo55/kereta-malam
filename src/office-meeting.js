import { sprintBoard, paint, plane } from './office-surfaces.js'
import { notebook } from './office-desks.js'
import { sandals } from './office-sandals.js'

const PI=Math.PI, ink=0x22292b, oak=0xba8154, chrome=0x99a3a1, alloy=0xb7c1c4, rubber=0x13181b
const steel=0x606c71, white=0xe4e3da
const sticky=[0xf3cf55,0xef9fa8,0x97cfc2,0xf0a35e]
// +Z is the outside of the backrest. A moulded shell on splayed timber legs.
// One moulded shell from the seat's front lip up over the back, on oak legs.
function meetingChair(k,x,z,ry,color) {
  const g=k.group(x,0,z,ry)
  const line=[[.232,.424,.170],[.226,.444,.200],[.190,.450,.222],[.10,.442,.232],[0,.434,.234],[-.09,.434,.230],[-.150,.446,.222],[-.190,.480,.212],[-.212,.535,.204],[-.232,.62,.206],[-.252,.70,.206],[-.268,.765,.186],[-.274,.800,.140]]
  g.loft(line.map(([d,y,w],i)=>{
    const a=line[Math.max(0,i-1)],b=line[Math.min(line.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])
    // Across the shell the sides curl up from the seat and round the sitter.
    const ny=(a[0]-b[0])/l, nd=(b[1]-a[1])/l, curl=i<2?.010:.034, t=.0055
    return Array.from({length:34},(_,j)=>{
      const top=j<17, u=top?j/16*2-1:1-(j-17)/16*2, lift=curl*Math.abs(u)**3+(top?t:-t)*(1-.75*Math.abs(u)**10)
      return [u*w,y+ny*lift,-(d+nd*lift)]
    })
  }),color,true)
  g.mat('fabric').pillow(0,.452,-.030,.350,.022,.330,4,0x39474a)
  g.plate(0,.428,0,.25,.25,.012,.03,ink,-Math.PI/2)
  for(const a of [-1,1])for(const b of [-1,1]) {
    g.tube([[a*.105,.424,b*.105],[a*.150,.27,b*.150],[a*.212,.004,b*.212]],.0135,oak,10,3)
    g.rod(a*.212,0,b*.212,a*.2115,.006,b*.2115,.015,ink,10)
  }
  g.rod(-.166,.215,-.166,.166,.215,.166,.005,ink,8)
  g.rod(.166,.215,-.166,-.166,.215,.166,.005,ink,8)
}

const laptop=(k,x,z,ry,index)=>notebook(k.group(x,.778,z,ry),index,index?0x5b6064:undefined)

function cup(k,x,z,band) {
  k.shade(x,.7787,z,.15,.15,.55)
  k.rod(x,.778,z,x,.884,z,.036,0xe0d8c6,14)
  k.rod(x,.808,z,x,.856,z,.038,band,14)
  k.rod(x,.884,z,x,.893,z,.04,ink,14)
}

function whiteboard(k) {
  const x=3.3,z=1.15,ry=-.3, g=k.group(x,0,z,ry), y=1.36
  g.box(0,y,0,1.79,1.02,.026,0xcdd2d0)
  for(const s of [-1,1]) {
    g.box(0,y+s*.505,.005,1.81,.025,.042,alloy)
    g.box(s*.892,y,.005,.025,1.03,.042,alloy)
    g.box(s*.892,y+.505,.005,.034,.034,.047,ink)
    g.box(s*.892,y-.505,.005,.034,.034,.047,ink)
    // Uprights, long feet and locking castors.
    g.box(s*.86,.99,-.028,.036,1.8,.03,steel)
    g.box(s*.86,.1,0,.045,.036,.52,steel)
    for(const e of [-1,1]) {
      g.rod(s*.86,.055,e*.235,s*.86,.09,e*.235,.013,chrome,8)
      g.rod(s*.86-.014,.032,e*.235,s*.86+.014,.032,e*.235,.032,rubber,14)
    }
  }
  g.box(0,.3,-.028,1.7,.03,.025,steel)
  g.print('whiteboard',0,y,.0145,1.75,.98)
  g.box(.06,y-.512,.052,.92,.01,.078,alloy)
  g.box(.06,y-.503,.089,.92,.022,.006,alloy)
  for(const [i,c] of [0x235bab,0xc5362c,0x22784d,0x26343c].entries()) {
    const u=-.27+i*.135, r=y-.497
    g.rod(u,r,.052,u+.082,r,.052+(i%2?.009:-.006),.0085,white,8)
    g.rod(u+.082,r,.052+(i%2?.009:-.006),u+.115,r,.052+(i%2?.013:-.01),.0093,c,8)
  }
  g.box(.37,y-.489,.052,.115,.034,.048,0x2f4f55)
  g.box(.37,y-.504,.052,.115,.008,.05,white)
  g.print('note1',.79,y+.415,.0165,.09,.09,0,0,-.07)
}

function glassNotes(k) {
  // Paper stands just proud of the aisle side, clear of the screen's sight line.
  const note=(z,y,i,name,tilt)=>{
    const g=k.group(2.014,y,z,-PI/2,-.035,tilt)
    g.box(0,0,0,.096,.096,.002,sticky[i%4])
    if(name) g.print(name,0,0,.0022,.095,.095)
    else for(let j=0;j<3;j++) g.box(-.008+.005*(j%2),.02-j*.019,.0016,.052-.013*((i+j)%3),.004,.001,0x4b463b)
  }
  const names={2:'note0',7:'note2',11:'note3'}
  let n=0
  for(let row=0;row<4;row++)for(let i=0;i<5;i++) {
    if((row*3+i*5)%7===3||row===3&&i>2) continue
    note(-5.0-i*.128-(i>2?.085:0)+.012*Math.sin(n*3.7),1.92-row*.124+.007*Math.cos(n*5),n+(row>1?1:0),names[n],.09*Math.sin(n*2.3))
    n++
  }
  for(let i=0;i<4;i++) note(-.35-i*.127,1.92+.013*Math.sin(i*5),i+1,i===1?'note1':null,.08*Math.sin(i*4.1))
  // The one that fell off.
  k.box(1.86,.004,-5.95,.096,.002,.096,sticky[1],0,.7)
}

export function meeting(k,root,rnd,look) {
  // Floor-to-ceiling clear glass encloses a six-seat product review room.
  const x=2.03,z=-3.19
  plane(root,x,1.53,z,6.5,3,look.glass,-PI/2)
  for(const end of [-6.45,.07]){
    plane(root,3.98,1.53,end,3.92,3,look.glass)
    for(const u of [x,3.3,4.57,5.88])k.box(u,1.56,end,.052,3.14,.062,ink)
    for(const y of [.056,1.24,1.3,2.97])k.box(3.99,y,end,3.96,y===2.97?.15:y<1?.034:.012,.026,y>1&&y<2?chrome:ink)
  }
  for(let i=0;i<=5;i++) k.box(x,1.56,-6.45+i*1.304,.058,3.14,.045,ink)
  for(const y of [.05,1.24,1.3,2.97])k.box(x,y,z,.026,y===2.97?.15:y<1?.034:.012,6.52,y>1&&y<2?chrome:ink)
  k.rod(1.975,.95,-1.48,1.975,1.6,-1.48,.017,chrome,12)
  for(const y of [1,1.55]) k.rod(1.975,y,-1.48,2.03,y,-1.48,.009,chrome)

  // Table with rounded ends, splayed steel legs and a central cable port.
  const cx=3.98
  k.box(cx,.758,z,1.18,.038,3.02,oak)
  k.box(cx,.736,z,1.06,.008,2.9,0x6d4a30)
  for(const s of [-1,1]) {
    k.box(cx,.758,z+s*1.6,.82,.038,.18,oak)
    for(const e of [-1,1]) {
      k.rod(cx+e*.41,.739,z+s*1.51,cx+e*.41,.777,z+s*1.51,.18,oak,24)
      k.rod(cx+e*.3,.735,z+s*1.12,cx+e*.46,.01,z+s*1.4,.025,ink,8)
    }
    k.box(cx,.715,z+s*1.12,.66,.03,.06,ink)
  }
  k.box(cx,.7785,z+.02,.12,.003,.32,ink)
  for(let i=-1;i<=1;i++) k.box(cx,.7805,z+.02+i*.09,.07,.001,.05,steel)
  k.rod(cx,.74,z+.02,cx+.03,.01,z+.05,.018,rubber,8)
  // Six seats. Whoever left last did not tuck theirs in.
  const shells=[0x4d726e,0x9d5c3f,0x4d726e,0x47545a,0x4d726e,0x9d5c3f]
  let n=0
  for(const s of [-1,1])for(let i=-1;i<=1;i++) {
    const out=s<0&&i===1
    meetingChair(k,cx+s*(out?1.27:.86+.04*(i&1)),z+i*1.02+(out?.12:0),out?-.72:s*1.55+i*.11,shells[n++])
  }
  laptop(k,3.66,z+.62,-PI/2+.21,2)
  laptop(k,3.68,z-.93,-PI/2-.13,0)
  const power=[[3.79,.785,z+.62],[3.89,.782,z+.4],[3.96,.782,z+.13]]
  for(let i=1;i<3;i++) k.rod(...power[i-1],...power[i],.0028,0xd8dbd8,5)
  k.shade(4.06,.7787,z-.45,.3,.3,.55)
  k.rod(4.06,.778,z-.45,4.06,.8,z-.45,.078,ink,20)
  k.rod(4.06,.8,z-.45,4.06,.807,z-.45,.068,0x39474a,20)
  k.rod(4.06,.807,z-.45,4.06,.8085,z-.45,.012,-0x7affaf,10)
  cup(k,3.86,z+.99,0xb3552f);cup(k,3.92,z-1.27,0x59747c)
  cup(k,4.36,z+.37,0xb39954);cup(k,4.31,z-.68,0x6c8270)
  for(const [u,v,a] of [[4.3,.83,.3],[4.25,.87,-.2],[4.32,-.99,1.3]]) k.box(u,.7795+.0007*(v>.85?1:0),z+v,.297,.0012,.21,0xddd8c9,0,a)
  k.print('okr',4.29,.7806,z+1.2,.16,.225,-PI/2,1.25)
  for(const [i,c] of [0x235bab,0xc5362c,0x22784d].entries()) {
    const u=3.79+i*.03,v=z-.34+i*.052,a=.5+i*.65
    k.rod(u,.787,v,u+.09*Math.cos(a),.787,v+.09*Math.sin(a),.0085,white,8)
    k.rod(u+.09*Math.cos(a),.787,v+.09*Math.sin(a),u+.125*Math.cos(a),.787,v+.125*Math.sin(a),.0093,c,8)
  }

  // Review display, conference camera and the sprint wall.
  k.box(4,1.73,-6.4,2.44,1.55,.055,ink)
  k.screen(4,1.73,-6.367,2.35,1.47,3)
  k.box(4,.915,-6.39,.62,.06,.065,ink)
  k.rod(4,.915,-6.357,4,.915,-6.352,.017,steel,12)
  plane(root,5.91,1.66,z,2.62,1.31,look.sign(sprintBoard(rnd),{rough:.35}),-PI/2)
  k.box(5.925,1.66,z,.02,1.36,2.67,steel)
  for(const [name,v,w,h] of [['okr',-.62,.52,.74],['poster',-1.32,.52,.74],['line',-5.35,.6,.855]]) {
    k.box(5.931,1.68,v,.017,h+.035,w+.035,name==='poster'?oak:ink)
    k.print(name,5.921,1.68,v,w,h,0,-PI/2)
  }
  const sign=look.sign(paint(512,128,c=>{
    c.fillStyle='#222a2b'; c.fillRect(0,0,512,128)
    c.font='bold 43px Arial'; c.fillStyle='#d8e7dd';c.fillText('07    /    PRODUCT',49,79)
  }))
  plane(root,2.67,1.62,.106,1.04,.26,sign)
  plane(root,1.99,1.63,-.58,1,.25,sign,-PI/2)
  glassNotes(k)
  whiteboard(k)
}

function ring(k,x,y,r,t,c,segments=24) {
  for(let i=0;i<segments;i++) {
    const a=i/segments*2*PI,b=(i+1)/segments*2*PI
    k.rod(x+r*Math.cos(a),y+r*Math.sin(a),0,x+r*Math.cos(b),y+r*Math.sin(b),0,t,c,6)
  }
}

// Folding commuter bike. Local +X points forwards, +Z leans towards the glass.
function bike(k) {
  const x=1.68,z=-5.02, paintwork=0xc8512f, black=0x1a1f21
  const b=k.group(x,0,z,PI/2,.1)
  for(const u of [-.5,.5]) {
    ring(b,u,.205,.188,.0175,rubber)
    ring(b,u,.205,.165,.007,alloy)
    b.rod(u,.205,-.048,u,.205,.048,.016,chrome,10)
    for(let i=0;i<14;i++) {
      const a=i*2*PI/14
      b.rod(u,.205,i%2?.02:-.02,u+.162*Math.cos(a),.205+.162*Math.sin(a),0,.0017,alloy,4)
    }
    // Mudguard follows the top of the tyre.
    for(let i=0;i<8;i++) {
      const a=(u<0?1.05:.5)+i*.235
      b.box(u+.222*Math.cos(a),.205+.222*Math.sin(a),0,.054,.004,.046,black,0,0,a+PI/2)
    }
  }
  const tube=(p,r=.012,c=paintwork)=>{for(let i=1;i<p.length;i++)b.rod(...p[i-1],...p[i],r,c,10)}
  tube([[.375,.49,0],[.22,.505,0],[.06,.44,0],[-.11,.34,0]],.022)
  b.box(.09,.458,0,.03,.062,.056,chrome,0,0,.38)
  tube([[.352,.6,0],[.392,.44,0]],.022)
  tube([[-.09,.28,0],[-.2,.57,0]],.0185)
  for(const s of [-1,1]) {
    tube([[.39,.45,s*.024],[.42,.38,s*.043],[.5,.205,s*.045]],.0085)
    tube([[-.1,.29,s*.02],[-.5,.205,s*.05],[-.19,.53,s*.018]],.0085)
    tube([[.313,1.035,s*.025],[.307,1.05,s*.255]],.0105,black)
    tube([[.306,1.05,s*.155],[.304,1.051,s*.265]],.0165,rubber)
    tube([[.325,1.04,s*.14],[.37,1.005,s*.21]],.0045,chrome)
    tube([[.322,1.025,s*.12],[.40,.87,s*.03],[.375,.56,s*.022]],.003,rubber)
  }
  tube([[.353,.6,0],[.314,1.035,0]],.0165,black)
  tube([[-.2,.57,0],[-.292,.865,0]],.0145,alloy)
  tube([[-.192,.553,0],[-.205,.585,0]],.024,chrome)
  b.soft(-.35,.89,0,.09,.027,.072,black)
  b.soft(-.255,.892,0,.125,.021,.032,black)
  // Drivetrain on the glass side and the pedal nearest the aisle.
  const chain=b.group(-.09,.28,.054)
  ring(chain,0,0,.074,.006,chrome,18)
  for(let i=0;i<5;i++) chain.rod(0,0,0,.071*Math.cos(i*1.257),.071*Math.sin(i*1.257),0,.006,alloy,5)
  b.rod(-.09,.28,-.06,-.09,.28,.066,.017,black)
  for(const s of [-1,1]) {
    b.rod(-.09,.28,s*.064,-.09+s*.145,.28-s*.05,s*.072,.0095,alloy)
    b.box(-.09+s*.145,.28-s*.05,s*.118,.082,.02,.076,rubber)
    b.rod(-.09,.28+s*.073,.054,-.5,.205+s*.028,.05,.0035,steel,4)
  }
  // Lights, bell and a small front bag.
  b.rod(.335,.84,0,.375,.84,0,.023,0xd7dedc,12)
  b.rod(-.285,.7,0,-.305,.695,0,.017,0xa42a24,10)
  b.box(.468,.625,0,.12,.21,.27,0x5c7a7d)
  b.box(.468,.725,0,.134,.05,.282,0x3f5b60)
  b.box(.531,.6,0,.006,.11,.19,0x3f5b60)
  b.box(.537,.682,0,.004,.012,.2,0xd8ded6)
  b.rod(-.16,.29,-.045,-.23,.012,-.15,.008,steel,6)
}

function helmet(k,x,y,z,ry,shell,stripe) {
  const g=k.group(x,y,z,ry)
  g.shade(0,.002,.01,.36,.38,.6)
  // Dark padding, outer shell, inset visor and its two hinge caps.
  g.rod(0,.002,0,0,.045,0,.104,rubber,18)
  g.soft(0,.128,0,.121,.119,.145,shell)
  g.soft(0,.118,.023,.112,.062,.132,0x10171b)
  g.soft(0,.066,.055,.092,.036,.106,shell)
  g.soft(0,.13,-.006,.026,.1195,.1475,stripe)
  for(const s of [-1,1]) g.rod(s*.108,.128,.018,s*.122,.128,.018,.018,chrome,12)
}

function shoes(k,x,y,z,ry,color) {
  for(const s of [-1,1]) {
    const g=k.group(x+s*.056*Math.cos(ry),y,z-s*.056*Math.sin(ry),ry+s*.05)
    g.shade(0,.001,.02,.16,.36,.5)
    g.box(0,.013,-.035,.075,.026,.15,white)
    g.soft(0,.0165,.055,.044,.0165,.085,white)
    g.soft(0,.047,.06,.039,.034,.076,color)
    g.soft(0,.062,-.045,.037,.047,.072,color)
    g.soft(0,.098,-.055,.024,.017,.044,rubber)
    for(let i=0;i<4;i++) g.box(0,.083-i*.0075,.014+i*.017,.045,.003,.005,white,.4)
  }
}

export function entrance(k) {
  const x=1.465,wall=-7.64
  k.box(x,1.62,wall+.012,.9,.625,.024,0x6d4a30)
  k.print('cork',x,1.62,wall+.0255,.86,.576)
  k.print('note3',x+.12,1.13,wall+.008,.1,.1,0,0,.06)
  // Two-tier shoe rack. Helmets stay on top because the lockers are full.
  for(const s of [-1,1])for(const d of [-.12,.12]) k.box(x+s*.415,.215,-7.36+d,.022,.43,.022,ink)
  for(const y of [.115,.415]) {
    k.box(x,y,-7.36,.85,.022,.285,oak)
    k.shade(x,y-.012,-7.36,.9,.4,.2)
  }
  helmet(k,x-.275,.427,-7.36,.32,0x2f7e55,0xe4e3da)
  helmet(k,x+.015,.427,-7.375,-.22,0x23292d,0xc8512f)
  helmet(k,x+.29,.427,-7.35,-.75,0xd9d5c8,0x375d83)
  shoes(k,x-.27,.127,-7.35,.06,0x2c3437)
  shoes(k,x+.02,.127,-7.36,-.04,0x8c4b35)
  shoes(k,x+.29,.127,-7.35,.1,0xc9c6bb)
  // House sandals on the carpet.
  sandals(k,x-.2,-7.01,2,PI+.28)
  bike(k)
}
