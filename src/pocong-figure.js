// Pocong (Scary) by fdhlan21, CC BY 4.0. Packed and shaded for the train.
// https://sketchfab.com/3d-models/pocong-scary-d67d45b786cb4b69b345aef43ea4f59b
import {
  BufferAttribute, BufferGeometry, Group, MathUtils, Mesh, Object3D, ShaderMaterial, Vector3
} from 'three'
import {sceneFiles} from './load.js'

function unpack({buffer}){
  if(new TextDecoder().decode(new Uint8Array(buffer,0,8))!=='KRLPCG01')throw Error('Invalid Pocong model')
  const [count,len]=new Uint32Array(buffer,8,2)
  const packed=new Int16Array(buffer,16,count*9)
  const geometry=new BufferGeometry()
  function field(name,offset,n,scale){
    const values=new Float32Array(n*count)
    for(let i=0;i<count;i++)for(let j=0;j<n;j++)values[i*n+j]=packed[9*i+offset+j]/scale
    geometry.setAttribute(name,new BufferAttribute(values,n))
  }
  field('position',0,3,16384)
  field('normal',3,3,32767)
  field('uv',6,2,32767)
  field('occlusion',8,1,32767)
  geometry.setIndex(new BufferAttribute(new Uint16Array(buffer,16+packed.byteLength,len),1))
  geometry.computeBoundingSphere()
  return geometry
}

const vertexShader=`
  attribute float occlusion;
  uniform vec3 pivot;
  uniform float drawIn,grip,speech;
  varying vec3 p,eye,worldN;
  varying vec2 coords;
  varying float ao;
  void main(){
    p=position;
    coords=uv;
    ao=occlusion;
    vec3 q=position;
    // Close the gap between the teeth on the filter. Blend into the jaw so
    // neither the nose nor the knot follows this local lip movement.
    vec2 lips=q.xy-vec2(-.009,1.506);
    float seal=grip*smoothstep(.081,.112,q.z)*(1.-smoothstep(.008,.043,abs(lips.x)));
    seal*=1.-smoothstep(.014,.050,abs(lips.y));
    q.y-=seal*clamp(.676*lips.y,-.012,.0048);
    q.z+=seal*.003;
    // Only open the lower lip and jaw. The bound cloth and upper teeth stay put.
    float lower=(1.-smoothstep(-.009,.003,lips.y))*smoothstep(-.078,-.034,lips.y);
    float jaw=speech*lower*smoothstep(.072,.115,q.z)*(1.-smoothstep(.018,.058,abs(lips.x)));
    q.y-=jaw*.011;
    q.z-=jaw*.002;
    float angle=-.043*drawIn*smoothstep(1.33,1.455,q.y);
    mat2 nod=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
    q.yz=pivot.yz+nod*(q.yz-pivot.yz);
    float chest=1.-smoothstep(.02,.25,abs(q.y-1.235));
    q.xz*=1.+chest*.013*drawIn;
    vec3 n=normal;
    n.yz=nod*n.yz;
    worldN=mat3(modelMatrix)*n;
    vec4 world=modelMatrix*vec4(q,1.);
    eye=cameraPosition-world.xyz;
    gl_Position=projectionMatrix*viewMatrix*world;
  }`

