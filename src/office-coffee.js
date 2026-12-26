// Each prop faces the aisle, in the local coordinates of its workstation.
// The two benches on opposite sides of the room have mirrored seating.
const aisle=v=>v===4?.04:[1,6,9,12].includes(v)?1.4:-1.42
const tau=Math.PI*2
const ring=(r,y)=>Array.from({length:32},(_,i)=>{
  const a=i*tau/32
  return [r*Math.sin(a),y,r*Math.cos(a)]
})

export function takeaway(k,v) {
  const cup=k.group(0,0,0,aisle(v))
  k.shade(0,.0015,0,.119,.119,.58)
  // Rolled bottom, continuous tapered paper with ink all the way around.
  cup.mat('paper').cone(0,0,0,0,.005,0,.0294,.0302,0xf6f2ea,32)
  cup.printGrid('takeaway',Array.from({length:5},(_,j)=>Array.from({length:33},(_,i)=>{
    const a=(i/32-.5)*tau, r=.0302+.0144*j/4
    return [r*Math.sin(a),.004+.120*j/4,r*Math.cos(a)]
  })),true)
  // Black press-fit lid. Shallow concentric ridges and a recessed centre.
  const lid=cup.group(0,.122,0,.3*Math.sin(v)-.38).mat('satin')
  lid.loft([[.045,0],[.0466,.001],[.0468,.004],[.046,.0054],[.041,.0058],[.04,.0064],
    [.039,.014],[.037,.015],[.030,.015],[.0285,.014],[.027,.009]].map(([r,y])=>ring(r,y)),0x202225,false)
  lid.rod(0,.007,0,0,.009,0,.0272,0x1a1c1d,32)
  lid.plate(0,.0152,.033,.013,.0042,.0006,.002,0x030506,-Math.PI/2)
  lid.rod(0,.009,-.017,0,.0095,-.017,.0011,0x050507,10)
}

export function sachet(k,v) {
  const pack=k.group(0,0,0,aisle(v)-.24)
  k.shade(0,.0014,0,.132,.182,.55)
  // A gently filled foil pillow tapers to flat brass-coloured crimps. The
  // print follows the actual crease at each end instead of a flat overlay.
  const top=Array.from({length:21},(_,j)=>Array.from({length:11},(_,i)=>{
    const u=i/5-1, t=j/10-1
    const full=Math.pow(1-u*u,.6)*Math.min(1,Math.max(0,(.9-Math.abs(t))*3.2))
    const crinkle=Math.sin(2*i+.47*j)*.0007
    return [u*(.045-.002*full),.0041+full*(.014+.002*t+crinkle)+crinkle,-.070*t]
  }))
  pack.printGrid('kapal',top)
  // Folded rear panel and edges tucked under the printed face.
  const foil=pack.mat('gloss')
  foil.loft(top.map(row=>{
    const [x,y,z]=row[0], [X,Y]=row.at(-1)
    return [[x,y,z],[x+.01,.0005,z],[X-.01,.0005,z],[X,Y,z],[0,.0028,z]]
  }),0x650d0b)
  for(const side of [-1,1]) for(let j=0;j<3;j++){
    foil.box(0,.0029,side*(.065+j*.0022),.089,.0019,.0014,0xc8a579)
  }
}

// Adapted from Jaga Minimarket, src/special.ts. Draw at the original
// design scale into a tile of the shared print atlas.
const white='#fffcf4'
const cursive='italic bold @ "Snell Roundhand","Times New Roman",serif'
const {PI}=Math

