// One head attachment for the corneal caps, tear rims and lash fans. Measurements
// are in millimetres in the exported head's bind space. Both LODs keep this loop.
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three'
import { SH_GLSL } from './cast-light.js'

// u runs from the inner to the outer corner. Meeting on one curved seam
// prevents an open slit during the blink or the guide's asymmetric wink.
export const lidsGLSL = `
  uniform vec4 expression;
  vec2 lidBounds(float u,float side,float closure){
    float arc=pow(max(0.,1.-u*u),.68);
    float mid=1.39*u+.2*side;
    float relaxed=expression.z*human;
    vec2 rims=vec2(-4.98+relaxed*1.08-.38*u,5.64-relaxed*.97+.56*u)*arc;
    rims.y+=expression.w*.48*arc;
    return mid+mix(rims,vec2(-2.87*arc),closure);
  }
`

// Curvature measured from the orbital surfaces of guide.bin and visitor.bin.
// The original captured iris is part of the face texture. Cover it with a
// closing lid on the face material and place the optics on a separate surface.
const vertexShader = SH_GLSL + `uniform float human;` + lidsGLSL + `
  uniform vec4 look;
  uniform float wink;
  uniform mat4 bones[52];
  attribute vec3 fibre;
  varying vec3 cell,viewHead,keyHead;
  varying vec4 span;
  void main(){
    float u=position.x, h=position.y, side=position.z;
    float shut=max(look.w,side>0.?wink:0.);
    vec2 lid=lidBounds(u,side,shut);
    float y=mix(lid.x,lid.y,h);
    float v=(y-1.67*u-.2*side)/5.;
    float z=side<0. ? 79.19+u*(.69-u*(3.57+2.09*u)) : 78.44-u*(1.21+u*(4.24+1.49*u));
    z+=.60*v+v*v*(1.+u*(side<0.?-.10:.66))+v*u*((side<0.?.75:1.20)-.70*u);
    vec2 xy=vec2(side*u*14.6,y);
    float bulge=max(0.,1.-dot(xy,xy)*.0125);
    z+=1.04+1.31*bulge*bulge;
    vec3 p=vec3(side*34.1-1.4,802.,0.)+vec3(xy,z);
    if(fibre.z>0.){
      // Follow the lid as lashes turn down during the blink.
      float a=-shut*(h>.5?1.23:.14),s=sin(a),c=cos(a);
      p+=vec3(fibre.x,c*fibre.y+s*fibre.z,c*fibre.z-s*fibre.y);
    }
    mat4 head=modelMatrix*bones[5];
    vec4 world=head*vec4(.001*p,1.);
    viewHead=transpose(mat3(head))*(cameraPosition-world.xyz);
    keyHead=transpose(mat3(bones[5]))*uKey;
    cell=vec3(xy,side);
    span=vec4(u,h,shut,fibre.z);
    gl_Position=projectionMatrix*viewMatrix*world;
  }
`

