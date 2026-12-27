import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { sceneFiles } from './load.js'
import { BAKE_FRAGMENT, BAKE_VERTEX, PROBE, castLight } from './cast-light.js'
import { smoke as gaussians } from './splats.js'

const vector = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z)
const {smoothstep,clamp,damp} = THREE.MathUtils

// Reuse the photo and physical dimensions from jagaminimarket. The main
// print is slightly skewed in the photograph. Follow all four corners.
async function packet(tex) {
  const photo = await tex('garpit/pack.jpg',{aniso:4})
  const geo = new RoundedBoxGeometry(.054,.087,.019,2,.00115)
  const {uv,position} = geo.attributes
  const count=position.count/6
  for(let i=0;i<uv.count;i++) {
    const side=Math.floor(i/count), u=uv.getX(i), v=uv.getY(i)
    if(side>=4) uv.setXY(i,(248+4*v+299*u)/800,(154+492*v)/800)
    else if(side>=2) uv.setXY(i,v,u)
  }
  // The right and left panels share the gold trim and the folded lid.
  const canvas = document.createElement('canvas')
  canvas.width=152
  canvas.height=696
  const c=canvas.getContext('2d')
  const gold=c.createLinearGradient(0,0,152,0)
  gold.addColorStop(0,'#96642d')
  gold.addColorStop(.44,'#f4daa7')
  gold.addColorStop(1,'#af803f')
  c.fillStyle=gold
  c.fillRect(0,0,152,696)
  c.fillStyle='#77111c'
  c.fillRect(9,10,134,676)
  c.fillStyle='#380b0d'
  c.fillRect(0,166,152,3)
  c.translate(76,376)
  c.rotate(-Math.PI/2)
  c.fillStyle=gold
  c.textAlign='center'
  c.font='bold 43px Georgia,serif'
  c.fillText('GUDANG GARAM',-79,-5,395)
  c.font='bold 18px Georgia,serif'
  c.fillText('I N T E R N A T I O N A L   •   F I L T E R',-79,28,370)
  c.font='bold 65px Georgia,serif'
  c.fillText('12',284,20)
  const side=new THREE.CanvasTexture(canvas)
  side.colorSpace=THREE.SRGBColorSpace
  side.anisotropy=4
  geo.clearGroups()
  geo.addGroup(0,count*2,0)
  geo.addGroup(count*2,count*2,1)
  geo.addGroup(count*4,count*2,2)
  const printed=map=>new THREE.MeshStandardMaterial({
    color:0x302721,map,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.44,
    roughness:.42,metalness:.04
  })
  const pack=new THREE.Mesh(geo,[printed(side),new THREE.MeshStandardMaterial({
    color:0x812021,emissive:0x4e1119,roughness:.42
  }),printed(photo)])
  pack.name='Gudang Garam International Filter'
  return pack
}

const output = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`

// Millimetre profile around +Z, including a chipped, recessed tip.
// One draw for the filter, the paper, the ash and the breathing coal.
function stick(uniforms) {
  const rings=[[0,0],[0,3.85],[.3,4.03],[22,4.03],[22.12,3.97],[67,3.97],
    [71,3.85],[73,3.65],[74,3.73],[76.5,3.46],[78,3.17],[77.45,2.3],[77.2,0]]
  const vertices=[],indices=[],steps=24
  for(let j=0;j<rings.length;j++) {
    const [z,r]=rings[j]
    for(let i=0;i<steps;i++) {
      const a=i*2*Math.PI/steps
      const radius=r*(z>70?1+.07*Math.sin(13.62*i+1.15*j):1)
      const end=z+(z>70 && r ? .56*Math.sin(21.05*i+j*.57):0)
      vertices.push(Math.cos(a)*radius*.001,Math.sin(a)*radius*.001,end*.001)
      if(j===0) continue
      const b=j*steps+i, c=j*steps+(i+1)%steps
      indices.push(b-steps,c-steps,b,b,c-steps,c)
    }
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return new THREE.Mesh(g,new THREE.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec3 mm,norm;
      void main() {
        mm=position*1000.;
        norm=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D grain;
      uniform float burn,light;
      varying vec3 mm,norm;
      void main() {
        float z=mm.z;
        float az=atan(mm.y,mm.x)*.159155;
        vec3 grit=texture2D(grain,vec2(az*.16,z*.007)).rgb;
        vec3 paper=mix(vec3(.263,.225,.17),vec3(.355,.338,.27),grit.g);
        paper*=1.-.08*pow(abs(sin(z*3.7)),10.);
        if(z<22.) {
          paper=mix(vec3(.205,.083,.016),vec3(.54,.32,.130),smoothstep(.47,.95,grit.b));
          if(abs(z-19.6)<.44 || abs(z-18.35)<.18)paper=vec3(.57,.32,.092);
        }
        float charred=z+1.7*(grit.r-.5)+.55*sin(az*31.42);
        paper*=1.-.92*smoothstep(68.,71.,charred);
        if(charred>72.) paper=vec3(.06+.145*grit.b)*(1.-.68*smoothstep(76.,78.,z));
        float edge=1.-smoothstep(.32,2.,abs(charred-72.25));
        float inside=smoothstep(75.5,77.5,z)*(.25+.92*grit.r);
        float coal=(edge+inside)*(.35+grit.g);
        vec3 rgb=paper*(.59+.52*norm.y)*(.37+.63*light);
        rgb+=coal*vec3(1.38,.125+.15*burn,.012)*(.33+burn*2.1);
        gl_FragColor=vec4(rgb,1.);
        ${output}
      }`
  }))
}