function brush(c){
 let seed=123
 const rand=()=> (seed=seed*16807%2147483647)/2147483647
 const rect=(ink,x,y,w,h,r=0)=>{
  c.fillStyle=ink
  if(r){c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
  else c.fillRect(x,y,w,h)
 }
 const oval=(ink,x,y,w,h,angle=0)=>{
  c.fillStyle=ink;c.beginPath();c.ellipse(x,y,w,h,angle,0,PI*2);c.fill()
 }
 const path=(ink,d,size=0)=>{
  const p=new Path2D(d)
  if(size){c.strokeStyle=ink;c.lineWidth=size;c.stroke(p)}
  else{c.fillStyle=ink;c.fill(p)}
 }
 const label=(word,x,y,w,h,ink,font='bold @ Arial',edge='',line=2)=>{
  c.save();c.textAlign='center';c.textBaseline='middle';c.font=font.replace('@',h+'px')
  c.translate(x,y);c.scale(w/c.measureText(word).width,1)
  if(edge){c.strokeStyle=edge;c.lineWidth=line;c.strokeText(word,0,0)}
  c.fillStyle=ink;c.fillText(word,0,0)
  c.restore()
 }
 const grad=(x,y,u,v,...colors)=>{
  const g=c.createLinearGradient(x,y,u,v)
  colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s))
  return g
 }
 const gold=grad(0,0,256,0,'#a57937','#f7df99','#dac181','#ffedb2','#ae803e')
 return {rect,oval,path,grad,label,rand,gold}
}

// Embossed foil seams and slight creasing along the folded edges.
function foil(c,tint){
 const {rect,path,grad,rand,oval}=brush(c)
 for(const y of [0,366]){
  rect(tint,0,y,256,18)
  for(let x=0;x<256;x+=3)rect('#0002',x,y,1,18)
  for(let i=0;i<3;i++){
   rect('#fff4',0,y+i*6,256,1)
   rect('#2c100040',0,y+i*6+3,256,1)
  }
 }
 for(let k=0;k<4;k++){
  c.save()
  if(k%2){c.translate(256,0);c.scale(-1,1)}
  if(k>1){c.translate(0,384);c.scale(1,-1)}
  for(let j=0;j<8;j++){
   const x=rand()*79,dx=rand()*28,h=25+rand()*49
   path(j%2?'#fff1':'#18060015','M'+x+' 18l'+dx+' '+h+'l-7 -11Z')
  }
  c.restore()
 }
 rect(grad(0,0,29,0,'#140600b0','#fffeef55','#2a140321','#fffffa20','#fff0'),0,0,29,384)
 rect(grad(224,0,256,0,'#0000','#25070422','#fff3','#200e0477','#fff3'),224,0,32,384)
 for(let k=0;k<310;k++)oval('#fff2',rand()*256,rand()*384,.55,.55)
}

export function kapal(c,w,h){
 c.scale(w/256,h/384)
 const {rect,oval,path,grad,label,gold}=brush(c)
 rect(grad(0,0,0,355,'#080506','#180203','#490409','#ac0915','#de1c21','#ac0713'),0,0,256,384)
 rect('#440706',0,331,256,37)
 rect('#ca2028',86,17,84,84)
 label('KOPI BUBUK',128,35,73,12,white,'@ Arial')
 function ship(){
  path('#282329','M-32 -3L24 10L29 23L-19 25Z')
  path(white,'M-31 -2L-12 -8L3 -5L16 1L27 14L-24 6Z')
  path('#222129','M-32 0Q-12 -7 24 11L30 24Q-3 5 -25 10Z')
  path('#de1d1c','M-28 6Q-10 0 29 20L31 24Q-9 4 -26 10Z')
  path('#1a1c1b','M-13 -5L-9 -33L-6 -33L-5 -4 M7 0L14 -15L18 -14L15 3')
  path('#363234','M-35 -3L-8 -31L26 10M-8 -31L19 -16L27 -16M-9 -27L-21 -4',1)
  path('#4a4035','M7 -6Q-1 -19 -4 -20Q-10 -24 -21 -20L-33 -23Q-26 -15 -18 -16L6 -3')
  for(let j=0;j<8;j++)oval('#ecc496',-20+5*j,2+j*j*.16,.85,.96)
 }
 c.save();c.globalAlpha=.29;c.translate(121,273);c.scale(2.25,1.96);ship();c.restore()
 oval('#160907',128,94,56,52)
 oval('#bb1213',128,94,53,49)
 oval(gold,128,94,49,46)
 c.save();c.translate(129,99);c.scale(1.16,1.18);ship();c.restore()
 c.save();c.translate(124,169);c.rotate(-.133)
 label('Kapal Api',0,2,216,70,'#e4c8a3',cursive,'#100706',9)
 label('Kapal Api',0,-2,216,70,white,cursive,'#75040e',3)
 path('#23080a','M-72 39Q-21 30 107 28Q-13 36 -61 48Q-74 50 -72 39')
 path(white,'M-71 37Q-5 23 105 26Q-2 30 -62 44Q-72 47 -71 37')
 c.restore()
 rect('#370401',67,305,122,29,13)
 rect('#fbdec6',69,307,118,25,11)
 label('SPECIAL',128,320,103,21,'#190705','900 @ Arial')
 label('PT SANTOS JAYA ABADI',69,345,98,8,white)
 label('SIDOARJO • INDONESIA',66,356,92,7,white)
 label('Berat Bersih 6,5 g',194,354,80,9,white)
 foil(c,gold)
}

