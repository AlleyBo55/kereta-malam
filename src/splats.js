// Anisotropic 3D Gaussians, projected to the screen as ellipses. Strands are
// skinned with the figure they grow on; smoke moves its own.
import {BufferAttribute,DataTexture,DynamicDrawUsage,InstancedBufferAttribute,InstancedBufferGeometry,Matrix4,Mesh,NearestFilter,RedIntegerFormat,RGBAIntegerFormat,ShaderMaterial,Sphere,UnsignedIntType,Vector2,Vector3} from 'three'
import {SH_GLSL} from './cast-light.js'

// The footprint of a Gaussian under this lens, never thinner than a pixel.
const PROJECT=`
  uniform vec2 uPixels;
  float splat(vec3 c,vec3 axis,float r,vec2 corner,float reach){
    float w=-c.z;
    if(w<.06){gl_Position=vec4(2.,2.,2.,1.);return 0.;}
    vec2 f=vec2(projectionMatrix[0][0],projectionMatrix[1][1])*uPixels*.5;
    vec2 a=f*(axis.xy/w+c.xy*axis.z/(w*w));
    float l=length(a),s=r*f.y/w,thin=max(s,.52);
    vec2 u=l>1e-4?a/l:vec2(1.,0.);
    float major=max(length(vec2(l,s)),thin);
    vec4 p=projectionMatrix*vec4(c,1.);
    p.xy+=(u*corner.x*major+vec2(-u.y,u.x)*corner.y*thin)*reach*2./uPixels*p.w;
    gl_Position=p;
    return s/thin;
  }`
const corners=()=>{
  const g=new InstancedBufferGeometry()
  g.setAttribute('position',new BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3))
  g.setIndex([0,1,2,0,2,3])
  return g
}
const size=new Vector2()
function lens(R,uniforms) {
  const t=R.getRenderTarget()
  if(t) uniforms.uPixels.value.set(t.width,t.height)
  else uniforms.uPixels.value.copy(R.getDrawingBufferSize(size))
}

// Records of 32 bytes: place, radius, tint, axis, length, normal, light, bones.
export function strandAsset(bytes,count,clip) {
  const width=1024, height=Math.ceil(count*2/width), data=new Uint32Array(width*height*4)
  new Uint8Array(data.buffer).set(bytes)
  const map=new DataTexture(data,width,height,RGBAIntegerFormat,UnsignedIntType)
  map.internalFormat='RGBA32UI';map.minFilter=map.magFilter=NearestFilter;map.unpackAlignment=4;map.needsUpdate=true
  // Paint far to near. Hair hardly moves on the head, so eight orders do.
  const s=new Int16Array(bytes.buffer,bytes.byteOffset,count*16), at=new Float32Array(count*3)
  for(let i=0;i<count;i++) {
    const x=s[i*16]/30000,y=s[i*16+1]/30000,z=s[i*16+2]/30000
    for(let j=0;j<4;j++) {
      const w=bytes[i*32+20+j]/255, b=bytes[i*32+16+j]*12
      if(w) for(let l=0;l<3;l++) at[i*3+l]+=w*(clip[b+l*4]*x+clip[b+l*4+1]*y+clip[b+l*4+2]*z+clip[b+l*4+3])
    }
  }
  const rows=Math.ceil(count/width), order=new Uint32Array(width*rows*8), BINS=4096
  for(let k=0;k<8;k++) {
    const c=Math.cos(k*Math.PI/4), q=Math.sin(k*Math.PI/4), bin=new Uint16Array(count), sum=new Uint32Array(BINS+1), o=order.subarray(k*width*rows)
    for(let i=0;i<count;i++) sum[(bin[i]=Math.max(0,Math.min(BINS-1,((at[i*3]*q+at[i*3+2]*c+.5)*BINS)|0)))+1]++
    for(let i=0;i<BINS;i++) sum[i+1]+=sum[i]
    for(let i=0;i<count;i++) o[sum[bin[i]]++]=i
  }
  const sorted=new DataTexture(order,width,rows*8,RedIntegerFormat,UnsignedIntType)
  sorted.internalFormat='R32UI';sorted.minFilter=sorted.magFilter=NearestFilter;sorted.needsUpdate=true
  return {map,sorted,rows,count}
}