// Smoke is a stream of small Gaussians in the carriage itself. It leaves the
// coal as a thread, curls in the still air and thins out below the lamps.
function fume(n,uniforms) {
  const cloud=gaussians(n.ctx?.small?110:300,uniforms.light), {mesh}=cloud
  const at=vector(), past=vector(), v=vector(), dir=vector(), q=new THREE.Quaternion()
  let camera, wait=0, breath=0
  mesh.visible=false
  n.scene?.add(mesh)
  cloud.before()
  const lens=mesh.onBeforeRender
  mesh.onBeforeRender=(R,scene,cam)=>{camera=cam;lens(R)}
  function update(dt,tip,burn,seen,mouth,exhale) {
    if(!seen){if(mesh.visible)cloud.clear();mesh.visible=false;past.set(0,0,0);return}
    mesh.visible=true
    dt=Math.min(dt,.05)
    tip.getWorldPosition(at)
    if(past.lengthSq()===0)past.copy(at)
    const rate=n.calm?9:n.ctx?.small?17:46
    wait+=dt*rate
    const steps=Math.floor(wait);wait-=steps
    for(let i=0;i<steps;i++) {
      // Fill the path of a moving hand, so the thread never turns to beads.
      v.lerpVectors(past,at,(i+1)/steps)
      dir.copy(at).sub(past).multiplyScalar(.10/Math.max(dt,.008)).clampLength(0,.12)
      dir.x+=(Math.random()-.5)*.012;dir.z+=(Math.random()-.5)*.012;dir.y+=.13+.05*Math.random()
      cloud.emit(v,dir,{r:.0012+.0006*Math.random(),alpha:.15*(1-.4*burn),life:3.4+1.8*Math.random(),rise:.25})
    }
    past.copy(at)
    // A breath leaves the lips, slows down and hangs in front of his face.
    if(mouth && exhale>0 && !n.calm) {
      breath+=dt*exhale*(n.ctx?.small?26:80)
      mouth.getWorldPosition(v);mouth.getWorldQuaternion(q)
      for(;breath>1;breath--) {
        dir.set((Math.random()-.5)*.22,-.12+(Math.random()-.5)*.16,.78+.25*Math.random()).applyQuaternion(q)
        cloud.emit(v,dir,{r:.0035+.003*Math.random(),alpha:.10,life:2.1+1.3*Math.random(),rise:.10})
      }
    }
    cloud.uniforms.uEmber.value.copy(at)
    cloud.uniforms.burn.value=burn
    cloud.update(dt)
    if(camera)cloud.sort(camera)
  }
  return {update,cloud}
}

function glow(uniforms) {
  return new THREE.Mesh(new THREE.PlaneGeometry(.051,.051),new THREE.ShaderMaterial({
    uniforms, transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`
      varying vec2 p;
      void main(){
        p=uv-.5;
        vec4 eye=modelViewMatrix*vec4(0.,0.,0.,1.);
        eye.xy+=position.xy;
        eye.z+=.002;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform float burn,ignite;
      varying vec2 p;
      void main(){
        float r=dot(p,p);
        float amount=(.21+.79*burn)*(.33*exp(-r*21.)+1.14*exp(-r*119.));
        vec2 tip=p-vec2(.037*ignite,.13);
        float flame=ignite*exp(-dot(tip*vec2(12.,6.),tip*vec2(12.,6.)));
        gl_FragColor=vec4(vec3(.94,.127,.014)+flame*vec3(1.,.55,.13),amount+flame);
        ${output}
      }`
  }))
}

export function cigarette(n) {
  const root=new THREE.Group()
  root.name='Lit kretek'
  const uniforms={grain:{value:n.ctx?.noise}, clock:{value:0}, burn:{value:0}, ignite:{value:0},
    light:n.ctx?.dim || {value:1}}
  const ember=glow(uniforms), air=fume(n,uniforms), tip=new THREE.Object3D()
  tip.position.z=.078
  ember.position.z=.077
  root.add(stick(uniforms),tip,ember)
  function update(dt,t,atLips,mouth,exhale) {
    uniforms.clock.value=n.calm?t*.42:t
    uniforms.ignite.value=smoothstep(t,1.28,1.41)*(1-smoothstep(t,1.55,1.79))
    const inhale=(t+3.67)%4.87
    const draw=atLips ?? smoothstep(inhale,0,1.12)*(1-smoothstep(inhale,1.3,2.78))
    const flicker=.93+.045*Math.sin(t*17)+.025*Math.sin(t*23)
    const burn=uniforms.burn.value=n.calm ? .38 : .13+draw*.86*flicker
    let seen=true
    for(let o=root;o;o=o.parent) seen&&=o.visible
    air.update(dt,tip,burn,seen&&root.scale.x>.5,mouth,exhale)
    return burn
  }
  return {root,update,hide(){air.update(0,tip,0,false)}}
}

