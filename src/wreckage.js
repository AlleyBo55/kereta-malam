// The broken carriage reuses one pair of meshes per journey. The opaque
// belongings draw first. The edges of glass and contact shadows follow.
import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group,
  Matrix4, Mesh, ShaderMaterial, Vector3
} from 'three'

const states = new WeakMap()
const {sin,cos,PI}=Math, tau=2*PI
const v=(x,y,z)=>new Vector3(x,y,z)
const up=v(0,1,0), across=v(1,0,0)
const steel=0x787d7c, black=0x171614, rubber=0x362c26, red=0x97110a

const vertexShader=`
  attribute vec3 pigment, edge;
  attribute vec2 tag;
  varying vec3 colorant, rim, wp, norm;
  varying vec2 kind, coord;
  void main(){
    wp=position; norm=normal; colorant=pigment;
    kind=tag; rim=edge; coord=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  }`
const fragmentShader=`
  uniform sampler2D noiseTex;
  uniform float light,entry,calm;
  uniform vec2 lamp;
  varying vec3 colorant, rim, wp, norm;
  varying vec2 kind,coord;
  void main(){
    float type=kind.x;
    vec2 q=coord;
    if(type>4.5){
      float d=dot(q-.5,q-.5);
      gl_FragColor=vec4(.0005,.0002,.0003,.58*(1.-smoothstep(.016,.255,d)));
      return;
    }
    vec3 V=normalize(cameraPosition-wp);
    vec3 N=normalize(norm);
    if(dot(V,N)<0.) N=-N;
    vec3 R=reflect(-V,N);
    float seed=kind.y;
    vec3 lightColor=vec3(.89,.92,.89);
    float wall=smoothstep(.65,1.31,abs(wp.x));
    float pool=1.-smoothstep(.15,.47,abs(fract((wp.z-.04)/5.52+.22*step(.0,wp.x))-.5));
    float danger=smoothstep(1.3,9.15,wp.z*entry);
    float l=light*(.44+.56*pool)*(.95-.26*wall);
    lightColor=mix(lightColor,vec3(1.37,.064,.025),danger)*max(.032,l);
    lightColor+=vec3(.05,.002,.001)*(.20+.8*pool);
    float train=lamp.y*exp(-.46*(lamp.x-wp.z)*(lamp.x-wp.z));
    lightColor+=vec3(.61,.31,.13)*train;
    vec2 tex=wp.xz+wp.y*.8;
    vec2 noise=texture2D(noiseTex,tex*.31).rg;
    float dirt=texture2D(noiseTex,tex*.054).b;
    vec3 c=colorant;
    float opacity=1.,shine=.0;
    if(type>.5 && type<1.5){
      vec3 px=rim/max(fwidth(rim),vec3(.00001));
      float edgeLight=1.-smoothstep(.045,.96,min(px.x,min(px.y,px.z)));
      float grazing=pow(1.-abs(dot(V,N)),2.);
      float t=(2.1-wp.y)/max(.01,R.y);
      vec3 hit=wp+R*t;
      float strip=1.-smoothstep(.02,.11,abs(abs(hit.x)-.60));
      float tubeGap=abs(fract((hit.z-.03)/1.38)-.5);
      float flash=strip*smoothstep(.01,.09,R.y)*(1.-.72*calm)*(1.-smoothstep(.36,.47,tubeGap));
      float glint=.29*grazing+.89*flash;
      float thickness=1.-smoothstep(.44,2.36,min(px.x,min(px.y,px.z)));
      c*=.52+.24*dirt+.19*seed;
      c+=vec3(.021,.108,.089)*thickness*(1.-edgeLight);
      c+=vec3(.52,.72,.77)*(glint+(.53+seed*.77)*edgeLight);
      opacity=min(.95,.26+.13*seed+.44*edgeLight+.56*glint);
    } else if(type>1.5 && type<2.5){
      // Creased timetable sheets, printed boarding slips and torn tickets.
      float header=step(.81,q.y)*step(q.y,.935);
      float block=step(.066,q.x)*step(q.x,.93);
      float row=step(fract(q.y*29.+.38),.48);
      float col=step(fract(q.x*3.),.87);
      float lines=step(.12,q.y)*step(q.y,.77)*block*row*col;
      c=mix(c,seed<.52?vec3(.32,.011,.008):vec3(.003,.052,.109),block*header);
      c*=1.-.73*lines*smoothstep(.28,.62,noise.x);
      c*=1.-.65*step(q.x,.47)*step(q.y,.13)*step(.5,fract(q.x*56.));
      c*=.78+.25*noise.y;
    } else if(type>2.5){
      shine=.23*pow(max(0.,dot(R,normalize(vec3(.36,1.,.04)))),16.);
      c+=.21*smoothstep(.74,.99,abs(R.y));
    }
    float stain=smoothstep(.63,.81,dirt+.15*noise.x+.34*seed);
    c=mix(c,c*vec3(.35,.016,.008)+vec3(.11,.0007,.001),stain);
    float facing=max(0.,dot(N,normalize(vec3(.27,1.,.04))));
    vec3 lit=c*(.41+.59*facing)+shine;
    gl_FragColor=vec4(lit*lightColor,opacity);
  }`

