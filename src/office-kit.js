// Build the suite once. Rigid fittings share vertex batches, split along the
// room so that whatever is behind Kai is never drawn. Displays and printed
// matter have one batch each, whatever the number of workstations.
import * as T from 'three'
import { createOfficeScreens, SCREEN_ROWS } from './office-screens.js'
import { officePrints, printUV } from './office-prints.js'
import { MATERIAL, EMIT, materialOf, surfaceMaterial, printMaterial, displayMaterial } from './office-material.js'

const BAY=3.2
// Growable typed buffers. Half a million vertices in plain arrays would cost
// far more memory than the meshes themselves.
class Store {
  constructor(Type,n=1<<16){this.a=new Type(n);this.n=0}
  push(...v){
    if(this.n+v.length>this.a.length){const b=new this.a.constructor(this.a.length*2);b.set(this.a);this.a=b}
    for(const x of v)this.a[this.n++]=x
  }
  done(){return this.a.slice(0,this.n)}
}

export function officeKit(root,small,shared,{lamps=0,fixed=false}={}) {
  const pos=new Store(Float32Array), nor=new Store(Int8Array), tone=new Store(Uint8Array), grain=new Store(Int16Array)
  const tris=new Store(Uint32Array), glow=new Store(Float32Array,1<<12)
  const owner=globalThis.__officeDump ? new Store(Uint32Array,1<<14) : null
  const panels=[],panelUV=[],panelN=[],panelCell=[], sheets=[],sheetUV=[],sheetN=[], decals=[],decalUV=[],decalTint=[]
  const at=new T.Vector3(), one=new T.Vector3(1,1,1), delta=new T.Vector3(), up=new T.Vector3(0,1,0)
  const quat=new T.Quaternion(), euler=new T.Euler(), matrix=new T.Matrix4(), m3=new T.Matrix3()
  const p=new T.Vector3(), n=new T.Vector3(), tint=new T.Color()
  let count=0, serial=0
  const rotate=(x,y,z)=>quat.setFromEuler(euler.set(x,y,z,'YXZ'))
  const rgba=[0,0,0,0]
  // Start one primitive: colour, material and where its grain begins.
  let shiftU=0,shiftV=0,radiant=null,first=0
  function begin(parent,rotation,x,y,z,c,how) {
    matrix.compose(at.set(x,y,z),rotation,one).premultiply(parent)
    m3.setFromMatrix4(matrix)
    const id=c<0?MATERIAL.emit:how.mat??materialOf(c)
    tint.setHex(Math.abs(c))
    radiant=null
    if(c<0) {
      const s=how.power??2.4
      radiant=[tint.r*s,tint.g*s,tint.b*s,how.standby?1:0]
      tint.multiplyScalar(s/EMIT)
    }
    for(let i=0;i<3;i++)rgba[i]=Math.round(255*Math.sqrt(Math.min(1,tint.toArray()[i])))
    rgba[3]=id
    serial++
    shiftU=(serial*.7548776662%1)*7; shiftV=(serial*.5698402909%1)*7
    first=count
  }
  function vertex(x,y,z,a,b,c,u,v) {
    p.set(x,y,z).applyMatrix4(matrix)
    n.set(a,b,c).applyMatrix3(m3).normalize()
    pos.push(p.x,p.y,p.z)
    nor.push(Math.round(n.x*127),Math.round(n.y*127),Math.round(n.z*127),0)
    tone.push(...rgba)
    grain.push(Math.round((u+shiftU)*2000)%32767,Math.round((v+shiftV)*2000)%32767)
    owner?.push(serial)
    return count++
  }
  function face(a,b,c) {
    tris.push(a,b,c)
    if(radiant) glow.push(tris.n/3-1,...radiant)
  }
  const parts=(len,step)=>Math.max(1,Math.min(150,Math.ceil(len/step-.01)))
  // Six lit grids joined by a bevel. Interpolating the normals across the
  // bevel rolls the highlight over the edge.
  function box(parent,x,y,z,w,h,d,c,rx,ry,rz,how) {
    begin(parent,rotate(rx,ry,rz),x,y,z,c,how)
    const size=[Math.abs(w),Math.abs(h),Math.abs(d)], least=Math.min(...size), most=Math.max(...size)
    const mid=size[0]+size[1]+size[2]-least-most
    const bevel=small||c<0||least<.0085||most<.035||mid<.014?0:how.bevel!=null?Math.min(how.bevel,least*.45):Math.min(.0022+least*.075,.012,least*.42)
    const seg=size.map(s=>parts(s,how.step??.42)), half=size.map(s=>s/2)
    const long=size.indexOf(most), maps={}
    for(let axis=0;axis<3;axis++)for(const s of [-1,1]) {
      const i=(axis+1)%3,j=(axis+2)%3, grid=maps[axis+(s<0?'-':'+')]=[]
      const nn=[0,0,0]; nn[axis]=s
      const along=i===long||j!==long&&size[i]>=size[j]
      for(let b=0;b<=seg[j];b++)for(let a=0;a<=seg[i];a++) {
        const q=[0,0,0]
        q[axis]=s*half[axis]
        q[i]=(half[i]-bevel)*(2*a/seg[i]-1)
        q[j]=(half[j]-bevel)*(2*b/seg[j]-1)
        grid.push(vertex(...q,...nn,along?q[i]:q[j],(along?q[j]:q[i])+axis*.37))
      }
      const row=seg[i]+1
      for(let b=0;b<seg[j];b++)for(let a=0;a<seg[i];a++) {
        const o=b*row+a, [e,f,g,k]=[grid[o],grid[o+1],grid[o+row+1],grid[o+row]]
        if(s>0){face(e,f,g);face(e,g,k)} else {face(e,g,f);face(e,k,g)}
      }
    }
    if(!bevel) return
    const pick=(axis,s,a,b)=>{const i=(axis+1)%3;return maps[axis+(s<0?'-':'+')][b*(seg[i]+1)+a]}
    // Vertex of the face on `axis`, given index positions on the other axes.
    const on=(axis,s,where)=>pick(axis,s,where[(axis+1)%3],where[(axis+2)%3])
    const add=(a,b,c,out)=>{
      const v=i=>[pos.a[i*3],pos.a[i*3+1],pos.a[i*3+2]], A=v(a),B=v(b),C=v(c)
      const e=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],f=[C[0]-A[0],C[1]-A[1],C[2]-A[2]]
      n.set(...out).applyMatrix3(m3)
      const t=(e[1]*f[2]-e[2]*f[1])*n.x+(e[2]*f[0]-e[0]*f[2])*n.y+(e[0]*f[1]-e[1]*f[0])*n.z
      t>0?face(a,b,c):face(a,c,b)
    }
    for(let axis=0;axis<3;axis++) {
      const i=(axis+1)%3,j=(axis+2)%3
      for(const s of [-1,1])for(const t of [-1,1])for(let a=0;a<seg[axis];a++) {
        const w0=[0,0,0],w1=[0,0,0]
        w0[i]=w1[i]=s>0?seg[i]:0; w0[j]=w1[j]=t>0?seg[j]:0; w0[axis]=a; w1[axis]=a+1
        const o=[0,0,0]; o[i]=s; o[j]=t
        const A=on(i,s,w0),B=on(i,s,w1),C=on(j,t,w1),D=on(j,t,w0)
        add(A,B,C,o); add(A,C,D,o)
      }
    }
    for(const a of [-1,1])for(const b of [-1,1])for(const c1 of [-1,1]) {
      const w=[a>0?seg[0]:0,b>0?seg[1]:0,c1>0?seg[2]:0]
      add(on(0,a,w),on(1,b,w),on(2,c1,w),[a,b,c1])
    }
  }
  // Tapered or straight rod with softened rims.
  function rod(parent,x,y,z,u,v,w,r,c,segments,how,r2=r) {
    const len=delta.set(u-x,v-y,w-z).length()
    if(len<1e-6) return
    begin(parent,quat.setFromUnitVectors(up,delta.divideScalar(len)),(x+u)/2,(y+v)/2,(z+w)/2,c,how)
    // Vertex order must not depend on the device: the baked light follows it.
    const turns=Math.max(segments,r>.012?12:segments,r>.05?20:0,r>.14?28:0), rows=parts(len,how.step??.42)
    const lip=small||len<.012||r<.008||c<0?0:Math.min(.0025+r*.05,len*.2,.006), rings=[]
    for(let b=0;b<=rows;b++) {
      const t=b/rows, y0=-len/2+(len)*t, rr=r+(r2-r)*t, ring=[]
      const yy=T.MathUtils.clamp(y0,-len/2+lip,len/2-lip)
      for(let a=0;a<=turns;a++) {
        const q=a/turns*Math.PI*2, s=Math.sin(q),k=Math.cos(q)
        ring.push(vertex(rr*k,yy,rr*s,k,(r-r2)/len,s,yy,q*rr))
      }
      rings.push(ring)
    }
    for(let b=0;b<rows;b++)for(let a=0;a<turns;a++) {
      const [e,f,g,k]=[rings[b][a],rings[b][a+1],rings[b+1][a+1],rings[b+1][a]]
      face(e,g,f);face(e,k,g)
    }
    for(const s of [-1,1]) {
      const rr=s<0?r:r2
      if(rr<1e-4) continue
      const centre=vertex(0,s*len/2,0,0,s,0,0,0), ring=[]
      for(let a=0;a<=turns;a++) {
        const q=a/turns*Math.PI*2
        ring.push(vertex((rr-lip)*Math.cos(q),s*len/2,(rr-lip)*Math.sin(q),0,s,0,rr*Math.cos(q),rr*Math.sin(q)))
      }
      const side=rings[s<0?0:rows]
      for(let a=0;a<turns;a++) {
        if(s>0){face(centre,ring[a+1],ring[a]);if(lip){face(ring[a],ring[a+1],side[a+1]);face(ring[a],side[a+1],side[a])}}
        else {face(centre,ring[a],ring[a+1]);if(lip){face(ring[a],side[a+1],ring[a+1]);face(ring[a],side[a],side[a+1])}}
      }
    }
  }
  function ball(parent,x,y,z,w,h,d,c,rotation,across,down,how) {
    begin(parent,rotation,x,y,z,c,how)
    const rows=[]
    for(let b=0;b<=down;b++) {
      const t=b/down*Math.PI,row=[]
      for(let a=0;a<=across;a++) {
        const q=a/across*Math.PI*2,sx=Math.sin(t)*Math.cos(q),sy=Math.cos(t),sz=Math.sin(t)*Math.sin(q)
        row.push(vertex(w*sx,h*sy,d*sz,sx/w,sy/h,sz/d,q*(w+d)/2,t*h))
      }
      rows.push(row)
    }
    for(let b=0;b<down;b++)for(let a=0;a<across;a++) {
      const [e,f,g,k]=[rows[b][a],rows[b][a+1],rows[b+1][a+1],rows[b+1][a]]
      if(b)face(e,f,g)
      if(b<down-1)face(e,g,k)
    }
  }
  // Any smooth lump between an ellipsoid (n=2) and a soft-edged block (n=6).
  function pillow(parent,x,y,z,w,h,d,power,c,rotation,how) {
    begin(parent,rotation,x,y,z,c,how)
    const across=28,down=18,rows=[],R=[w/2,h/2,d/2]
    for(let b=0;b<=down;b++) {
      const t=b/down*Math.PI,row=[]
      for(let a=0;a<=across;a++) {
        const q=a/across*Math.PI*2, dir=[Math.sin(t)*Math.cos(q),Math.cos(t),Math.sin(t)*Math.sin(q)]
        const k=(Math.abs(dir[0])**power+Math.abs(dir[1])**power+Math.abs(dir[2])**power)**(-1/power)
        const e=dir.map((v,i)=>Math.sign(v)*(Math.abs(v)*k)**(power-1)/R[i])
        const at=dir.map((v,i)=>v*k*R[i])
        // A housing that swells from the back of a flat panel.
        if(how.half&&at[2]>0) at[2]*=.01
        row.push(vertex(...at,...e,w>=d?at[0]:at[2],Math.abs(dir[1])>.6?(w>=d?at[2]:at[0]):at[1]+.31))
      }
      rows.push(row)
    }
    for(let b=0;b<down;b++)for(let a=0;a<across;a++) {
      const [e,f,g,k]=[rows[b][a],rows[b][a+1],rows[b+1][a+1],rows[b+1][a]]
      if(b)face(e,f,g)
      if(b<down-1)face(e,g,k)
    }
  }
  // Rounded rectangle cut from sheet of thickness d, facing local z.
  function plate(parent,x,y,z,w,h,d,r,c,rotation,how) {
    begin(parent,rotation,x,y,z,c,how)
    const steps=5, round=[], lip=Math.min(.0012,d*.3,r*.5), long=w>=h
    for(const [sx,sy,from] of [[1,1,0],[-1,1,1],[-1,-1,2],[1,-1,3]])for(let i=0;i<=steps;i++) {
      const a=(from+i/steps)*Math.PI/2
      round.push([sx*(w/2-r),sy*(h/2-r),Math.cos(a),Math.sin(a)])
    }
    const m=round.length, side=[]
    for(const s of [-1,1]) {
      const edge=[]
      let run=0
      for(let i=0;i<=m;i++) {
        const [u,v,a,b]=round[i%m]
        if(i){const [p0,q0,a0,b0]=round[i-1];run+=Math.hypot(u+r*a-p0-r*a0,v+r*b-q0-r*b0)}
        edge.push(vertex(u+r*a,v+r*b,s*(d/2-lip),a,b,0,run,s*d))
      }
      side.push(edge)
      const rings=[]
      for(const f of [1,.86,.5]) {
        const ring=[]
        for(let i=0;i<=m;i++) {
          const [u,v,a,b]=round[i%m], X=(u+(r-lip)*a)*f, Y=(v+(r-lip)*b)*f
          ring.push(vertex(X,Y,s*d/2,0,0,s,long?X:Y,long?Y:X))
        }
        rings.push(ring)
      }
      const mid=vertex(0,0,s*d/2,0,0,s,0,0)
      for(let i=0;i<m;i++) {
        const put=(a,b,c)=>s>0?face(a,b,c):face(a,c,b)
        put(edge[i],edge[i+1],rings[0][i+1]);put(edge[i],rings[0][i+1],rings[0][i])
        for(let j=1;j<rings.length;j++){put(rings[j-1][i],rings[j-1][i+1],rings[j][i+1]);put(rings[j-1][i],rings[j][i+1],rings[j][i])}
        put(mid,rings.at(-1)[i],rings.at(-1)[i+1])
      }
    }
    for(let i=0;i<m;i++){face(side[0][i],side[0][i+1],side[1][i+1]);face(side[0][i],side[1][i+1],side[1][i])}
  }
  // A closed skin through rings of points, for moulded and sewn shapes.
  function loft(parent,rings,c,how,capped) {
    begin(parent,quat.identity(),0,0,0,c,how)
    const m=rings[0].length, V=(a,b)=>new T.Vector3(...rings[a][(b+m)%m]), ids=[]
    const mean=a=>{const q=new T.Vector3();for(let b=0;b<m;b++)q.add(V(a,b));return q.divideScalar(m)}
    const normal=(a,b)=>V(a,b+1).sub(V(a,b-1)).cross(V(Math.min(a+1,rings.length-1),b).sub(V(Math.max(a-1,0),b))).normalize()
    // Rings may run either way round. Point the skin outwards.
    let vote=0
    const half=rings.length>>1, core=mean(half)
    for(let b=0;b<m;b++) vote+=normal(half,b).dot(V(half,b).sub(core))
    const out=vote<0?-1:1, put=(a,b,c)=>out>0?face(a,b,c):face(a,c,b)
    let run=0
    rings.forEach((ring,a)=>{
      if(a) run+=mean(a).distanceTo(mean(a-1))
      let round=0
      const row=[]
      for(let b=0;b<=m;b++) {
        if(b) round+=V(a,b).distanceTo(V(a,b-1))
        const f=normal(a,b).multiplyScalar(out)
        row.push(vertex(...rings[a][b%m],f.x||0,f.y||0,f.z||0,run,round))
      }
      ids.push(row)
    })
    for(let a=1;a<ids.length;a++)for(let b=0;b<m;b++) {
      put(ids[a-1][b],ids[a-1][b+1],ids[a][b+1]);put(ids[a-1][b],ids[a][b+1],ids[a][b])
    }
    if(capped) for(const a of [0,rings.length-1]) {
      const q=mean(a), f=q.clone().sub(mean(a?a-1:1)).normalize()
      const mid=vertex(q.x,q.y,q.z,f.x,f.y,f.z,0,0), ring=[]
      for(let b=0;b<=m;b++){const v=V(a,b);ring.push(vertex(v.x,v.y,v.z,f.x,f.y,f.z,v.x,v.z))}
      for(let b=0;b<m;b++) (a?1:-1)*out>0?face(mid,ring[b],ring[b+1]):face(mid,ring[b+1],ring[b])
    }
  }
  // Rounded-rectangle section [x,y,z,width,height] carried along its points.
  // Width stays level with the side direction given.
  function sweep(parent,points,c,how,sideways=[1,0,0]) {
    const across=new T.Vector3(...sideways)
    loft(parent,points.map((p,i)=>{
      const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
      const t=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
      const s=across.clone().addScaledVector(t,-across.dot(t)).normalize(), u=t.clone().cross(s)
      const w=p[3]/2,h=p[4]/2,r=Math.min(w,h)*.55, ring=[]
      for(const [e,f,from] of [[1,1,0],[-1,1,1],[-1,-1,2],[1,-1,3]])for(let i=0;i<4;i++) {
        const q=(from+i/3)*Math.PI/2, X=e*(w-r)+r*Math.cos(q), Y=f*(h-r)+r*Math.sin(q)
        ring.push([p[0]+s.x*X+u.x*Y,p[1]+s.y*X+u.y*Y,p[2]+s.z*X+u.z*Y])
      }
      return ring
    }),c,how,true)
  }
  // One-sided sheet from a grid of points, seen from both sides when woven.
  function sheet(parent,rows,c,how) {
    begin(parent,quat.identity(),0,0,0,c,{...how,mat:MATERIAL.net})
    const V=(a,b)=>new T.Vector3(...rows[Math.max(0,Math.min(rows.length-1,a))][Math.max(0,Math.min(rows[0].length-1,b))])
    const ids=rows.map((row,a)=>row.map((q,b)=>{
      const f=V(a,b+1).sub(V(a,b-1)).cross(V(a+1,b).sub(V(a-1,b))).normalize()
      return vertex(...q,f.x||0,f.y||0,f.z||1,q[0],q[1])
    }))
    for(let a=1;a<ids.length;a++)for(let b=1;b<ids[0].length;b++) {
      face(ids[a-1][b-1],ids[a-1][b],ids[a][b]);face(ids[a-1][b-1],ids[a][b],ids[a][b-1])
    }
  }
  function quad(parent,x,y,z,w,h,rx,ry,rz,list,normals,each,step=0) {
    matrix.makeRotationFromQuaternion(rotate(rx,ry,rz)).setPosition(x,y,z).premultiply(parent)
    m3.setFromMatrix4(matrix)
    n.set(0,0,1).applyMatrix3(m3)
    const nx=step?parts(w,step):1, ny=step?parts(h,step):1
    for(let v=0;v<ny;v++)for(let u=0;u<nx;u++)for(const j of [0,1,3,0,3,2]) {
      const a=(u+j%2)/nx,b=(v+(j>>1))/ny
      p.set((a-.5)*w,(b-.5)*h,0).applyMatrix4(matrix)
      list.push(p.x,p.y,p.z)
      normals?.push(n.x,n.y,n.z)
      each(a,b)
    }
  }
  const kit=(parent,how)=>({
    group(x,y,z,ry=0,rx=0,rz=0) {
      return kit(new T.Matrix4().makeRotationFromQuaternion(rotate(rx,ry,rz)).setPosition(x,y,z).premultiply(parent),how)
    },
    // Everything drawn through the returned kit is made of this. See the
    // types in office-material.js.
    mat(name) {
      if(!(name in MATERIAL)) throw Error('Unknown office material '+name)
      return kit(parent,{...how,mat:MATERIAL[name]})
    },
    // power: radiance of emissive parts. standby: stays on in the outage.
    // step: longest unlit span in metres. bevel: edge radius. half: flat front.
    with(options) { return kit(parent,{...how,...options}) },
    box(x,y,z,w,h,d,c,rx=0,ry=0,rz=0) { box(parent,x,y,z,w,h,d,c,rx,ry,rz,how) },
    sphere(x,y,z,w,h,d,c){ ball(parent,x,y,z,w,h,d,c,quat.identity(),10,7,how) },
    // Upholstery, bags and helmets need a smoother outline than leaves do.
    soft(x,y,z,w,h,d,c,rx=0,ry=0,rz=0){ ball(parent,x,y,z,w,h,d,c,rotate(rx,ry,rz),24,16,how) },
    small,
    pillow(x,y,z,w,h,d,power,c,rx=0,ry=0,rz=0){ pillow(parent,x,y,z,w,h,d,power,c,rotate(rx,ry,rz),how) },
    plate(x,y,z,w,h,d,r,c,rx=0,ry=0,rz=0){ plate(parent,x,y,z,w,h,d,r,c,rotate(rx,ry,rz),how) },
    // A finished skin: positions, normals, cloth coordinates and triangles.
    skin(position,normal,uv,index,c,{shift=0,flip=false,dim}={}) {
      begin(parent,quat.identity(),0,0,0,c,how)
      const from=count, full=rgba.slice()
      for(let i=0;i<uv.length/2;i++) {
        const j=i*3, s=flip?-1:1, k=dim?.[i]?.95:1
        for(let q=0;q<3;q++) rgba[q]=Math.round(full[q]*k)
        vertex(position[j]+normal[j]*shift,position[j+1]+normal[j+1]*shift,position[j+2]+normal[j+2]*shift,normal[j]*s,normal[j+1]*s,normal[j+2]*s,uv[i*2]/4000,uv[i*2+1]/4000)
      }
      for(let i=0;i<index.length;i+=3) flip?face(from+index[i],from+index[i+2],from+index[i+1]):face(from+index[i],from+index[i+1],from+index[i+2])
    },
    net(rows,c){ sheet(parent,rows,c,how) },
    sweep(points,c,side){ sweep(parent,points,c,how,side) },
    rod(x,y,z,u,v,w,r,c,segments=8){ rod(parent,x,y,z,u,v,w,r,c,segments,how) },
    // The second radius belongs to the far end.
    cone(x,y,z,u,v,w,r,r2,c,segments=16){ rod(parent,x,y,z,u,v,w,r,c,segments,how,r2) },
    // A cable or tube bent smoothly through the given points.
    tube(points,r,c,sides=7,bends=4) {
      const path=new T.CatmullRomCurve3(points.map(q=>new T.Vector3(...q)),false,'centripetal')
      const steps=(points.length-1)*bends, frames=path.computeFrenetFrames(steps,false), rings=[]
      for(let i=0;i<=steps;i++) {
        const o=path.getPoint(i/steps),ring=[]
        for(let j=0;j<sides;j++) {
          const a=-j/sides*Math.PI*2,s=Math.sin(a)*r,q=Math.cos(a)*r,N=frames.normals[i],B=frames.binormals[i]
          ring.push([o.x+N.x*q+B.x*s,o.y+N.y*q+B.y*s,o.z+N.z*q+B.z*s])
        }
        rings.push(ring)
      }
      loft(parent,rings,c,how,true)
    },
    // rings: equal-length lists of points, counter-clockwise from the start.
    loft(rings,c,capped=true){ loft(parent,rings,c,how,capped) },
    screen(x,y,z,w,h,i,rx=0,ry=0) {
      quad(parent,x,y,z,w,h,rx,ry,0,panels,panelN,(a,b)=>
        panelUV.push((i%2+.003+.994*a)/2,(SCREEN_ROWS-1-(i>>1)+.003+.994*b)/SCREEN_ROWS))
      panelCell.push(i)
    },
    print(name,x,y,z,w,h,rx=0,ry=0,rz=0,u0=0,u1=1) {
      quad(parent,x,y,z,w,h,rx,ry,rz,sheets,sheetN,(a,b)=>sheetUV.push(...printUV(name,u0+(u1-u0)*a,b)),.16)
    },
    // Printed surfaces with a changing radius, such as a paper cup or foil
    // pouch. Rows run bottom to top. Share normals across the wrapping seam.
    printGrid(name,rows,wrap=false) {
      const w=rows[0].length-1,h=rows.length-1
      const points=rows.map(row=>row.map(v=>new T.Vector3(...v).applyMatrix4(parent)))
      const grid=points.map((row,j)=>row.map((point,i)=>{
        const across=row[i<w?i+1:wrap?1:w].clone().sub(row[i?i-1:wrap?w-1:0])
        const up=points[Math.min(j+1,h)][i].clone().sub(points[Math.max(j-1,0)][i])
        return {point,normal:across.cross(up).normalize(),uv:printUV(name,i/w,j/h)}
      }))
      for(let j=0;j<h;j++)for(let i=0;i<w;i++)for(const t of [0,1,3,0,3,2]){
        const {point,normal,uv}=grid[j+(t>>1)][i+t%2]
        sheets.push(point.x,point.y,point.z)
        sheetN.push(normal.x,normal.y,normal.z)
        sheetUV.push(...uv)
      }
    },
    // Tight contact under small things. The baked light holds the rest.
    shade(x,y,z,w,d,alpha=.5) {
      if(w>.4||d>.4) return
      quad(parent,x,y,z,w,d,-Math.PI/2,0,0,decals,null,(a,b)=>{decalUV.push(a*2-1,b*2-1);decalTint.push(0,0,0,alpha*.6)})
    },
    // Screens and lamps cast real light now.
    glow() {}
  })
  function finish(baked) {
    const verts=count, prints=sheets.length/3
    const attribute=(a,size,normal)=>new T.BufferAttribute(a,size,normal)
    const position=pos.done(), index=tris.a.subarray(0,tris.n)
    const light=(from,size)=>{
      if(baked && baked.length>=(from+size)*4) return baked.subarray(from*4,(from+size)*4)
      const out=new Uint8Array(size*4)
      for(let i=0;i<size;i++)out.set([118,118,118,0],i*4)
      return out
    }
    const kit={verts,prints,position,shadeA:light(0,verts),shadeB:light(verts,verts)}
    // Lit parts carry their circuit where the others carry baked light.
    const glows=glow.done()
    for(let i=0;i<glows.length;i+=5)for(let j=0;j<3;j++) {
      const q=index[glows[i]*3+j]
      kit.shadeB[q*4]=glows[i+4]?0:255
    }
    const material=surfaceMaterial(shared,lamps,small,fixed), woven=surfaceMaterial(shared,lamps,small,fixed,true), tones=tone.done()
    // Both move with a rolling chair.
    woven.uniforms.turn=material.uniforms.turn; woven.uniforms.place=material.uniforms.place
    const coords=new Float32Array(grain.n)
    for(let i=0;i<coords.length;i++)coords[i]=grain.a[i]/2000
    const attrs={position:attribute(position,3),normal:attribute(nor.done(),4,true),tone:attribute(tones,4,true),
      grain:attribute(coords,2),bakeA:attribute(kit.shadeA,4,true),bakeB:attribute(kit.shadeB,4,true)}
    // Allocate each bay's final index once. Building JavaScript number
    // arrays here would temporarily duplicate several million indices.
    const bays=new Map()
    const keyFor=v=>{
      const net=tones[v*4+3]===MATERIAL.net
      const z=Math.floor(position[v*3+2]/BAY), x=position[v*3]<0?0:1
      return (fixed?0:z*2+x)+(net?1000:0)
    }
    for(let i=0;i<index.length;i+=3) {
      const key=keyFor(index[i])
      if(!bays.has(key))bays.set(key,{count:0})
      bays.get(key).count+=3
    }
    for(const bay of bays.values()) {bay.list=new Uint32Array(bay.count);bay.count=0}
    for(let i=0;i<index.length;i+=3) {
      const bay=bays.get(keyFor(index[i]))
      bay.list[bay.count++]=index[i]
      bay.list[bay.count++]=index[i+1]
      bay.list[bay.count++]=index[i+2]
    }
    for(const [key,{list}] of bays) {
      const g=new T.BufferGeometry()
      for(const k in attrs)g.setAttribute(k,attrs[k])
      g.setIndex(new T.BufferAttribute(list,1))
      const b=new T.Box3()
      for(const i of list)b.expandByPoint(p.fromArray(position,i*3))
      g.boundingBox=b; g.boundingSphere=b.getBoundingSphere(new T.Sphere())
      root.add(new T.Mesh(g,key>500?woven:material))
    }
    const batch=(data,sizes,mat)=>{
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(data,3))
      for(const [name,list,size] of sizes) g.setAttribute(name,list instanceof T.BufferAttribute?list:new T.Float32BufferAttribute(list,size))
      const mesh=new T.Mesh(g,mat)
      root.add(mesh)
      return mesh
    }
    if(decals.length) batch(decals,[['uv',decalUV,2],['tint',decalTint,4]],new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.CustomBlending,
      blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
      blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
      vertexShader:`
        attribute vec4 tint;
        varying vec4 C;
        varying vec2 U;
        void main(){ U=uv; C=tint; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`
        varying vec4 C;
        varying vec2 U;
        void main(){ float d=max(0.,1.-dot(U,U)); gl_FragColor=C*d*d; }`
    })).renderOrder=-1
    if(sheets.length) {
      kit.printA=light(verts*2,prints); kit.printB=light(verts*2+prints,prints)
      batch(sheets,[['uv',sheetUV,2],['facing',sheetN,3],['bakeA',attribute(kit.printA,4,true)],['bakeB',attribute(kit.printB,4,true)]],
        printMaterial(shared,officePrints(small),lamps,small))
    }
    if(panels.length) {
      const map=createOfficeScreens(small)
      map.anisotropy=small?2:8
      batch(panels,[['uv',panelUV,2],['facing',panelN,3]],displayMaterial(shared,map,lamps,small))
      kit.screens=map.image
    }
    // For the light tracer in tools/office. Nothing in the game reads this.
    if(owner) Object.assign(kit,{index,normal:attrs.normal.array,tone:tones,owner:owner.done(),glow:glows,
      panels:Float32Array.from(panels),cells:Uint32Array.from(panelCell),sheets:Float32Array.from(sheets),sheetN:Float32Array.from(sheetN)})
    return Object.assign(kit,{material,length:(verts+prints)*2})
  }
  return {k:kit(new T.Matrix4(),{}),finish}
}
