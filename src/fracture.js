import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three'

// The window, the crack texture and the jet have one point of origin.
// The hole stays slightly in front of the old reflection at x = -1.40.
const impact = 1.1, burst = 3.1
const sheets = new WeakMap()
const vertex = `
  uniform float age, level, rise, calm;
  attribute vec3 centre, velocity, motion, bary;
  varying vec3 edge, eye, face;
  varying vec2 local;
  varying float kind, fade, id, above;
  vec3 turn(vec3 v,vec3 axis,float c,float s) {
    return c*v+s*cross(axis,v)+(1.-c)*dot(axis,v)*axis;
  }
  void main(){
    kind=motion.x;
    id=motion.z;
    float t=age-motion.y;
    edge=bary;
    local=position.zy;
    face=vec3(1.,0.,0.);
    fade=1.;
    vec3 p=position;
    if(kind<.5 || kind>3.5) {
      // The individual pieces release at slightly different times.
      fade=smoothstep(-.01,.045,t);
    } else if(kind<1.5) {
      float flight=max(0.,t);
      vec3 axis=normalize(vec3(.24,sin(id*137.),cos(id*97.)));
      float angle=flight*(7.+id*18.)*(1.-.69*calm);
      float c=cos(angle),s=sin(angle);
      p=centre+turn(position-centre,axis,c,s);
      p+=velocity*flight;
      p.y-=4.905*flight*flight;
      face=turn(face,axis,c,s);
      float r=length(centre.zy);
      fade=smoothstep(-2.01,-1.92,age-r*2.3);

      if(flight>.88) fade=0.;
    } else {
      // Solve the collision against a plane ascending at the flood rate.
      // Ripple centres stay put even as the water climbs past each shard.
      float vy=velocity.y-rise;
      float h=max(.001,1.34+centre.y-level+rise*t);
      float hit=(vy+sqrt(vy*vy+19.62*h))/9.81;
      float after=t-hit;
      p=centre+velocity*hit;
      p.y=level-1.34+.014;
      if(kind<2.5){
        local=position.xy;
        p.xz+=position.xy*(.013+max(0.,after)*(.43+.25*id));
        fade=smoothstep(0.,.043,after)*(1.-smoothstep(.042,.39,after));
      } else {
        // Secondary drops leave the impact point in a short fan.
        float tick=clamp(after,0.,.37);
        float up=.49+id*1.17;
        vec3 d=vec3(cos(id*88.)*.67,up,sin(id*88.)*.67);
        p+=d*tick+position;
        p.y-=4.905*tick*tick;
        fade=step(0.,after)*(1.-smoothstep(.11*up,.205*up,after));
      }
    }
    vec4 world=modelMatrix*vec4(p,1.);
    above=world.y-level;
    eye=cameraPosition-world.xyz;
    face=mat3(modelMatrix)*face;
    gl_Position=projectionMatrix*viewMatrix*world;
    if(fade<.001)gl_Position=vec4(2.,2.,2.,1.);
  }`

const fragment = `
  uniform float age, light, calm;
  varying vec3 edge, eye, face;
  varying vec2 local;
  varying float kind, fade, id, above;
  void main(){
    if(fade<.001 || (kind>.5 && kind<1.5 && above<0.))discard;
    if(kind<.5){
      // The dark gap replaces the intact reflection behind the spray.
      float rim=smoothstep(.13,.43,length(local));
      gl_FragColor=vec4(vec3(.005,.012,.017)*(.23+rim)*light,.94*fade);
    } else if(kind>3.5) {
      // Teeth left hanging on the gasket, with a polished edge and darker
      // thickness at the back of each chip.
      vec3 px=edge/max(fwidth(edge),vec3(.0001));
      float cut=1.-smoothstep(.05,.86,min(px.x,px.z));
      float bevel=1.-smoothstep(.5,2.85,min(px.x,px.z));
      vec3 glass=mix(vec3(.017,.046,.059),vec3(.036,.133,.117),bevel)
                +vec3(.46,.69,.76)*cut*(.53+.85*id);
      gl_FragColor=vec4(glass*light,fade*(.5+.3*id));
    } else if(kind<1.5){
      vec3 px=edge/max(fwidth(edge),vec3(.0001));
      float line=1.-smoothstep(.02,.79,min(px.x,min(px.y,px.z)));
      vec3 look=normalize(eye), n=normalize(face);
      float grazing=1.-abs(dot(n,look));
      vec3 r=reflect(-look,n);
      // Project both banks of lights onto the tumbling shard. Its edge
      // catches the fixture before the broad face, then falls dark.
      vec3 pos=cameraPosition-eye;
      float dist=(2.145-pos.y)/max(.025,r.y);
      vec2 lamp=pos.xz+r.xz*dist;
      float gap=abs(fract((lamp.y-.03)/1.38)-.5);
      float tube=(1.-smoothstep(.019,.10,abs(abs(lamp.x)-.57)))
                 *(1.-smoothstep(.4,.48,gap))*smoothstep(.05,.42,r.y);
      float glint=.55*grazing*grazing+2.16*tube;
      float freeGlass=smoothstep(.012,.075,age);
      float hot=(.14+.26*id+.16*grazing)*line+glint*freeGlass*(1.-.55*calm);
      vec3 tint=vec3(.038,.111,.136)+vec3(.83,.95,1.)*hot;
      float opacity=.007+line*(.089+.113*id)+freeGlass*(.17+.16*id+glint+line*.25);
      gl_FragColor=vec4(tint*light,fade*min(.92,opacity));
    } else {
      float a=.81;
      if(kind<2.5){
        float d=length(local);
        a=(1.-smoothstep(.008,.033+fwidth(d),abs(d-.85+.036*sin(local.x*14.+id*17.))))*.44;
      }
      gl_FragColor=vec4(vec3(.61,.86,.96)*light,a*fade*(1.-.5*calm));
    }
  }`