function build(n){
  let seed=24509
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const group=new Group()
  group.name='Car five · wreckage'
  const uniforms={light:n.ctx.dim,noiseTex:{value:n.ctx.noise},lamp:n.ctx.pass,
    entry:{value:n.entry},calm:{value:n.calm?1:0}}
  const buffer=()=>({position:[],pigment:[],edge:[],tag:[],uv:[]})
  const opaque=buffer(),glass=buffer()
  const colors=new Map()
  const uv0=[[0,0],[1,0],[1,1]],uv1=[[0,0],[1,1],[0,1]]
  function tri(a,b,c,color,type=0,grain=random(),uv=uv0) {
    const data=type===1||type===5?glass:opaque
    if(!colors.has(color))colors.set(color,new Color(color))
    const rgb=colors.get(color)
    let i=0
    for(const p of [a,b,c]){
      data.position.push(p.x,p.y,p.z)
      data.pigment.push(rgb.r,rgb.g,rgb.b)
      data.edge.push(+(i===0),+(i===1),+(i===2))
      data.tag.push(type,grain)
      data.uv.push(...uv[i++])
    }
  }
  function quad(a,b,c,d,color,type=0,grain=random()){
    tri(a,b,c,color,type,grain)
    tri(a,c,d,color,type,grain,uv1)
  }
  function flat(p,w,h,a,color,type=0){
    const at=(x,z)=>v(p.x+w*x*cos(a)-h*z*sin(a),p.y,p.z+w*x*sin(a)+h*z*cos(a))
    quad(at(-.5,-.5),at(.5,-.5),at(.5,.5),at(-.5,.5),color,type)
  }
  const shadow=(p,w,h,a=0)=>flat(p,w,h,a,0,5)
  function rod(a,b,r,color,type=0,segments=7,r2=r){
    const axis=b.clone().sub(a).normalize()
    const side=v().crossVectors(axis,Math.abs(axis.y)>.95?across:up).normalize()
    const norm=v().crossVectors(axis,side)
    let last,end
    for(let j=0;j<=segments;j++){
      const angle=tau*j/segments
      const d=v().addScaledVector(side,cos(angle)).addScaledVector(norm,sin(angle))
      const x=a.clone().addScaledVector(d,r),y=b.clone().addScaledVector(d,r2)
      if(j){
        quad(last,end,y,x,color,type)
        if(r>.026){tri(a,last,x,color,type);tri(b,y,end,color,type)}
      }
      last=x;end=y
    }
  }
  function wire(fn,steps,r,color,type=0){
    let last=fn(0)
    for(let i=1;i<=steps;i++){
      const next=fn(i/steps)
      rod(last,next,r,color,type,5)
      last=next
    }
  }

  // Shards still hanging in the rubber seals. The same 22 radial cuts
  // remove the reflective pane in BLOOD_G. Half the glass fell on the seats.
  for(const side of [-1,1])for(const bay of [-1,0,1]){
    const z=bay*4.82+side*.36,y=1.245+.013*bay,phase=bay*2.1+side
    const cut=i=>{
      const a=tau*i/22-PI
      const r=.224+.053*sin(i*2.39+phase)+.036*cos(i*4.152-phase)
      return v(side*1.422,y+.865*r*sin(a),z+r*cos(a))
    }
    for(let i=0;i<22;i++){
      const a=cut(i),b=cut((i+1)%22)
      const chip=a.clone().lerp(b,.17+random()*.66)
      chip.lerp(v(side*1.416,y,z),.09+.47*random())
      chip.x-=side*(.006+random()**3*.053)
      tri(a,b,chip,i%4?0x94acac:0x8e1b18,1)
      rod(a,b,.0026,0x759094,3,4)
    }
    for(let j=0;j<(n.ctx.small?62:98);j++){
      const floor=j%2===0
      const x=side*(floor?.23+.415*random():.74+.362*random())
      const h=floor?.005:.433-(Math.abs(x)-.69)*.055
      const d=z+(random()-.5)*(floor?2.32:1.37)
      const size=.013+random()**2*(floor?.068:.083)
      const pos=v(x,h+random()*.006,d)
      const angle=random()*tau
      const point=(a,scale,lift)=>v(x+size*scale*cos(a),pos.y+lift,d+size*scale*sin(a))
      const a=point(angle,1,.003),b=point(angle+2.45,.8,.001),c=point(angle+4.07,.45,.004+random()*size*.52)
      if(size>.046)shadow(v(x,h-.002,d),.15,.083,angle)
      tri(a,b,c,j%6?0x86a3a5:0x8c2d2b,1)
      if(j%3===0)tri(a,c,point(angle+5.26,.58,.002),0x92a4a4,1)
    }
  }

  // A bag thrown against a divider and its spilled tickets and papers.
  for(const [x,z,a] of [[-.86,2.39,.36],[.937,-2.34,-.67],[.93,4.08,.06],[-.91,-4.75,-.34]]){
    const base=Math.abs(z)>3?.416:.009
    const local=(s,t,y)=>v(x+s*cos(a)-t*sin(a),base+y,z+s*sin(a)+t*cos(a))
    shadow(local(0,0,-.006),.57,.74,a)
    const point=(t,w,l,y)=>{
      const c=cos(t),s=sin(t)
      return local(w*Math.sign(c)*Math.abs(c)**.38,l*Math.sign(s)*Math.abs(s)**.38,y)
    }
    let prior
    for(const [w,l,y,c] of [[.113,.168,0,black],[.144,.211,.025,black],
      [.145,.214,.077,rubber],[.146,.215,.084,steel],[.148,.213,.089,black],
      [.146,.204,.123,0x392724],[.12,.193,.146,rubber],[0,0,.16,0x4b3127]]){
      const row=[]
      for(let j=0;j<=24;j++){
        const p=point(tau*j/24,w,l,y)
        if(prior&&j)quad(prior[j-1],prior[j],p,row[j-1],c)
        row.push(p)
      }
      prior=row
    }
    wire(t=>local(-.063+.13*t,.19+.089*sin(PI*t),.086),9,.013,black)
    for(const s of [-1,1]){
      wire(t=>local(.079*s,-.207+.407*t,.118+.047*sin(t*PI)),9,.009,black)
      rod(local(.08*s,.01,.165),local(.08*s,.04,.165),.014,steel,3,6)
    }
    for(let j=0;j<12;j++){
      const dir=x<0?-1:1
      const px=dir*(.316+random()*.293)
      const size=j%4===0?.215:.06+.052*random(), turn=random()*tau
      const d=z+(random()-.5)*1.62
      shadow(v(px,.002,d),size*1.47,size*1.98,turn)
      flat(v(px,.005+j*.001,d),size,size*1.4,turn,j%3?0xd3cbb8:0xd5b594,2)
    }
  }
  for(let j=0;j<18;j++){
    const x=(j%2?1:-1)*(.38+.22*random()),z=(random()-.5)*12.28
    const a=random()*tau,axis=v(cos(a),0,sin(a))
    const at=(d,h=0)=>v(x,.038+h,z).addScaledVector(axis,d)
    shadow(v(x,.002,z),.224,.128,a)
    rod(at(-.059),at(.059),.034,steel,3,9)
    rod(at(-.05),at(.05),.035,j%3?red:0x355874,0,10)
    rod(at(-.033),at(-.022),.036,0xe1cfa5,0,10)
    rod(at(.06),at(.062),.024,0x434641,3,9)
  }

  // The damaged straps use the train's existing car-local instances.
  // Detached handles stay on the ground below the matching severed straps.
  const straps=[]
  for(const [i,base] of n.car.base.entries()){
    const [x,,z]=base.elements.slice(12,15)
    if(Math.abs(x)<.65||Math.abs(z)>6.55||random()<.52)continue
    const cut=random()>.62
    const stretch=cut?.29+random()*.4:1.29+random()*.88
    const strap=base.clone().multiply(new Matrix4().makeRotationZ((random()-.5)*1.52))
    const ring=strap.clone().multiply(new Matrix4().makeTranslation(0,-.2*(stretch-1),0))
    ring.multiply(new Matrix4().makeRotationY((random()-.5)*1.72))
    if(cut) {
      ring.setPosition(x,-8,z)
      const px=Math.sign(x)*(.362+.167*random())
      shadow(v(px,.003,z),.21,.19)
      wire(t=>v(px+.062*cos(t*tau),.014,z+.062*sin(t*tau)),17,.010,0xb7ad93)
      rod(v(px,.012,z+.061),v(px-.042,.008,z+.18),.009,rubber,0,4)
    }
    strap.scale(v(1,stretch,1))
    straps.push({i,base,strap,ring})
  }
  for(const [x,z] of [[.61,3.88],[-.61,-1.03],[.61,-4.53],[-.61,5.12]]){
    const side=Math.sign(x)
    const h=.68+.15*random()
    for(let i=0;i<2;i++) {
      const cable=t=>v(x+side*(.11*t+.035*sin(5*t+i)),2.084-h*t,z+.19*t+.083*sin(9*t+i*.7))
      wire(cable,22,.0055,i?red:black)
      const end=cable(1)
      rod(end,end.clone().add(v(.004,-.042,0)),.003,0xd38846,3,5)
    }
  }
  for(const data of [opaque,glass]){
    const geom=new BufferGeometry()
    for(const name in data){
      const size=name==='tag'||name==='uv'?2:3
      geom.setAttribute(name,new Float32BufferAttribute(data[name],size))
    }
    geom.computeVertexNormals()
    const transparent=data===glass
    const mat=new ShaderMaterial({uniforms,vertexShader,fragmentShader,side:DoubleSide,
      transparent,forceSinglePass:true,depthWrite:!transparent})
    const mesh=new Mesh(geom,mat)
    mesh.renderOrder=transparent?6.2:0
    group.add(mesh)
  }
  group.visible=false
  n.scene.add(group)
  return {group,straps,uniforms}
}

export function prepareWreckage(n){
  if(!n.scene?.add||!n.car?.base||!n.ctx?.dim)return
  let state=states.get(n)
  if(!state){
    state=build(n)
    states.set(n,state)
  }
  return state
}
export function wreckage(n){
  const active=n.kind==='blood'&&!n.complete&&!n.wait&&n.started
  const state=states.get(n)||(active&&prepareWreckage(n))
  if(!state)return
  state.uniforms.entry.value=n.entry
  const on=!!active
  if(on===state.group.visible)return
  state.group.visible=on
  const [bands,handles]=n.car.mesh
  for(const {i,base,strap,ring} of state.straps){
    bands.setMatrixAt(i,on?strap:base)
    handles.setMatrixAt(i,on?ring:base)
  }
  bands.instanceMatrix.needsUpdate=handles.instanceMatrix.needsUpdate=true
}