const fragmentShader=`
  uniform sampler2D cloth,surface,rough,grain;
  uniform float ember,tube;
  uniform vec4 tunnel;
  varying vec3 p,eye,worldN;
  varying vec2 coords;
  varying float ao;

  float saturateDot(vec3 a,vec3 b){return clamp(dot(a,b),0.,1.);}
  void main(){
    vec3 N=normalize(worldN),V=normalize(eye);
    vec3 color=texture2D(cloth,coords,-.45).rgb;
    vec3 normalTex=texture2D(surface,coords,-.22).xyz*2.-1.;
    float r=texture2D(rough,coords).r;
    vec2 face=vec2(p.x+.011,p.y-1.555);
    float front=smoothstep(.075,.108,p.z);
    float skin=front*(1.-smoothstep(.82,1.06,length(face/vec2(.075,.114))));
    vec2 eyePos=vec2(abs(face.x)-.034,face.y-.032-.04*face.x);
    float eyes=skin*(1.-smoothstep(.007,.024,length(eyePos)));
    float iris=eyes*smoothstep(.016,.17,color.r-color.g);
    vec3 damp=texture2D(grain,vec2(p.x*1.4+p.z*.95,p.y*.85)).rgb;
    float trail=texture2D(grain,vec2(p.x*3.4-p.z*3.+.01*damp.r,p.y*.33)).r;
    float soil=1.-smoothstep(.02,.54,p.y-.125*damp.b-.09*trail);
    float wet=clamp(.46*soil+.28*(1.-r)+.24*trail+.52*skin,0.,1.);
    color*=mix(vec3(.91,.94,.88),vec3(.53,.51,.39),soil);
    color*=1.-.26*wet-.07*damp.g;
    // Reconstruct a tangent basis in world space. Preserve signs across mirrored charts.
    vec3 dx=-dFdx(eye),dy=-dFdy(eye);
    vec2 sx=dFdx(coords),sy=dFdy(coords);
    vec3 t=cross(dy,N),b=cross(N,dx);
    vec3 T=t*sx.x+b*sy.x,B=t*sx.y+b*sy.y;
    float inv=inversesqrt(max(1.e-20,max(dot(T,T),dot(B,B))));
    N=normalize(N*max(.6,normalTex.z)+inv*(T*normalTex.x+B*normalTex.y)*.76);
    // Both gangways share the same shroud. The strongest tube is on
    // the aisle side, and the blood-stained floor returns a dull red.
    vec3 L=normalize(vec3(.39*tunnel.w,.95,.45*tunnel.w));
    vec3 rear=normalize(vec3(-.58*tunnel.w,.58,-.81*tunnel.w));
    vec3 H=normalize(V+L);
    float lamp=smoothstep(.025,.68,tube);
    float wrap=max(0.,.15+.85*dot(L,N));
    float edge=pow(1.-saturateDot(V,N),3.);
    vec3 indirect=vec3(.095,.115,.127)*(.88+.28*N.y)*(.54+.46*lamp);
    indirect+=vec3(.062,.021,.013)*(.68-.54*N.y);
    vec3 direct=vec3(.51,.575,.55)*wrap*(.14+.86*lamp)+vec3(.104,.133,.149)*saturateDot(N,rear);
    float gloss=pow(saturateDot(N,H),mix(24.,128.,wet));
    float nap=(1.-skin)*(1.-wet)*(.5+damp.g)*edge;
    vec3 specular=vec3(.81,.93,1.)*(gloss*(.01+.067*wet)+edge*.012+nap*.026)*(.26+.74*lamp);
    vec3 c=(color*(indirect+direct)+specular)*ao;
    // Only the scarlet parts of the original irises catch light inside the sockets.
    c+=iris*vec3(.41,.045,.009)*color.r;
    c+=vec3(.89,.86,.69)*eyes*pow(saturateDot(N,H),105.)*.11;
    // A short warm reflection under the teeth follows the drag on the cigarette.
    vec3 toCoal=vec3(-.009,1.49,.205)-p;
    float warmth=ember*front*max(0.,1.-length(toCoal)*5.2);
    c+=vec3(1.,.22,.054)*warmth*warmth*(.036+color*.61);
    c*=mix(.13,1.,smoothstep(0.,.121,p.y));
    gl_FragColor=vec4(c,1.);
  }`

export async function createPocong(n,signal){
  const {bytes,tex}=sceneFiles(signal)
  const dir='pocong/', ext=n.ctx.small?'-s.webp':'.webp'
  const [geometry,cloth,surface,rough]=await Promise.all([
    bytes(dir+'figure.bin').then(unpack),
    tex(dir+'shroud'+ext,{aniso:8}),
    tex(dir+'normal'+ext,{aniso:4,data:true}),
    tex(dir+'rough'+ext,{data:true})
  ])
  const root=new Group()
  root.name='Pocong'
  const pivot=new Vector3(-.009,1.419,.001)
  const uniforms={
    cloth:{value:cloth},surface:{value:surface},rough:{value:rough},grain:{value:n.ctx.noise},tube:n.ctx.dim,tunnel:n.ctx.tunnel,
    pivot:{value:pivot},drawIn:{value:0},ember:{value:0},grip:{value:0},speech:{value:0}
  }
  const mesh=new Mesh(geometry,new ShaderMaterial({uniforms,vertexShader,fragmentShader}))
  mesh.name='Mesh1.0'
  const mouth=new Object3D(),lip=new Vector3(-.009,1.509,.127)
  mouth.name='Pocong lips'
  mouth.position.copy(lip)
  root.add(mesh,mouth)

  function update(dt,t,phase){
    uniforms.speech.value=0
    const smoking=phase==='pocong'
    const draw=smoking?MathUtils.smoothstep(t,1.2,2.32)*(1-MathUtils.smoothstep(t,2.5,3.98)):0
    uniforms.grip.value=smoking?1:phase==='give'?MathUtils.smoothstep(t,.92,1.2):0
    const motion=n.calm?0:draw
    uniforms.ember.value=draw
    uniforms.drawIn.value=motion
    // Use the same neck pivot for the vertex transform and cigarette attachment.
    mouth.rotation.x=-.043*motion
    mouth.position.copy(lip).sub(pivot).applyQuaternion(mouth.quaternion).add(pivot)
    root.visible=phase!=='man'
  }
  return {root,mouth,update,talk(level){uniforms.speech.value=level}}
}