// The post-2011 cup has the green crowned siren on white, with the order
// boxes set around the side. Draw it at a scale suited to the small print.
export function cupPrint(c,w,h) {
  const green='#006341', paper='#fffdf6'
  c.scale(w/240,h/120)
  c.fillStyle=paper;c.fillRect(0,0,240,120)
  c.fillStyle=c.strokeStyle='#676961';c.lineWidth=.4
  c.font='bold 3.4px Arial';c.textAlign='center'
  for(const [i,name] of ['Decaf','Shots','Syrup','Milk','Custom','Drink'].entries()) {
    const y=12+i*16
    c.fillText(name,32,y-1)
    c.strokeRect(26,y,12,10)
  }
  c.lineWidth=1.1
  c.beginPath();c.moveTo(30,47);c.lineTo(32,50);c.lineTo(36,44);c.stroke()
  c.fillText('CAUTION: VERY HOT',32,113)
  c.fillStyle='#eceae5';c.fillRect(235,0,1,120)
  c.translate(120,61);c.scale(.306,.306)
  c.fillStyle=green;c.beginPath();c.arc(0,0,95,0,tau);c.fill();c.clip()
  const shape=(color,d)=>{c.fillStyle=color;c.fill(new Path2D(d))}
  shape(paper,'M0 -94L6 -78L24 -78L9 -67L15 -51L0 -61L-15 -51L-9 -67L-24 -78L-6 -78Z')
  shape(paper,'M-24 -36Q0 -54 24 -36C25 -8 13 6 0 9C-16 6 -23 -15 -24 -36Z')
  shape(green,'M-10 -5Q0 -8 10 -5Q0 4 -10 -5M-6 -12L0 -15L6 -12L0 -13Z')
  shape(paper,'M-22 7Q0 17 22 7Q13 28 22 51L30 97H-30L-22 51Q-13 28 -22 7')
  for(const sign of [-1,1]) {
    c.save();c.scale(sign,1)
    shape(paper,'M-1 -47Q16 -47 34 -36L54 -58L31 -51L31 -78L18 -48L0 -55Z')
    shape(green,'M4 -23C9 -31 23 -30 24 -24Q19 -26 16 -22Q10 -26 4 -23Z')
    // Hair sweeps outward and back into the twin tails.
    shape(paper,'M25 -31C38 1 13 8 28 39S18 78 24 98L31 96C23 63 51 65 36 34S45 0 25 -31Z')
    shape(paper,'M34 -32C54 -4 27 5 43 35S33 76 38 98L45 93C41 71 67 66 51 33S58 1 34 -32Z')
    shape(paper,'M43 -36C69 -11 45 4 60 33S54 75 52 88L61 83C68 67 79 56 68 31S74 -14 43 -36Z')
    shape(paper,'M58 -16Q74 -29 62 -53Q80 -44 80 -30L99 -39L86 -13L64 -5Z')
    for(let i=0;i<7;i++) {
      c.save();c.translate(Math.min(i*2,9),i*11)
      shape(paper,'M64 0Q83 -7 98 -7L98 0Q77 2 65 6Z')
      c.restore()
    }
    c.restore()
  }
}