// Three irregular fracture rings around the impact. The crack and each
// detached face use the very same vertices. One buffer holds the complete
// effect, including the small rings and spray where the shards come down.
function brokenPane() {
  let seed=757
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const pieces=[], count=17
  const hub=[0,0,0]
  let ring=Array(count).fill(hub)
  for(const radius of [.062,.155,.294,.404]){
    const next=ring.map((_,i)=>{
      const a=(i+(rand()-.5)*.62)*Math.PI*2/count
      const size=radius*(.75+.36*rand())
      return [0,Math.sin(a)*size*.89,Math.cos(a)*size]
    })
    for(let i=0;i<count;i++){
      const j=(i+1)%count
      pieces.push([ring[i],next[i],next[j]])
      if(ring[i]!==hub)pieces.push([ring[i],next[j],ring[j]])
    }
    ring=next
  }
  const geom=new BufferGeometry()
  const data={position:[],bary:[],centre:[],velocity:[],motion:[]}
  const basis=[[1,0,0],[0,1,0],[0,0,1]]
  function tri(coords,kind,part,seed=part.id) {
    for(let i=0;i<3;i++){
      data.position.push(...coords[i])
      data.bary.push(...basis[i])
      data.centre.push(...part.origin)
      data.velocity.push(...part.velocity)
      data.motion.push(kind,part.delay,seed)
    }
  }
  const shards=pieces.map(([a,b,c])=>{
    const origin=a.map((v,i)=>(v+b[i]+c[i])/3)
    const r=Math.hypot(origin[1],origin[2])
    const velocity=[2.13+rand()*1.59,origin[1]*2.1+rand()*1.38-.27,origin[2]*2.82+rand()-.5]
    const delay=.35*r+rand()**4*.38
    return {coords:[a,b,c],origin,velocity,delay,id:rand()}
  })
  for(const p of shards)tri(p.coords,0,p)
  for(let i=0;i<count;i++) {
    const a=ring[i],b=ring[(i+1)%count]
    const protrusion=.63+.31*rand()
    const chip=a.map((v,j)=>(v*.42+b[j]*.58)*protrusion)
    tri([a,chip,b],4,{origin:hub,velocity:hub,delay:.16,id:rand()})
  }
  const hole=data.position.length/3
  for(const p of shards)tri(p.coords,1,p)
  const q=[[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]]
  for(let i=0;i<shards.length;i+=4){
    const part=shards[i]
    tri([q[0],q[1],q[2]],2,part)
    tri([q[2],q[3],q[0]],2,part)
    for(let k=0;k<5;k++)tri([[0,0,-.005],[.003,.022,.002],[-.002,0,.004]],3,part,rand())
  }
  for(const [key,v] of Object.entries(data))geom.setAttribute(key,new BufferAttribute(new Float32Array(v),3))
  geom.userData.hole=hole
  const material=new ShaderMaterial({
    transparent:true, depthWrite:false, side:DoubleSide, forceSinglePass:true,
    uniforms:{age:{value:0},light:{value:1},level:{value:0},rise:{value:0},calm:{value:0}},
    vertexShader:vertex, fragmentShader:fragment
  })
  const mesh=new Mesh(geom,material)
  mesh.name='Broken flood window'
  mesh.frustumCulled=false
  mesh.renderOrder=6.5
  return mesh
}

export function fracture(n,dt) {
  let pane=sheets.get(n)
  if(n.kind!=='flood' || !n.started || n.complete) {
    if(pane)pane.visible=false
    n.fracture=null
    return
  }
  if(n.wait)return
  const state=n.fracture ??= {hit:false,broken:false}
  const age=n.scareAge
  if(age<impact)return
  const z=-4.28*n.entry
  if(!state.hit){
    state.hit=true
    n.dr.hit(0,-1,z,1.34,.94)
  }
  if(age>=burst)state.broken=true
  if(!n.scene?.add)return
  if(!pane){
    pane=brokenPane()
    sheets.set(n,pane)
    n.scene.add(pane)
  }
  pane.visible=true
  pane.position.set(-1.376,1.34,z)
  pane.scale.z=-n.entry
  const u=pane.material.uniforms
  u.age.value=age-burst
  u.level.value=n.dr.level
  u.rise.value=n.dr.level<n.dr.goal ? n.dr.rate : 0
  u.calm.value=n.calm?1:0
  u.light.value+=((.15+1.22*(n.lit?.[0] ?? .55))-u.light.value)*(1-Math.exp(-dt*16))
  const geom=pane.geometry
  geom.setDrawRange(0,age>burst+1.94 ? geom.userData.hole : Infinity)
}