// Full Body Scan - Clean Pose by OverseerThuror (CC BY 4.0).
// The scan is in metres, Y up. The duplicate second copy of every triangle
// has been removed and the glTF texture coordinates remain top-down.
function scanGeometry({buffer},light){
  const [count,indices]=new Uint32Array(buffer,0,2)
  const g=new THREE.BufferGeometry()
  const v=new Int16Array(buffer,8,count*3)
  g.setAttribute('position',new THREE.BufferAttribute(Float32Array.from(v,x=>x/16384),3))
  g.setAttribute('normal',new THREE.BufferAttribute(new Int8Array(buffer,8+6*count,count*3),3,true))
  g.setAttribute('uv',new THREE.BufferAttribute(new Uint16Array(buffer,8+9*count,count*2),2,true))
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buffer,8+13*count,indices),1))
  // Shadows from his own cap, hood and sleeves, traced without the moving hand.
  const l=new Int8Array(light.buffer,light.byteOffset,count*9), a=new Int8Array(count*4), b=new Int8Array(count*4), c=new Int8Array(count)
  for(let i=0;i<count;i++) {
    for(let k=0;k<4;k++){a[i*4+k]=l[i*9+k];b[i*4+k]=l[i*9+4+k]}
    c[i]=l[i*9+8]
  }
  g.setAttribute('bakeA',new THREE.BufferAttribute(a,4,true))
  g.setAttribute('bakeB',new THREE.BufferAttribute(b,4,true))
  g.setAttribute('bakeC',new THREE.BufferAttribute(c,1,true))
  return g
}


// UniRig's 58 joints, in scan space, followed by signed parent indices,
// four joint IDs per vertex and four normalized Blender skin weights.
function bindPassenger(geometry,mat,{buffer}) {
  const count=new Uint32Array(buffer,0,1)[0], size=geometry.attributes.position.count
  const points=new Float32Array(buffer,4,count*3)
  const parent=new Int16Array(buffer,4+count*12,count)
  const offset=4+count*14
  geometry.setAttribute('skinIndex',new THREE.BufferAttribute(new Uint8Array(buffer,offset,size*4),4))
  geometry.setAttribute('skinWeight',new THREE.BufferAttribute(new Uint8Array(buffer,offset+size*4,size*4),4,true))
  const mesh=new THREE.SkinnedMesh(geometry,mat)
  mesh.name='Passenger'
  const rest=[], bones=[]
  for(let i=0;i<count;i++){
    const bone=new THREE.Bone()
    bone.name='joint_'+String(i).padStart(3,'0')
    rest.push(vector().fromArray(points,3*i))
    bone.position.copy(rest[i])
    if(parent[i]>=0) {
      bone.position.sub(rest[parent[i]])
      bones[parent[i]].add(bone)
    } else mesh.add(bone)
    bones.push(bone)
  }
  mesh.bind(new THREE.Skeleton(bones))
  // Give the sleeve room in the bounding sphere before the first draw.
  mesh.boundingSphere=new THREE.Sphere(vector(0,.93,0),1.18)
  const world=bones.map(()=>new THREE.Matrix4()), inverse=new THREE.Matrix4(), p=vector()
  // The IK solver supplies scan-space deltas. Convert them back to local
  // transforms. Fingers and other undriven bones inherit their parent pose.
  function apply(targets){
    for(let i=0;i<count;i++){
      const bone=bones[i], target=targets[i], m=world[i], prev=world[parent[i]]
      if(target) {
        m.copy(target).setPosition(p.copy(rest[i]).applyMatrix4(target))
        if(prev) inverse.copy(prev).invert().multiply(m)
        else inverse.copy(m)
        inverse.decompose(bone.position,bone.quaternion,bone.scale)
      } else {
        bone.updateMatrix()
        if(prev) m.multiplyMatrices(prev,bone.matrix)
        else m.copy(bone.matrix)
      }
    }
  }
  return {mesh,rest,bones,apply}
}

// In the scan's rest pose, the two eye shells are separate UV islands.
// Measure in millimetres about the opening of each lid, +x at the temple.
// Both the blink and the optical surface use the same asymmetric apertures.
const sockets = `
  uniform vec4 expression;
  varying float globe;
  vec2 socket(vec3 p) {
    float side=step(.017,p.x);
    float x=(p.x*1000.-mix(-19.9,54.5,side))*(side*2.-1.);
    return vec2(x,p.y*1000.-1690.25-.087*x);
  }
  float lidSpan(float x){
    return sqrt(max(0.,1.-x*x*.00417));
  }
`