export function strands(asset,uniforms,{ghost}) {
  const g=corners()
  g.instanceCount=asset.count
  g.boundingSphere=new Sphere(new Vector3(0,1.2,0),.9)
  const u={...uniforms,uStrands:{value:asset.map},uOrder:{value:asset.sorted},uFrom:{value:0},uPixels:{value:new Vector2(1,1)}}
  const mesh=new Mesh(g,new ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,
    vertexShader:SH_GLSL+PROJECT+`
      uniform highp usampler2D uStrands,uOrder;
      uniform int uFrom;
      uniform mat4 bones[52];
      varying vec2 q;
      varying vec4 tone;
      vec3 small(uint v){return vec3(ivec3(int(v<<24)>>24,int(v<<16)>>24,int(v<<8)>>24))/127.;}
      vec4 four(uint v){return vec4(float(v&255u),float((v>>8)&255u),float((v>>16)&255u),float(v>>24));}
      void main(){
        int k=int(texelFetch(uOrder,ivec2(gl_InstanceID%1024,uFrom+gl_InstanceID/1024),0).r);
        ivec2 at=ivec2((k%512)*2,k/512);
        uvec4 a=texelFetch(uStrands,at,0),b=texelFetch(uStrands,at+ivec2(1,0),0);
        vec3 c=vec3(ivec3(int(a.x<<16)>>16,int(a.x)>>16,int(a.y<<16)>>16))/30000.;
        float radius=float((a.y>>16)&255u)/200000.,tint=float(a.y>>24)/255.;
        float light=float(a.w>>24)/255.,along=float(b.z&255u)/255.;
        vec4 j=four(b.x),w=four(b.y)/255.;
        mat4 skin=bones[int(j.x)]*w.x+bones[int(j.y)]*w.y+bones[int(j.z)]*w.z+bones[int(j.w)]*w.w;
        vec3 T=normalize(mat3(skin)*small(a.z)),n=normalize(mat3(skin)*small(a.w));
        vec4 world=modelMatrix*skin*vec4(c,1.);
        vec3 V=normalize(transpose(mat3(modelMatrix))*(cameraPosition-world.xyz));
        q=position.xy;
        float seen=splat((viewMatrix*world).xyz,mat3(viewMatrix)*mat3(modelMatrix)*T*(float(a.z>>24)/20000.)*1.02,radius,q,2.1);
        // Two highlights: off the cuticle, and tinted back out of the fibre.
        vec3 H=normalize(V+uKey);
        float t1=dot(normalize(T+n*(.10+.10*tint)),H),t2=dot(normalize(T-n*(.16+.14*tint)),H);
        float s1=pow(sqrt(max(0.,1.-t1*t1)),${ghost?'130.':'190.'}),s2=pow(sqrt(max(0.,1.-t2*t2)),32.);
        vec3 root=${ghost?'mix(vec3(.0050,.0055,.0065),vec3(.017,.017,.018),tint*tint)':'mix(vec3(.019,.0092,.0060),vec3(.047,.024,.0145),tint*tint+.25*along)'};
        float side=sqrt(max(0.,1.-dot(T,uKey)*dot(T,uKey)));
        vec3 e=openSky(normalize(n+T*-.15))*light;
        vec3 col=root*(e*1.25+uKeyColor*light*side*.55);
        col+=uKeyColor*light*light*(s1*${ghost?'.085':'.042'}+s2*root*${ghost?'3.4':'5.2'})*(.35+.65*fract(tint*7.3));
        tone=vec4(col,seen*(.86-.45*smoothstep(.72,1.,along)));
      }`,
    fragmentShader:`
      varying vec2 q;
      varying vec4 tone;
      void main(){
        vec2 d=q*2.1;
        float a=exp(-.5*dot(d,d))*tone.a;
        if(a<.012)discard;
        gl_FragColor=vec4(tone.rgb,a);
      }`
  }))
  mesh.name='Hair strands'
  const eye=new Vector3(), back=new Matrix4()
  mesh.onBeforeRender=(R,_,camera)=>{
    lens(R,u)
    back.copy(mesh.matrixWorld).invert()
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(back)
    const k=(Math.round(Math.atan2(eye.x,eye.z)/(Math.PI/4))+8)%8
    u.uFrom.value=k*asset.rows
    mesh.material.uniformsNeedUpdate=true
  }
  return mesh
}

