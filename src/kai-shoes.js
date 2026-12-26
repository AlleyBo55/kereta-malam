import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, Vector3 } from 'three'

const {sin, cos, PI, abs, sqrt} = Math
const {clamp, smoothstep, lerp} = MathUtils
const tau = PI * 2
const vec = (x,y,z) => new Vector3(x,y,z)
const up = vec(0,1,0)

// Longitudinal last. Each row describes distance ahead of the ankle,
// half-width, crown height and lateral offset toward the outside edge.
const last = [
  [-.072,.001,.076,0],[-.068,.021,.087,0],[-.062,.03,.093,0],
  [-.052,.036,.098,0],[-.032,.041,.097,0],[-.006,.043,.097,0],
  [.014,.043,.101,.001],[.031,.044,.111,.002],[.045,.045,.112,.003],
  [.064,.046,.10,.004],[.084,.048,.089,.005],[.102,.05,.078,.005],
  [.119,.053,.069,.003],[.132,.054,.064,.001],[.145,.054,.062,-.001],
  [.161,.053,.06,-.003],[.174,.05,.059,-.004],[.188,.044,.058,-.006],
  [.198,.036,.055,-.008],[.205,.026,.051,-.01],[.209,.015,.044,-.011],
  [.211,.001,.036,-.011]
]
export function shoe(side) {
  const vertices=[], colors=[], marks=[], faces=[]
  const palette={}
  function vertex(p,dye,light=1,kind=1) {
    const c=palette[dye] ??= new Color(dye)
    vertices.push(...p)
    colors.push(c.r*light,c.g*light,c.b*light)
    marks.push(p[0],-p[2],kind,side)
    return marks.length/4-1
  }
  function strip(a,b,closed=false) {
    if(!a)return
    for(let j=closed?0:1;j<a.length;j++){
      const i=(j+a.length-1)%a.length
      faces.push(a[i],a[j],b[j],a[i],b[j],b[i])
    }
  }
  function cord(path,r,dye,light=1,segments=5) {
    let prev,axis
    for(let i=0;i<path.length;i++){
      const p=path[i], t=path[Math.min(path.length-1,i+1)].clone().sub(path[Math.max(0,i-1)]).normalize()
      if(!axis) axis=(abs(t.y)>.94?vec(0,0,1):up.clone())
      axis.addScaledVector(t,-t.dot(axis)).normalize()
      const across=vec().crossVectors(axis,t)
      const row=[]
      for(let j=0;j<segments;j++){
        const a=tau*j/segments
        const q=p.clone().addScaledVector(axis,r*cos(a)).addScaledVector(across,r*sin(a))
        row.push(vertex(q.toArray(),dye,light,3))
      }
      strip(prev,row,true)
      prev=row
    }
  }
  const edge=last.map(p=>[...p,1]).concat([...last].reverse().map(p=>[...p,-1]))
  let prev
  // Gum tread, narrow black pinstripe and overlapping off-white foxing.
  for(const [h,w,c] of [[0,.947,0x543b2a],[.004,1.02,0xab9d86],[.008,1.045,0xd2cabb],
    [.018,1.045,0xf0ede6],[.019,1.046,0x292727],[.022,1.046,0x171619],
    [.023,1.045,0xece8e0],[.027,1.038,0xfbf6ea],[.028,1,0xe6e2d9],[.028,.94,0x77746d]]){
    const row=edge.map(([d,r,,offset,s])=>vertex([s*r*w+side*offset,h+.009*smoothstep(d,.152,.211),-d],c,.94+.06*cos(d*153),4))
    strip(prev,row,true)
    prev=row
  }
  function top(d,t,extra=0){
    const hi=Math.max(1,last.findIndex(row=>row[0]>=d))
    const lo=last[hi-1],b=last[hi],k=clamp((d-lo[0])/(b[0]-lo[0]),0,1)
    const x=t*lerp(lo[1],b[1],k)+side*lerp(lo[3],b[3],k)
    const l=.024+.009*smoothstep(d,.152,.211)
    const crown=sqrt(Math.max(0,1-abs(t)**3.05))
    const crease=.0015*sin(365*d+3*t)*Math.exp(-((d-.145)**2)/.00044)
    return vec(x,l+(lerp(lo[2],b[2],k)+crease-l)*crown+extra,-d)
  }
  function upper(rows,t0,t1,extra,dye,kind,sub){
    let prior
    for(const d of rows){
      const row=[]
      for(let j=0;j<=sub;j++){
        const t=lerp(t0,t1,j/sub)
        const ao=(.58+.42*smoothstep(d,.016,.128))*(.87+.13*cos(t*2.4))
        row.push(vertex(top(d,t,extra).toArray(),dye,ao,kind))
      }
      strip(prior,row);prior=row
    }
  }
  // One continuous canvas upper, suede vamp, curved facings, padded cuff.
  const rows=last.map(q=>q[0]), bone=0xf6f4e9, thread=0xd3d0c5
  upper(rows,-1,1,0,0x23242a,1,22)
  upper(rows.filter(d=>d>=.014&&d<=.132),-.48,.48,.0014,0x1b1b20,1,10)
  // Lay flat woven laces across the tongue. Curved cross-section rolls
  // the edge into the eye, so a lace stays flat over its neighbour.
  function tape(path,width,dye,kind=3) {
    let prev
    for(let j=0;j<path.length;j++){
      const t=path[Math.min(path.length-1,j+1)].clone().sub(path[Math.max(0,j-1)]).normalize()
      const axis=vec().crossVectors(t,up).normalize()
      const row=[]
      for(const v of [-1,-.79,.79,1]){
        const p=path[j].clone().addScaledVector(axis,width*v/2)
        p.y+=.0012*(1-v*v)
        row.push(vertex(p.toArray(),dye,abs(v)===1?.6:.95,kind))
      }
      strip(prev,row)
      prev=row
    }
  }
  const sample=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
  prev=null
  for(let i=0;i<=12;i++){
    const line=sample(24,k=>{
      const t=1.99*(k-.5)
      const d=lerp(.14-.036*t*t,.2105,i/12)
      return vertex(top(d,t,.0013).toArray(),0x242327,.9-.2*t*t,2)
    })
    strip(prev,line);prev=line
  }
  // Double needle seams across the suede and along the facings.
  for(const shift of [0,.0034])
    cord(sample(24,k=>{const t=(k-.5)*1.93;return top(.141+shift-.036*t*t,t,.002)}),.00067,thread,.9,4)
  for(const s of [-1,1]){
    const eyestay=[-.044,-.018,.012,.03,.046,.064,.084,.102,.119,.132]
    upper(eyestay,.34*s,.68*s,.0028,0x242328,2,7)
    for(const t of [.62,.68])cord(eyestay.map(d=>top(d,t*s,.0033)),.00078,thread,.93,4)
    // The leather wave follows the quarter in 3D. Sweep from the
    // narrow heel tab toward the wider instep, then under the vamp.
    let old
    const black=[]
    for(let i=0;i<=32;i++){
      const u=i/32,d=-.059+u*.181
      const wave=.049+.016*u+.014*Math.sin(u*6.65-1.63)+.012*(1-u)
      const row=[]
      for(const h of [-1,-.79,.79,1]){
        const y=wave+h*(.0059+.002*sin(PI*u))
        const low=top(d,1).y
        const t=Math.pow(Math.max(.025,1-((y-low)/(top(d,0).y-low))**2),1/3.05)
        const p=top(d,t*s,.0013)
        p.x+=s*.0017
        row.push(vertex(p.toArray(),bone,abs(h)===1?.67:.96,3))
        if(h===-1)black.push(p)
      }
      strip(old,row);old=row
    }
    cord(black,.00065,0x141519,.8,4)
    for(let j=0;j<7;j++){
      const d=.035+.015*j
      const eye=sample(8,u=>top(d+.0037*sin(tau*u),s*(.476+.076*cos(tau*u)),.0042))
      cord(eye,.00115,0x37363a,.88,4)
      if(j===6)continue
      tape(sample(10,u=>top(d+.015*u,s*.472*(1-2*u),.004+.0035*sin(PI*u)+(s>0?.0024:0))),.0083,bone)
    }
    const lean=side*s
    tape(sample(19,u=>top(.05+.015*sin(tau*u)+(.037+.012*lean)*sin(PI*u),
      s*.75*sin(PI*u),.013+.005*sin(PI*u))),.0068,bone)
    tape(sample(11,u=>top(.05+u*(.054-.011*lean),s*(.38*u+.25*sin(4*u)),.015-.005*u)),.0067,bone)
  }
  tape(sample(10,u=>top(.125,.95*(u-.5),.005)),.009,bone)
  cord(sample(12,u=>top(.05+.004*cos(tau*u),.13*sin(tau*u),.015)),.004,bone)
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(vertices,3))
  g.setAttribute('dye',new Float32BufferAttribute(colors,3))
  g.setAttribute('mark',new Float32BufferAttribute(marks,4))
  g.setIndex(faces);g.computeVertexNormals()
  return g
}