const fragmentShader = SH_GLSL + `
  uniform vec4 expression;
  uniform float human;
  uniform vec3 uApparition;
  varying vec3 cell,viewHead,keyHead;
  varying vec4 span;
  float hash(float k){return fract(sin(k)*43758.54);}
  float streak(float angle,float n){
    float a=angle*n,b=floor(a);
    return mix(hash(b),hash(b+1.),smoothstep(.0,1.,fract(a)));
  }
  void main(){
    float u=span.x,h=span.y,side=cell.z;
    vec3 ambient=max(vec3(.012),openSky(vec3(0.,0.,1.)));
    if(span.w>0.){
      gl_FragColor=vec4(ambient*vec3(.024,.012,.009)*(.54+.082*span.w),1.);
      return;
    }
    vec3 V=normalize(viewHead);
    // Tilt the pupil towards Kai. Convergence is weaker than head rotation
    // and clamped when passing by, so an eye cannot slide out of its socket.
    vec2 aim=clamp(V.xy*vec2(4.5,4.4),vec2(-3.1,-1.6),vec2(3.1,1.6))+expression.xy;
    aim+=vec2(-side*.81,1.05);
    vec2 cornea=cell.xy-aim;
    vec3 N=normalize(vec3(cornea*(.095-.042*smoothstep(5.,9.,length(cornea))),1.));
    // Air to cornea. Trace the ray another 3.1 mm to the recessed iris.
    vec3 ray=refract(-V,N,1./1.376);
    vec2 iris=cornea+ray.xy*(3.1/max(.4,-ray.z));
    float radius=length(iris);
    float aa=clamp(.56*fwidth(radius),.18,1.3);
    vec3 col;
    if(human>.5){
      float theta=atan(iris.y,iris.x);
      float fibres=.64*streak(theta,15.)+.36*streak(theta+.032*radius,35.);
      float ring=1.-smoothstep(4.38,5.95,radius);
      vec3 brown=mix(vec3(.135,.057,.021),vec3(.56,.217,.092),fibres);
      brown*=.66+.43*smoothstep(1.8,3.,radius)-.30*smoothstep(3.4,5.,radius);
      brown=mix(vec3(.035,.019,.013),brown,ring);
      brown*=.76+.38*smoothstep(-.3,3.9,-iris.y);
      float pupil=2.65+.16*expression.w;
      brown=mix(vec3(.011,.007,.007),brown,smoothstep(pupil-aa,pupil+aa,radius));
      float duct=1.-smoothstep(-.94,-.70,u);
      vec3 white=mix(vec3(.86,.55,.41),vec3(.49,.191,.138),duct);
      white*=1.-.43*u*u;
      float edge=smoothstep(5.95-aa-.31,5.95+aa+.31,radius);
      col=mix(brown,white*.66,edge);
      float shadow=(.33+.63*smoothstep(.01,.29,h))*(1.-.76*smoothstep(.46,1.,h));
      col*=ambient*shadow*.72;
    }else{
      col=ambient*vec3(.003,.002,.003);
      float spark=1.-smoothstep(.5,1.3+aa,radius);
      col+=vec3(.24,.31,.31)*spark*(.30+uApparition.y);
    }
    // The ceiling strip reflects in the tear film. A much broader and dimmer
    // patch comes from the carriage windows. Both move with parallax.
    vec3 reflected=reflect(-V,N);
    vec3 K=normalize(keyHead+vec3(-.36,-.23,1.08));
    vec3 stripe=(reflected-K)*vec3(5.6,10.2,8.);
    float light=dot(stripe,stripe);
    float highlight=.52*exp(-light)+.065*exp(-.14*light);
    float window=pow(max(0.,dot(reflected,normalize(vec3(.84,.08,.58)))),18.);
    float wet=(1.-smoothstep(.0,.13,h))*smoothstep(.0,.22,1.-abs(u));
    float rim=smoothstep(.77,1.,h);
    col=mix(col,ambient*vec3(.010,.004,.003),rim);
    col+=(uKeyColor*.52+vec3(.035))*highlight*human;
    col+=vec3(.026,.028,.025)*window*human;
    col+=wet*ambient*vec3(.26,.161,.125)*(1.-rim)*human;
    gl_FragColor=vec4(col,1.);
  }
`

function surface(small){
  const positions=[],offsets=[],triangles=[]
  const point=(u,h,side,x=0,y=0,z=0)=>{
    positions.push(u,h,side)
    offsets.push(x,y,z)
  }
  const quad=(a,b)=>triangles.push(a,a+1,b,b,a+1,b+1)
  const cols=small?16:24, rows=small?6:10
  for(const side of [-1,1]){
    for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
      const i=positions.length/3
      point(2*x/cols-1,y/rows,side)
      if(y<rows&&x<cols)quad(i,i+cols+1)
    }
    // Individual tapered lash ribbons. Pair adjacent roots into loose
    // clusters, with progressively more outward curl near the temple.
    for(const upper of [0,1]){
      const count=upper?(small?28:52):(small?9:17)
      for(let i=0;i<count;i++){
        const a=i/(count-1)
        const u=-.78+1.75*a+.011*Math.sin(19.4*i+side)
        const len=(upper?5.5:1.9)*(.40+.59*Math.sin(a*2.4))*(1+.19*Math.sin(4.86*i+side))
        const fan=side*(.21+.58*u+.17*Math.sin(i*2.8))
        const steps=small?2:4
        for(let k=0;k<=steps;k++){
          const t=k/steps,base=positions.length/3
          const width=(upper?.104:.061)*(1-.94*t)
          const y=upper?len*t*(.08+.47*t):-len*t*.66
          for(const edge of [-1,1])point(u,upper,side,fan*len*t+width*edge,y,.05+len*t*(1-.27*t))
          if(k<steps)quad(base,base+2)
        }
      }
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(new Float32Array(positions),3))
  g.setAttribute('fibre',new BufferAttribute(new Float32Array(offsets),3))
  g.setIndex(triangles)
  return g
}

export function eyes(body,small){
  const geometry=surface(small)
  // The position attribute stores coordinates on the eyelid patch. Reuse the
  // host bounds so the eyes cull and reflect with the actor in every pose.
  geometry.boundingSphere=body.geometry.boundingSphere.clone()
  const eyes=new Mesh(geometry,new ShaderMaterial({uniforms:body.material.uniforms,vertexShader,fragmentShader,side:DoubleSide}))
  eyes.name='Cornea and lashes'
  eyes.layers.enable(3)
  return eyes
}