// Smoke as a few hundred Gaussians that stretch along the air they ride on.
// emit() feeds one puff; update() moves, spreads and depth-sorts them.
export function smoke(count,light) {
  const g=corners(), P=new Float32Array(count*3), A=new Float32Array(count*4), C=new Float32Array(count*2)
  const p=new InstancedBufferAttribute(P,3), a=new InstancedBufferAttribute(A,4), c=new InstancedBufferAttribute(C,2)
  for(const [k,v] of Object.entries({place:p,axis:a,puff:c})) g.setAttribute(k,v.setUsage(DynamicDrawUsage))
  g.instanceCount=0
  const u={uPixels:{value:new Vector2(1,1)},light,uEmber:{value:new Vector3()},burn:{value:0},uAir:{value:new Vector3(.245,.268,.280)}}
  const mesh=new Mesh(g,new ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
    vertexShader:PROJECT+`
      attribute vec3 place;attribute vec4 axis;attribute vec2 puff;
      uniform vec3 uEmber,uAir;uniform float light,burn;
      varying vec2 q;varying vec4 tone;
      void main(){
        q=position.xy;
        splat((viewMatrix*vec4(place,1.)).xyz,mat3(viewMatrix)*axis.xyz,axis.w,q,2.3);
        vec3 d=place-uEmber;
        tone=vec4(uAir*(.22+.78*light)*(.82+.3*puff.y)+vec3(1.,.27,.05)*burn*.00003/(.0001+dot(d,d)),puff.x);
      }`,
    fragmentShader:`
      varying vec2 q;varying vec4 tone;
      void main(){
        vec2 d=q*2.3;
        float a=(exp(-.5*dot(d,d))-.07)*tone.a;
        if(a<.0015)discard;
        gl_FragColor=vec4(tone.rgb,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}))
  mesh.name='Smoke';mesh.frustumCulled=false
  const live=[], eye=new Vector3()
  let time=0,next=0
  // A slow rolling field without sources, so the thread curls but never bursts.
  function air(q,t,o) {
    const x=q.x*9,y=q.y*7-t*.55,z=q.z*9
    o.x=.060*Math.sin(y*1.7+1.3*Math.sin(z+t*.4))+.034*Math.sin(3.1*y+2*x+t)
    o.z=.052*Math.cos(y*1.5+1.1*Math.sin(x-t*.3))+.030*Math.cos(2.7*y+2.3*z-t*1.1)
    o.y=.030*Math.sin(2.2*x+t*.7)*Math.cos(1.9*z)
    return o
  }
  const w=new Vector3()
  return {mesh,uniforms:u,
    emit(at,v,{r=.0016,alpha=.34,life=3.2,rise=.19}={}) {
      if(live.length>=count) live.shift()
      live.push({p:at.clone(),v:v.clone(),r,alpha,life,rise,age:0,tint:(next=(next*1.618+.37)%1),s:new Vector3(0,.004,0)})
    },
    clear(){live.length=0;g.instanceCount=0},
    update(dt,wind) {
      time+=dt
      for(let i=live.length-1;i>=0;i--) {
        const k=live[i]; k.age+=dt
        if(k.age>k.life){live.splice(i,1);continue}
        air(k.p,time,w)
        const f=Math.min(1,k.age/.55), drag=Math.exp(-dt*2.1)
        k.v.multiplyScalar(drag).addScaledVector(w,(1-drag)*(.4+1.5*f)*1.4)
        k.v.y+=(k.rise*(1-.45*k.age/k.life)-k.v.y)*(1-drag)*.9
        if(wind)k.v.addScaledVector(wind,dt*f)
        k.p.addScaledVector(k.v,dt)
        // Shear draws each cloud out along its path.
        k.s.lerp(w.copy(k.v).multiplyScalar(.055+.05*f),1-Math.exp(-dt*5))
        k.r+=dt*(.0045+.0105*f)
      }
    },
    sort(camera) {
      eye.setFromMatrixPosition(camera.matrixWorld)
      for(const k of live)k.d=k.p.distanceToSquared(eye)
      live.sort((x,y)=>y.d-x.d)
      live.forEach((k,i)=>{
        k.p.toArray(P,i*3);k.s.toArray(A,i*4);A[i*4+3]=k.r
        const t=k.age/k.life
        C[i*2]=k.alpha*Math.min(1,.12+k.age*3.2)*(1-t)*Math.sqrt(1-t)*Math.min(1,.0062/Math.max(.0016,k.r)+.10);C[i*2+1]=k.tint
      })
      p.needsUpdate=a.needsUpdate=c.needsUpdate=true
      g.instanceCount=live.length
    },
    before(){mesh.onBeforeRender=(R)=>{lens(R,u);mesh.material.uniformsNeedUpdate=true}}
  }
}
