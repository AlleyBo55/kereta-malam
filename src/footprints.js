import {
  BufferGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, MathUtils, Matrix4, ShaderMaterial
} from 'three'
import { bloodAt } from './blood.js'
import { PITCH } from './train.js'
import { trail } from './trail.js'

const {smoothstep}=MathUtils
const capacity=40

// A single batch of sole impressions. Every instance keeps the contact's
// facing and original film thickness, independently of the moving shoe.
function batch(n) {
  // One floor quad plus a small fan of droplets in the same draw.
  const geo=new BufferGeometry(), vertices=[], index=[]
  const drops=n.calm?0:n.ctx.small?8:16
  for(let i=0;i<=drops;i++){
    const j=i*4
    vertices.push(-1,i,-1,-1,i,1,1,i,-1,1,i,1)
    index.push(j,j+1,j+2,j+2,j+1,j+3)
  }
  geo.setAttribute('position',new Float32BufferAttribute(vertices,3))
  geo.setIndex(index)
  const ink=new InstancedBufferAttribute(new Float32Array(capacity*4),4)
  geo.setAttribute('ink',ink)
  const clock={value:0}
  const mat=new ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    uniforms:{clock,light:n.ctx.dim},
    vertexShader:`attribute vec4 ink; uniform float clock;
      varying float airborne; varying vec4 mark; varying vec2 p; varying vec3 w;
      void main() {
        mark=ink;
        float t=clock-ink.z;
        airborne=position.y;
        gl_Position=vec4(2.,2.,2.,1.);
        if(ink.w==0. || (ink.y<.02 && t>37.))return;
        if(airborne>.5){
          if(t>.31)return;
          // Metres per second, gravity pulling the spray back to the floor.
          float id=airborne+ink.z;
          float vx=sin(id*16.458),vz=cos(id*24.401);
          float vy=.55+.94*fract(id*2.377);
          float y=t*(vy-4.905*t);
          if(y<=0.)return;
          vec3 at=vec3(sign(vx)*.048+vx*.43*t,y,vz*(.086+.28*t));
          vec4 eye=viewMatrix*modelMatrix*instanceMatrix*vec4(at,1.);
          p=position.xz;
          eye.xy+=p*vec2(.0032,.0058)*(.65+.6*abs(vz))*max(ink.x,ink.y);
          gl_Position=projectionMatrix*eye;
          return;
        }
        vec3 local=position*vec3(.16,0.,.22);
        p=vec2(local.x*ink.w,-local.z);
        vec4 world=modelMatrix*instanceMatrix*vec4(local,1.);
        w=world.xyz; gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`varying float airborne; varying vec4 mark; varying vec2 p; varying vec3 w;
      uniform float clock,light;
      float hash(vec2 v){vec3 m=fract(v.xyx*.1031);m+=dot(m,m.yzx+33.33);return fract((m.x+m.y)*m.z);}
      void main() {
        if(mark.w==0.)discard;
        float age=clock-mark.z;
        float water=mark.x*(1.-smoothstep(7.,37.,age)),blood=mark.y;
        float strength=max(water,blood);
        if(strength<.02)discard;
        if(airborne>.5){
          float a=1.-smoothstep(.16,1.,dot(p,p));
          vec3 liquid=mix(vec3(.28,.45,.49),vec3(.23,.002,.003),smoothstep(.0,.34,blood));
          float shine=1.-smoothstep(.01,.16,length(p-vec2(-.19,.31)));
          gl_FragColor=vec4(liquid*(.37+light)+shine*.21,a*.8);
          return;
        }
        float grain=hash(floor((p+mark.z*.019)*325.));
        // Rounded toe, narrow waist and a worn inside arch.
        float x=p.x+.007*smoothstep(.025,.13,p.y);
        float arch=exp(-pow(abs(p.y+.036)*24.,2.));
        float width=.051+.004*smoothstep(-.06,.04,p.y)-.010*arch;
        float rim=length(vec2(x-.007*arch,p.y-clamp(p.y,-.092,.085)))-width+.004*(grain-.5);
        float sole=1.-smoothstep(-.002,.0015,rim);
        vec2 tread=abs(fract(60.*vec2(p.y+.63*x,p.y-.63*x))-.5);
        float waffle=smoothstep(.24,.44,max(tread.x,tread.y));
        float strip=1.-smoothstep(.003,.007,-rim);
        float pat=mix(.19,1.,max(waffle,strip));
        // The missing corner in the left heel matches Kai’s observation.
        if(mark.w<0.)pat*=smoothstep(.004,.033,length(p-vec2(.027,-.126)));
        float fade=smoothstep(.04,.75,strength+.32*grain);
        float coat=sole*pat*fade*(.48+grain*.52);
        // Droplets scatter to the sides and settle on impact.
        float reach=smoothstep(0.,.16,age);
        vec2 q=p*68.;
        float seed=hash(floor(q)+mark.z);
        float drop=1.-smoothstep(.03,.28,length(fract(q)-.5));
        coat+=step(.91,seed)*drop*(1.-smoothstep(.018,.092*reach+.02,rim))*(1.-sole);
        float ring=1.-smoothstep(.0,.006,abs(rim-.052*reach));
        coat+=ring*water*.52*(1.-smoothstep(.04,.31,age));
        vec3 view=normalize(cameraPosition-w);
        float shine=pow(1.-clamp(view.y,0.,1.),3.);
        float tube=exp(-13.*abs(abs(w.x+view.x*2.15/max(.18,view.y))-.57));
        float wet=max(water,.31*blood*(1.-smoothstep(1.,16.,age)));
        vec3 c=mix(vec3(.008,.017,.018),vec3(.21,.0038,.0026),smoothstep(.0,.34,blood));
        c*=.35+light;
        c+=vec3(.63,.85,1.)*wet*(.08*shine+.21*tube+.021*strip*sole+.014*grain);
        gl_FragColor=vec4(c,clamp(coat*strength*1.42,0.,.94));
      }`
  })
  const mesh=new InstancedMesh(geo,mat,capacity)
  mesh.name='Kai · sole prints'
  mesh.count=0
  mesh.frustumCulled=false
  mesh.renderOrder=2
  n.scene.add(mesh)
  return {mesh,ink,clock,next:0,matrix:new Matrix4(),car:n.rake.k,fall:n.me.footfall}
}

export function prepareSteps(n) {
  if(!n.soles && globalThis.document?.createElement) n.soles=batch(n)
}

// Shift prior impressions with the train when its origin wraps. Marks more
// than a gangway behind Kai can be retired without changing either shoe.
function shift(b,car){
  const delta=(b.car-car)*PITCH
  b.car=car
  if(!delta)return
  const {mesh,ink}=b
  const a=mesh.instanceMatrix.array
  for(let i=0;i<mesh.count;i++){
    const z=a[16*i+14]+=delta
    if(Math.abs(z)>13.6)ink.setW(i,0)
  }
  mesh.instanceMatrix.needsUpdate=ink.needsUpdate=true
}

function pool(n,x,z) {
  if(n.kind!=='blood'||!n.started)return 0
  let liquid=bloodAt(x,z)
  const t=trail.value
  if(t.z>0){
    const step=(z*n.entry+9.57)/t.z
    const i=Math.round(step)
    const dz=(step-i)*t.z
    const cx=-n.entry*(.046*Math.sin(i*3.21)+(i%2?1:-1)*(.137+.087*dz))
    if(i>=0 && i<t.x && Math.abs(dz)<.145 && Math.abs(x-cx)<.058)
      liquid=Math.max(liquid,.56)
  }
  return smoothstep(liquid,.022,.52)
}

function stamp(b,f,x,z) {
  const i=b.next
  b.next=(i+1)%capacity
  const y=x>=1.62?-.027:.003+.012*smoothstep(Math.abs(z),9.69,9.76)
  b.matrix.makeRotationY(f.yaw).setPosition(x,y,z)
  b.mesh.setMatrixAt(i,b.matrix)
  b.ink.setXYZW(i,f.wet,f.blood,b.clock.value,f.side)
  b.mesh.count=Math.min(capacity,b.mesh.count+1)
  b.mesh.instanceMatrix.needsUpdate=b.ink.needsUpdate=true
}

export function shoeContact(n,feet,dt,depth){
  const b=n.soles
  if(!b)return
  if(b.car!==n.rake.k)shift(b,n.rake.k)
  b.clock.value+=dt
  const event=n.me.footfall!==b.fall
  b.fall=n.me.footfall
  for(const f of feet) {
    const hit=event && n.me.plantedSide===f.side
    const s=Math.sin(f.yaw), c=Math.cos(f.yaw)
    const x=f.position.x-.069*s, z=f.position.z-.069*c
    const puddle=n.floodExit?.crossed && z*n.floodExit.dir<-6.9 && Math.abs(x)<.58
    const soaking=depth>.036 || puddle
    f.wet=soaking?1:Math.max(0,(f.wet||0)-dt*.012)
    f.blood=depth>.09?0:f.blood||0
    if(f.lift<.012 && n.kind==='blood' && (hit||f.checked!==n.started)){
      f.checked=n.started
      const stain=Math.max(pool(n,x,z),pool(n,x-s*.095,z-c*.095),pool(n,x+s*.097,z+c*.097))
      f.blood=Math.max(f.blood,stain)
    }
    if(!hit || depth>.036 || Math.max(f.wet,f.blood)<.052) continue
    stamp(b,f,x,z)
    const red=f.blood>f.wet
    n.snd.play('slosh',{pan:f.side*.18,rate:red?.84:1.24,dur:red?.17:.13,
      lp:red?1650:3540,g:.22*Math.max(f.wet,f.blood),rev:.12,car:true})
    if(!soaking)f.wet*=.878
    f.blood*=.865
  }
}