// A corneal surface over an iris plane. The clear part refracts the
// view, while its outer reflection sees the fluorescent strips directly.
// The existing eyeball mesh clips against the eyelid in the depth buffer.
const cornea = `
  uniform mat4 headPose;
  vec3 eyeLight(vec2 p,vec3 view,vec3 pos,vec3 lighting,float heat) {
    float side=sign(pos.x-.017);
    vec3 ray=transpose(mat3(headPose))*view;
    vec2 gaze=expression.xy;
    vec2 d=vec2(p.x*side,p.y+.087*p.x)-gaze+vec2(.40*side,0.);
    vec3 pole=normalize(vec3(gaze*.082,1.));
    vec2 span=d*.115;
    vec3 dome=normalize(vec3(span,sqrt(max(.12,1.-dot(span,span))))+vec3(pole.xy,0.));
    vec3 path=refract(-ray,dome,1./1.376);
    vec2 iris=d+(path.xy-pole.xy*path.z)*1.95;
    float radius=length(iris),width=clamp(fwidth(radius),.12,1.6);
    float angle=atan(iris.y,iris.x+.0001);
    float stria=texture2D(pores,vec2(angle*.477465,radius*.025)).r;
    float pup=2.65-.38*heat;
    float halo=smoothstep(pup-.06,pup+.55,radius)*(1.-smoothstep(4.,5.55,radius));
    vec3 irisRGB=vec3(.012,.008,.007)+vec3(.105,.046,.018)*halo*
                  (.72+1.05*stria)*(.92-.095*iris.y);
    irisRGB*=.29+.71*smoothstep(pup-width,pup+width,radius);
    float corner=smoothstep(6.,15.,abs(p.x));
    float vein=smoothstep(.63,.84,texture2D(pores,p*vec2(.021,.068)).g);
    vec3 white=mix(vec3(.61,.57,.51),vec3(.49,.25,.20),corner*(.77+.23*vein));
    vec3 base=mix(irisRGB,white,smoothstep(5.5-width,5.8+width,radius));
    float top=5.3*lidSpan(p.x)-p.y;
    float bottom=5.1*lidSpan(p.x)+p.y;
    float ambient=(.30+.70*smoothstep(.1,5.4,top))*(1.-.45*corner);
    vec3 lit=base*lighting*ambient;
    // Wet lower rim, a soft reflected window and the two sharp tubes.
    vec2 highlight=d-(ray.xy-pole.xy)*3.6;
    vec2 line=(highlight-vec2(-1.62,1.84))*vec2(1.14,2.64);
    vec2 glint=(highlight-vec2(1.54,2.23))*vec2(1.57,2.95);
    float wet=.75*exp(-dot(line,line))+.31*exp(-dot(glint,glint));
    wet+=.045*exp(-.29*dot(highlight-vec2(-2.,2.),highlight-vec2(-2.,2.)));
    wet+=.086*exp(-5.*pow(abs(bottom-.47),2.))*(1.-corner);
    lit+=vec3(.88,.95,1.)*wet*smoothstep(0.,.95,top)*(.55+lighting.g);
    vec2 ember=highlight-vec2(-1.4,-1.9);
    lit+=vec3(.65,.14,.022)*heat*exp(-dot(ember,ember)*4.);
    return lit;
  }
`

