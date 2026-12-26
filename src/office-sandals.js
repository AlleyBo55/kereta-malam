// Swallow Classic 05, size 10½. Perimeter of the right footbed in mm,
// heel towards +Z. The inside of the arch cuts in below the big toe.
const outline=[
  [-12,-133],[1,-132],[15,-128],[28,-121],[39,-111],[47,-98],[51,-83],
  [52,-67],[51,-45],[48,-19],[45,7],[43,34],[43,67],[42,90],[40,104],
  [36,115],[30,123],[21,129],[10,133],[-2,133],[-13,130],[-22,124],
  [-29,115],[-33,104],[-34,92],[-33,74],[-30,53],[-29,32],[-31,12],
  [-36,-7],[-43,-26],[-49,-46],[-52,-66],[-52,-84],[-49,-102],
  [-44,-114],[-36,-124],[-25,-131]
]
const blue=0x155bb2

function strap(g,post,anchor,z){
  // Roll a rounded, flat strip off the toe post and down into the side plug.
  // In this frame +X runs along the strip and +Z is its width.
  const dx=anchor-post, dz=z+.079, length=Math.hypot(dx,dz)
  const strip=g.group(post,0,-.079,Math.atan2(-dz,dx))
  const path=[
    [0,.041,0,.010,.005],[.011,.046,0,.013,.0048],
    [.028,.050,0,.016,.0045],[.041,.051,0,.016,.0045],
    [length-.04,.051,0,.016,.0045],[length-.023,.048,0,.016,.0045],
    [length-.012,.042,0,.015,.0045],[length-.004,.032,0,.014,.005],
    [length,.020,0,.012,.005],[length,.014,0,.009,.005]
  ]
  strip.sweep(path,blue,[0,0,1])
  // Leave a moulded rim on either side of the embossed maker's mark.
  const span=length-.081
  strip.print('swallow',.041+span/2,.0536,0,span,.009,-Math.PI/2,0,dx<0?Math.PI:0)
  for(const side of [-1,1])
    strip.rod(.022,.052,side*.006,length-.032,.052,side*.006,.00075,0x3880c8,5)
}

export function sandals(k,x,z,v,yaw=0) {
  const pair=k.group(x,0,z,yaw+.105*Math.cos(v*2))
  for(const s of [-1,1]){
    const g=pair.group(s*.069,0,s*(.02+.012*Math.sin(v)),s*(-.145+.058*Math.cos(v)))
    g.shade(0,.003,0,.17,.34,.54)
    const rim=(height,inset=0)=>outline.map(([u,w])=>
      [s*u*(1-inset/50)/1000,height/1000,w*(1-inset/132)/1000])
    // Blue tread, the thin press line, then fine pebbled white rubber.
    g.mat('rubber').loft([rim(0,1.4),rim(1),rim(5.5)],0x154484)
    g.mat('rubber').loft([rim(5.5),rim(7)],0x2b7bd0,false)
    g.mat('leather').loft([rim(7),rim(15.5),rim(16.6,.6),rim(17,1.6)],0xf4f2e7)
    const post=-s*.015, upper=g.mat('satin')
    upper.rod(post,.016,-.081,post,.042,-.079,.0046,blue,10)
    upper.sphere(post,.041,-.079,.006,.004,.006,blue)
    strap(upper,post,s*.037,.043)
    strap(upper,post,-s*.023,.048)
  }
}
