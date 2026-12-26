// The pantry has a single narrow glass door. Shelf pitch, PET profiles,
// caps and label placement adapted from Jaga Minimarket's stores.ts.
import { plane } from './office-surfaces.js'

const drinks=[
  // height, radius, cap, contents, label, lower / upper edge, body profile
  [.221,.0325,0x1557ba,0x8abad2,'mineral',.493,.696,
    [[0,.83],[.051,1],[.11,.94],[.131,1],[.275,.93],[.299,.99],[.446,.975],[.5,1],[.69,1],[.721,.95],[.776,.986],[.85,.656],[.886,.462],[.93,.49]]],
  [.202,.0285,0xbfc4bd,0x792909,'sosro',.36,.62,
    [[0,.8],[.064,1],[.244,.83],[.389,.92],[.457,1],[.64,.797],[.762,.667],[.90,.478],[.94,.5],[.965,.55]]],
  [.183,.031,0xf3b72b,0x9a3e11,'pucuk',.06,.53,
    [[0,.82],[.026,.989],[.041,1],[.046,.976],[.51,.976],[.53,1],[.57,.978],[.61,.894],[.65,1],[.737,.97],[.82,.772],[.88,.467],[.912,.56]]],
  [.216,.033,0xd82319,0x3b1811,'cola',.418,.63,
    [[0,.85],[.104,1],[.235,.86],[.43,.972],[.624,.976],[.69,.93],[.772,.75],[.87,.48],[.904,.47],[.919,.5]]]
]

function bottle(g,id,back) {
  const [h,r,cap,tint,label,lo,hi,shape]=drinks[id]
  const segments=back?8:12, neck=h*shape.at(-1)[0]
  const profile=back?[shape[0],shape[1],shape[Math.floor(shape.length*.62)],shape.at(-3),shape.at(-1)]:shape
  const body=g.mat('gloss')
  body.loft(profile.map(([y,radius])=>Array.from({length:segments},(_,i)=>{
    const a=i*2*Math.PI/segments
    const foot=y<.05&&id===0 ? (1-Math.cos(5*a))*.5 : 0
    const width=r*(radius-.10*foot)
    return [Math.sin(a)*width,y*h+foot*.003,Math.cos(a)*width]
  })),tint)
  body.rod(0,neck,0,0,h,0,.0159,cap,segments)
  if(!back) body.rod(0,neck-.003,0,0,neck-.001,0,.0164,id===0?0xdbedf7:cap,12)
  // Follow the curved side, carrying each strip's UVs into the shared
  // print sheet. Rear bottles are only visible through gaps in a row.
  const count=back?4:8, step=Math.PI/count, depth=r*(id===1?.99:1.012)
  for(let j=0;j<count;j++) {
    const a=(j+.5-count/2)*step
    g.print(label,Math.sin(a)*depth,h*(hi+lo)*.5,Math.cos(a)*depth,
      Math.tan(step/2)*2*depth,h*(hi-lo),0,a,0,j/count,(j+1)/count)
  }
}

export function chiller(k,root,glass) {
  const g=k.group(5.35,0,0), shell=g.mat('powder'), frame=g.mat('brushed')
  const dark=0x252d33, rim=0x414c51, inside=0xb4c3c6, on=g.with({power:4,standby:true})
  // A hollow insulated case with a ventilated compressor behind the kickplate.
  shell.box(0,1,.075,.672,1.95,.115,dark)
  g.box(0,.976,.136,.601,1.577,.009,inside)
  for(let i=-6;i<=6;i++) g.box(i*.042,.972,.144,.009,1.53,.011,0x889da4)
  g.box(0,.093,.287,.638,.184,.527,dark)
  g.box(0,.102,.554,.628,.154,.015,0x101a20)
  for(let i=0;i<8;i++) frame.box(-.054,.046+.015*i,.567,.474,.006,.014,rim)
  g.box(.243,.109,.567,.094,.056,.008,0x101417)
  g.print('temp',.243,.109,.572,.079,.032)
  for(const side of [-1,1]) {
    shell.box(.318*side,1.069,.33,.038,1.81,.46,dark)
    g.box(.296*side,.985,.324,.008,1.57,.37,inside)
    g.box(.278*side,.973,.177,.019,1.53,.018,0x8a9da3)
    frame.box(.314*side,.98,.575,.042,1.61,.05,rim)
    on.box(.288*side,.975,.532,.011,1.524,.012,-0xdcf6ff)
  }
  for(const y of [.187,1.777]) frame.box(0,y,.568,.65,.036,.053,rim)
  const plan=[[3,3,3,0,0,0,0],[2,2,2,1,1,1,1],[3,3,3,3,2,2,2],
    [0,0,0,0,0,0,0],[1,1,1,2,2,2,2],[0,0,0,3,3,3,3]]
  // A few items have been taken, leaving deeper rows visible.
  for(const [j,items] of plan.entries()){
    const y=.212+j*.259
    g.box(0,y-.007,.347,.587,.014,.384,inside)
    frame.box(0,y-.012,.541,.583,.024,.012,0xa1b2b9)
    g.box(0,y+.025,.526,.565,.003,.004,0x869a9d)
    if(j) on.box(0,y-.023,.502,.532,.004,.016,-0xb5e1fa)
    for(const [i,id] of items.entries()) {
      for(let row=0;row<2;row++){
        if(!row && [3,9,10,19,27,36,37].includes(j*7+i)) continue
        const phase=i*13+j*71+row*3
        const x=(i-3)*.077, z=.478-.087*row+.006*Math.sin(phase)
        bottle(g.group(x,y,z,.27*Math.cos(phase)),id,row===1)
      }
    }
  }
  // The pane reflects the actual office and leaves the drinks visible.
  const pane=plane(root,5.94-.566,.98,5.35,.59,1.553,glass,-Math.PI/2)
  pane.name='Pulang / chiller glass'
  frame.rod(-.29,.754,.642,-.29,1.30,.642,.011,0xc5d1d3,12)
  for(const y of [.778,1.276])frame.box(-.29,y,.613,.022,.026,.063,rim)
  shell.box(0,1.885,.35,.675,.185,.49,dark)
  g.print('marquee',0,1.883,.597,.636,.151)
  // A taped case of reserve stock on top, clear of the condenser slots.
  g.box(.095,2.106,.286,.406,.256,.287,0xb88d56)
  g.box(.095,2.236,.286,.044,.004,.287,0xd7b27e)
  g.print('carton',.095,2.106,.431,.4,.24)
}