// The brim hides most of his hair. Keep just the short hairs that break
// the eyebrow and lash silhouettes in the close-up. One tapered strip per
// hair, anchored to the head bone and following the same lid displacement.
function browAndLashes(rig,expression,dim) {
  let seed=1397
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296
  const vertices=[],tips=[],indices=[]
  for(const side of [-1,1]) {
    for(let j=0;j<294;j++) {
      const brow=j>=112,lower=j>=74 && !brow
      const a=random(),dx=brow ? -17+39*a : -12+25*a
      const x=(side<0?-19.9:54.5)+dx*side
      const span=Math.sqrt(Math.max(0,1-dx*dx*.00417))
      const y=brow?1715-.017*(dx-5)**2+(random()+random()-1)*6:
        1690.25+.087*dx+(lower?-5.6:5.7)*span+.34*random()
      const z=(side<0?0:-7)+(brow?124-.226*dx-.011*dx*dx:
        (lower?117.9:120.9)-.10*dx-.021*dx*dx)
      const length=(brow?4.7:lower?2.9:5.7)*(.54+.46*random())
      const width=(brow?.121:.109)*(.66+.45*random())
      const across=side*(brow?.74:.14+.022*dx+.16*random())
      const up=brow?.42-.030*dx+.32*random():lower?-.58:.38
      const start=vertices.length/3
      for(let k=0;k<3;k++)for(const sign of [-1,1]){
        const u=k*.5, edge=width*sign*(1.-.95*u)
        vertices.push(x*.001,y*.001,z*.001)
        tips.push(across*u*length+(brow?-.17:1)*edge,
          up*u*u*length+(brow?edge:0),u*length*(brow?.085:.93),brow?.39:.53)
      }
      for(let i=start;i<start+4;i+=2)indices.push(i,i+1,i+3,i,i+3,i+2)
    }
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('tip',new THREE.Float32BufferAttribute(tips,4))
  geometry.setIndex(indices)
  const mesh=new THREE.Mesh(geometry,new THREE.ShaderMaterial({
    side:THREE.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    uniforms:{expression,dim},
    vertexShader:sockets+`
      attribute vec4 tip;
      varying float density;
      void main(){
        vec3 p=position;
        vec2 d=socket(p);
        if(tip.w<.5) {
          float brow=smoothstep(7.,21.,d.y)*(1.-smoothstep(21.,38.,d.y));
          p.y+=expression.w*brow*(1.-smoothstep(7.,29.,abs(d.x)))*
               (p.x<.017?.0037:.0022);
        } else {
          float squeeze=expression.z*lidSpan(d.x);
          p.y+=squeeze*(d.y>0.?-.0095:.0021);
          p.z+=squeeze*.0018;
          if(d.y>0.)p.y-=tip.z*.00095*expression.z;
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+tip.xyz*.001,1.);
        density=tip.w*(1.-smoothstep(1.3,2.1,gl_Position.w));
      }`,
    fragmentShader:`
      uniform float dim;
      varying float density;
      void main(){
        gl_FragColor=vec4(vec3(.009,.006,.003)*dim,density);
        ${output}
      }`
  }))
  mesh.name='Lashes and eyebrows'
  mesh.position.copy(rig.rest[5]).negate()
  rig.bones[5].add(mesh)
  return mesh
}

export async function createSmoker(n,signal) {
  const root=new THREE.Group()
  root.name='Passenger at the side doors'
  if(!globalThis.window)return {root,pack:new THREE.Group(),update(){}}
  const {bytes,tex}=sceneFiles(signal)
  const tile=t=>{t.wrapS=t.wrapT=THREE.RepeatWrapping;t.needsUpdate=true;return t}
  const [geometry,map,pack,skin,linen,pores]=await Promise.all([
    Promise.all([bytes('garpit/scan.bin'),bytes('garpit/scan-light.bin')]).then(([a,b])=>scanGeometry(a,b)),
    tex(n.ctx.small || n.ctx.quality?.tablet?'garpit/scan-small.webp':'garpit/scan.webp',{aniso:4}),packet(tex),bytes('garpit/scan-skin.bin'),
    tex('hooded/linen.webp',{data:true,aniso:4}).then(tile),tex('hooded/pores.webp',{data:true,aniso:4}).then(tile)
  ])
  map.flipY=false
  const upper=new THREE.Matrix4(), lower=new THREE.Matrix4(), wrist=new THREE.Matrix4()
  const head=new THREE.Matrix4(), chest=new THREE.Matrix4(), idle=new THREE.Matrix4()
  const prop=cigarette(n)
  const burn={value:.24}, smile={value:0}, jaw={value:0}
  const expression={value:new THREE.Vector4()}
  const lamps=castLight()
  const mat=new THREE.ShaderMaterial({
    uniforms:{...lamps.uniforms,portrait:{value:map},linen:{value:linen},pores:{value:pores},light:n.ctx.dim,coal:{value:vector()},burn,smile,jaw,expression,headPose:{value:head}},
    vertexShader:BAKE_VERTEX+sockets+`
      #include <skinning_pars_vertex>
      uniform float smile,jaw;
      varying vec2 st;
      varying vec3 at,N,rest,V;
      void main(){
        st=uv;
        rest=position;
        vec3 p=position;
        globe=0.;
        if(p.y>1.66 && p.y<1.74 && p.z>.085 && p.z<.139){
          // Both corneal islands occupy their own region of the atlas.
          globe=step(.566,uv.x)*step(uv.x,.656)*step(.685,uv.y)*step(uv.y,.728);
          vec2 d=socket(p);
          float blink=expression.z;
          if(globe>.5){
            p.z-=blink*.0021;
          }else{
            float spread=lidSpan(d.x);
            float upper=smoothstep(-1.7,2.3,d.y);
            float squeeze=blink*spread*(1.-smoothstep(5.,17.,abs(d.y)));
            p.y+=squeeze*mix(.0021,-.0095,upper);
            p.z+=squeeze*.0018;
            // The brow arches first on his right, then relaxes with the laugh.
            float brow=smoothstep(7.,21.,d.y)*(1.-smoothstep(21.,38.,d.y));
            p.y+=expression.w*brow*(1.-smoothstep(7.,29.,abs(d.x)))*
                 (p.x<.017?.0037:.0022);
          }
        }
        // The scan has a closed mouth. Separate the lips in bind space
        // before posing the neck, letting the chin follow the lower lip.
        if(p.y>1.551 && p.y<1.702 && p.z>.064){
          float x=abs(p.x-.018), front=smoothstep(.064,.106,p.z);
          float chin=jaw*front*(1.-smoothstep(.012,.053,x))*
            smoothstep(1.551,1.584,p.y)*(1.-smoothstep(1.611,1.615,p.y));
          vec2 d=vec2(x-.023,p.y-1.613);
          float pull=smile*front*exp(-dot(d,d)*3900.);
          vec2 cheek=vec2(x-.036,p.y-1.663);
          float lift=smile*front*exp(-dot(cheek,cheek)*1500.);
          p.y+=(p.x<.018?.0030:.0039)*pull+.0027*lift-.005*chin;
          p.z+=.0016*lift-.0018*chin-.0013*pull;
          p.x+=.0023*pull*sign(p.x-.018);
        }
        vec3 transformed=p, objectNormal=normal;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        at=transformed;
        N=normalize(objectNormal);
        V=transpose(mat3(modelMatrix))*(cameraPosition-(modelMatrix*vec4(at,1.)).xyz);
        receive(N);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
      }`,
    fragmentShader:BAKE_FRAGMENT+sockets+`
      uniform sampler2D portrait,linen,pores;
      uniform vec3 coal;
      uniform float light,burn,jaw;
      varying vec2 st;
      varying vec3 at,N,rest,V;
      vec3 sides;
      ${cornea}
      float wrap(sampler2D t,float k){return dot(sides,vec3(texture2D(t,rest.zy*k).r,texture2D(t,rest.xz*k).r,texture2D(t,rest.xy*k).r));}
      void main(){
        vec3 g=normalize(N),n=g,eye=normalize(V);
        sides=abs(normalize(cross(dFdx(rest),dFdy(rest))+1e-12));sides*=sides;sides/=sides.x+sides.y+sides.z;
        vec3 c=texture2D(portrait,st).rgb;
        float near=1.-smoothstep(.0004,.0018,length(fwidth(at)));
        // The scan is one photograph. Tell its materials apart by place and hue.
        float warm=smoothstep(.012,.05,c.r-c.b)*(1.-smoothstep(.34,.52,(c.g-c.b)/max(.05,c.r)));
        float head=smoothstep(1.505,1.535,rest.y),hand=smoothstep(.245,.275,abs(rest.x-.018))*(1.-smoothstep(.93,.97,rest.y));
        float skin=warm*max(head,hand)*(1.-smoothstep(1.735,1.755,rest.y));
        float shoe=1.-smoothstep(.085,.105,rest.y),denim=(1.-smoothstep(.90,.935,rest.y))*(1.-hand)*(1.-shoe);
        float fleece=(1.-skin)*(1.-denim)*(1.-shoe)*(1.-head);
        float tone=dot(c,vec3(.25,.62,.13));
        // Print, stitches and creases from the photograph become relief.
        float h=tone*(.0011*fleece+.0008*denim+.0006*shoe+.00035*skin);
        float cloth=near*(1.-skin)>.01?wrap(linen,denim>.5?17.:9.5):.5,pore=near*skin>.01?wrap(pores,33.):.5;
        h+=near*((cloth-.5)*(.00034*fleece+.00030*denim+.00022*head*(1.-skin))+(pore-.5)*.00021*skin);
        n=relief(g,at,h,1.);
        c*=mix(1.,.80+.40*cloth,near*(fleece+denim*.8));
        c=mix(c,pow(c,vec3(1.05))*vec3(1.02,.95,.90),skin);
        c*=1.-.06*(1.-pore)*skin*near;
        float gap=0.,mouth=0.;
        // Shade the inside of the stretched lip seam only during speech.
        if(jaw>.02 && rest.z>.103 && abs(rest.y-1.613)<.003){
          float x=abs(rest.x-.01775);
          float y=rest.y-1.6129-.0002*cos(x*535.);
          gap=jaw*(1.-smoothstep(.008,.024,x));
          float inside=1.-smoothstep(.0011*gap,.0015*gap+.00025,abs(y));
          float gapAt=abs(fract(x*(112.+730.*x)+.5)-.5);
          float seam=(1.-smoothstep(.004,.069,gapAt))*(1.-smoothstep(.0003,.002,fwidth(x)));
          float gum=y+.00028*(1.-.54*seam)+.00011*cos(x*750.);
          float teeth=smoothstep(-.0002,.0002,gum)*(1.-smoothstep(.012,.021,x));
          mouth=inside*smoothstep(.02,.4,gap);
          vec3 enamel=vec3(.60,.55,.46)*(1.-.32*seam)*(1.-.42*smoothstep(.0001,.0015,y));
          c=mix(c,mix(vec3(.030,.007,.006),enamel,teeth),mouth);
        }
        vec3 e=mix(lightAt(g,n),lightInSkin(g,n),skin);
        // The coal lights his fingers and, on each drag, the face above it.
        vec3 toTip=coal-at;
        float dd=dot(toTip,toTip);
        e+=vec3(1.,.27,.05)*max(.06*skin,dot(n,normalize(toTip)))*.0023/(.0012+dd)*(.23+burn*1.35);
        float x=abs(rest.x-.018);
        float oil=skin*head*((1.-smoothstep(.010,.030,x))+(1.-smoothstep(.012,.034,abs(x-.047)))*.5);
        float rough=mix(mix(.88,.76,denim),.53-.085*oil+.045*near*(pore-.5),skin);
        rough=mix(rough,.69,shoe);
        vec3 lit=c*e+gloss(n,eye,rough,.028+.012*shoe,mix(.45,.95+.7*oil,skin))*(1.-.8*mouth);
        lit+=gloss(n,eye,.31,.028,.16+.42*oil)*skin*(.23+.77*oil)*(1.-mouth);
        // Brushed cotton glows a little where the surface turns away.
        float fuzz=(.62*fleece+.29*denim)*(.8+.4*cloth);
        lit+=(c*.5+.018)*e*pow(clamp(1.-dot(g,eye),0.,1.),3.)*(fuzz+.10*skin);
        if(globe>.5) {
          vec3 eyeFill=max(e,openSky(g)*.46);
          lit=eyeLight(socket(rest),eye,rest,eyeFill,burn);
        }else if(rest.y>1.55 && rest.y<1.75 && rest.z>.04 && skin>.001){
          vec2 d=socket(rest);
          float face=smoothstep(1.55,1.58,rest.y)*(1.-smoothstep(1.725,1.75,rest.y))*
                     smoothstep(.04,.079,rest.z)*skin;
          float fold=d.y-5.8*lidSpan(d.x);
          float under=d.y+7.9*lidSpan(d.x);
          float lids=1.-smoothstep(12.,18.,abs(d.x));
          float lines=(.55*exp(-.46*fold*fold)+.15*exp(-.31*under*under))*lids;
          float flush=exp(-.00087*dot(d-vec2(8.,-28.),d-vec2(8.,-28.)));
          vec2 lip=vec2(x,(rest.y-1.613)*2.35);
          float moisture=exp(-dot(lip,lip)*2800.);
          lit*=1.-vec3(.85,1.,1.)*lines;
          lit*=1.+skin*(vec3(.08,-.04,-.02)*flush+vec3(.09,-.07,-.02)*moisture);
          // A broad cool bounce from the door glass beyond the brim.
          float door=max(0.,dot(g,normalize(vec3(-.86,.05,.54))));
          vec3 bounce=openSky(g);
          lit+=c*bounce*vec3(.09,.177,.24)*door*face*(1.-mouth);
          // A softer highlight around nose, cheek and philtrum in the brim's shadow.
          vec3 halfDir=normalize(eye+normalize(vec3(-.67,.33,.8)));
          float spec=pow(clamp(dot(n,halfDir),0.,1.),24.);
          lit+=bounce*spec*face*(.027+.051*oil)*(1.-mouth);
          lit+=gloss(n,eye,.27,.03,.65)*moisture*(1.-mouth);
        }
        gl_FragColor=vec4(lit*mix(.40,1.,smoothstep(0.,.095,at.y)),1.);
        ${output}
      }`
  })
  const rig=bindPassenger(geometry,mat,skin)
  const lashes=!n.ctx.small&&!n.ctx.quality?.tablet&&browAndLashes(rig,expression,n.ctx.dim)
  const mouth=new THREE.Object3D()
  root.add(rig.mesh,prop.root,mouth)
  // Palm stays relaxed, with the index and middle fingers pinching the paper.
  for(const [joint,angle,fold] of [
    [33,.23,.16],[34,.08,.21],
    [37,.24,.01],[38,.18,.3],[39,0,.24],
    [41,-.22,.03],[42,-.05,.36],[43,0,.23],
    [44,-.13,.51],[45,0,.76],[46,0,.36],
    [47,-.21,.53],[48,0,.88],[49,0,.47]
  ]) rig.bones[joint].rotation.set(angle,0,fold)
  const targets={1:chest,5:head,8:idle,30:upper,31:lower,32:wrist}
  const {rest}=rig
  const neck=rest[5], waist=rest[0]
  const shoulder=rest[30], elbow=rest[31], hand=rest[32]
  const grip=vector(-.387,.822,.02)
  const lips=vector(.007,1.613,.119)
  const a=shoulder.distanceTo(elbow), b=elbow.distanceTo(hand)
  const v=vector(),w=vector(),e=vector(),h=vector(),s=vector(),g=vector()
  const x=vector(),y=vector(),z=vector(),axis=vector(),q=new THREE.Quaternion()
  const angles=new THREE.Euler(0,0,0,'YXZ')
  function rotate(matrix,from,to) {
    matrix.setPosition(0,0,0)
    v.copy(from).applyMatrix4(matrix)
    matrix.setPosition(v.negate().add(to))
  }
  const base=new THREE.Quaternion()
  function segment(matrix,start,end,origin,target,reference) {
    base.setFromRotationMatrix(reference)
    x.subVectors(end,start).normalize().applyQuaternion(base)
    q.setFromUnitVectors(x,y.subVectors(target,origin).normalize()).multiply(base)
    matrix.makeRotationFromQuaternion(q)
    rotate(matrix,start,origin)
  }
  const viewer=vector(),focus=vector(),headInverse=new THREE.Matrix4()
  let held=0, yaw=0, speaking=0, laugh=0, laughTime=0, idleTime=0
  function update(dt,elapsed,phase,reveal=4.2){
    root.visible=phase==='man'
    if(!root.visible){prop.hide();return}
    // Tubes and blood tint him from the side he really stands on.
    let turn=root.rotation.y
    for(let o=root.parent;o;o=o.parent)turn+=o.rotation.y
    lamps.update(PROBE.blood,turn+(n.entry<0?Math.PI:0),3.1*(.34+.66*(n.ctx.dim?.value??1)))
    const time=Math.max(0,elapsed-reveal)
    const t=n.calm?3.08:time
    // Keep the body facing Kai while his cheeks, chin and shoulders react.
    // The fallback gives the subtitles a performance before audio is ready.
    const line=n.garpit
    const talking=line?.active && line.speaking
    const laughing=line?.active && line.laughing
    speaking=damp(speaking,talking?1:0,21,dt)
    laugh=damp(laugh,laughing?1:0,laughing?16:6,dt)
    laughTime=laughing||laugh>.02 ? laughTime+dt : 0
    const chuckle=n.calm?0:Math.sin(17*laughTime)*laugh*Math.exp(-laughTime*.85)
    const syllable=line?.jaw ?? (.43+.32*Math.sin(time*26)+.19*Math.sin(time*14.4))
    jaw.value=n.calm?0:clamp(Math.max(speaking,laugh)*syllable+.26*laugh+.19*chuckle,0,1)
    const nod=smoothstep(t,.78,1.17)*(1-smoothstep(t,1.22,1.86))
    const breath=Math.sin(t*1.57)
    const weight=smoothstep(t,1.81,3.77)
    // Finish the first drag before thanking Kai. Keep the hand down
    // through the exchange and resume the idle cycle from a resting pose.
    idleTime=line?.active?0:idleTime+dt
    const cycle=idleTime%4.87
    const raise=n.calm?0:Math.max(1-smoothstep(t,.22,.81),
      smoothstep(cycle,.58,1.42)*(1-smoothstep(cycle,2.75,3.59)))
    const drawing=smoothstep(raise,.73,1)
    held=Math.max(drawing,held-dt*.42)
    const draw=burn.value=prop.update(dt,elapsed,drawing,mouth,line?.active&&talking?0:smoothstep(held,.12,.42)*(1-smoothstep(raise,.18,.52)))
    const greeting=smoothstep(time,.54,1.42)*(1-.63*smoothstep(time,3.26,5.61))
    smile.value=n.calm ? .48 : Math.min(1.32,greeting+.29*speaking+.94*laugh)
    viewer.set(n.me.x,n.me.eye||1.52,n.me.z)
    root.worldToLocal(viewer)
    if(lashes)lashes.visible=n.ctx.quality?.level!=='low'&&Math.hypot(viewer.x,viewer.z)<2.4
    const aim=n.calm?0:clamp(Math.atan2(viewer.x,viewer.z),-.66,.66)
    yaw+=(aim-yaw)*(time<.08?1:1-Math.exp(-dt*4.3))
    chest.makeRotationFromEuler(angles.set(.012*breath-.019*draw,.108-.061*weight+.17*yaw,.036-.051*weight))
    rotate(chest,waist,waist)
    chest.elements[13]+=.003*breath+.0065*chuckle
    const tilt=n.calm?0:.043*laugh-.034*chuckle+.012*speaking*Math.sin(time*4.6)
    head.makeRotationFromEuler(angles.set(.138+.105*nod+.01*breath-tilt,.124+yaw*.82,-.047+.042*weight+.029*chuckle))
    rotate(head,neck,w.copy(neck).applyMatrix4(chest))
    // Catch Kai's eye as the hand drops. Looking down at the ember and
    // blinking at the start of a chuckle both precede the head motion.
    focus.copy(viewer).applyMatrix4(headInverse.copy(head).invert())
    focus.sub(w.set(.017,1.69,.114)).normalize()
    const gaze=expression.value
    const flick=n.calm?0:smoothstep(t,2.74,2.78)*(1-smoothstep(t,3.19,3.24))
    const dip=draw*.57+flick*.20
    const blinkAt=x=>smoothstep(x,0,.065)*(1-smoothstep(x,.082,.221))
    const blink=n.calm?0:Math.max(blinkAt(t-.47),blinkAt(t-2.39),blinkAt((t-6.21)%4.73),
      blinkAt(laughTime-.08)*laugh)
    const squint=.12*smile.value+.15*draw+.20*laugh
    gaze.x=damp(gaze.x,clamp(focus.x*9.5-flick*.7-dip*1.38,-3.8,3.8),36,dt)
    gaze.y=damp(gaze.y,clamp(focus.y*9.5-dip*3.9,-3.7,2.7),36,dt)
    gaze.z=Math.min(1,Math.max(blink,squint))
    gaze.w=n.calm?0:.69*nod+.22*speaking+.67*flick-.16*laugh
    idle.makeRotationFromEuler(angles.set(-.056,-.19,-.103+.018*breath))
    rotate(idle,rest[8],w.copy(rest[8]).applyMatrix4(chest))
    // Take a drag and lower his hand to speak. Keep the limit at the
    // mouth so the filter never passes through his cheek.
    z.set(-.71,-.205,.78).transformDirection(head).lerp(w.set(-.62,.23,.82),1-raise).normalize()
    g.copy(lips).applyMatrix4(head).addScaledVector(z,.039).lerp(w.set(-.195,1.238+.011*breath,.306).applyMatrix4(chest),1-raise)
    x.copy(z).negate()
    y.set(-.84,-.54,-.51).lerp(w.set(-.88,-.49,.19),1-raise)
    axis.crossVectors(x,y).normalize()
    y.crossVectors(axis,x)
    wrist.makeBasis(x,y,axis)
    rotate(wrist,grip,g)
    h.copy(hand).applyMatrix4(wrist)
    s.copy(shoulder).applyMatrix4(chest)
    const d=axis.subVectors(h,s).length()
    axis.normalize()
    const reach=clamp((a*a-b*b+d*d)/(2*d),0,a)
    e.set(-.45,-1,.33)
    e.addScaledVector(axis,-axis.dot(e)).setLength(Math.sqrt(Math.max(.0001,a*a-reach*reach)))
    e.add(s).addScaledVector(axis,reach)
    segment(upper,shoulder,elbow,s,e,chest)
    segment(lower,elbow,hand,e,h,wrist)
    rig.apply(targets)
    mouth.position.set(.018,1.613,.128).applyMatrix4(head)
    mouth.quaternion.setFromRotationMatrix(head)
    prop.root.position.copy(g).addScaledVector(z,-.039)
    prop.root.quaternion.setFromUnitVectors(axis.set(0,0,1),z)
    mat.uniforms.coal.value.copy(g).addScaledVector(z,.038)
  }
  update(0,0,'wait')
  return {root,pack,update}
}

