// Approximate light transport through the skin in the undeformed face. Blur
// the low SH bands in metres, not screen pixels. Changes in lamp intensity
// and direction still arrive through the ordinary per-frame light probe.
export function facialDiffusion(rest,tag,joint,bake,out){
  // A padded 2D hash on the face's XY plane. The actual kernel and cutoff
  // use all three dimensions. Co-located UV seam vertices share samples.
  const step=96, stride=20
  const grid=new Int32Array(stride*24)
  const links=new Int32Array(tag.length)
  const samples=[]
  for(let i=0;i<tag.length;i++){
    if(joint[4*i]!==5||tag[i]>=85) continue
    const k=3*i,x=rest[k],y=rest[k+1],z=rest[k+2]
    if(Math.abs(x)>.083||y<.678||y>.888||z<.03) continue
    const cell=10+Math.floor(x*step)+stride*(1+Math.floor((y-.678)*step))
    links[i]=grid[cell]
    grid[cell]=i+1
    samples.push(i,cell)
  }
  for(let p=0;p<samples.length;p+=2){
    const i=samples[p],cell=samples[p+1],k=3*i
    const x=rest[k],y=rest[k+1],z=rest[k+2]
    let a=0,b=0,c=0,d=0,w=0
    for(let row=cell-stride;row<=cell+stride;row+=stride)for(let j=row-1;j<=row+1;j++){
      for(let h=grid[j]-1;h>=0;h=links[h]-1){
        const q=3*h,dx=rest[q]-x,dy=rest[q+1]-y,dz=rest[q+2]-z
        const r=(dx*dx+dy*dy+dz*dz)*10000
        if(r>=1)continue
        const k=(1-r)/(1+4*r),o=4*h
        w+=k
        a+=k*bake[o]
        b+=k*bake[o+1]
        c+=k*bake[o+2]
        d+=k*bake[o+3]
      }
    }
    const o=4*i
    // Half scale keeps even opposite lobes in the signed byte range.
    out[o]=Math.round((a/w-bake[o])*.5)
    out[o+1]=Math.round((b/w-bake[o+1])*.5)
    out[o+2]=Math.round((c/w-bake[o+2])*.5)
    out[o+3]=Math.round((d/w-bake[o+3])*.5)
  }
}
