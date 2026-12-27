// Light for the people who step out of the crowd. Each figure carries baked
// transfer (tools/cast/light.cpp): how much of every direction reaches each
// point past its own chin, hair and folds. The radiance around them was
// sampled in the finished cars. Both are second order spherical harmonics.
import {Vector3} from 'three'

// [1, y, z, x, xy, yz, 3zz-1, xz, xx-yy] at the ghost's and Garpit's marks.
export const PROBE={
  shadow:[[.127,.1748,.1518],[.0777,.1114,.1019],[.0086,.007,-.0011],[-.0129,-.02,-.0242],[-.0075,-.0086,-.0108],[.0137,.0178,.0093],[-.0595,-.0755,-.062],[-.0121,-.0129,-.0067],[-.0469,-.0559,-.0417]],
  // Half from each end of the car, between the clean tubes and the blood.
  blood:[[0.2548,0.2063,0.1462],[0.1038,0.1509,0.1081],[0.0067,0.0094,0.0001],[0.0035,-0.0130,-0.0179],[0.0081,-0.0201,-0.0195],[0.0166,0.0168,0.0075],[-0.0628,-0.0595,-0.0406],[-0.0036,-0.0057,-0.0045],[-0.0666,-0.0725,-0.0446]]
}
const luma=v=>.2126*v[0]+.7152*v[1]+.0722*v[2]

export function castLight() {
  const uSH={value:Array.from({length:9},()=>new Vector3())}, uKey={value:new Vector3(0,1,0)}, uKeyColor={value:new Vector3()}
  const out=uSH.value, r=new Float64Array(9)
  // Turn the car's light into the figure's own frame.
  function update(probe,yaw,gain=1,tint=[1,1,1]) {
    const c=Math.cos(yaw), s=Math.sin(yaw)
    for(let k=0;k<3;k++) {
      const L=i=>probe[i][k], g=gain*tint[k]
      const xx=.546274*L(8)-.315392*L(6), yy=0, zz=.630784*L(6), xz=1.092548*L(7)
      r[0]=L(0);r[1]=L(1);r[2]=L(2)*c+L(3)*s;r[3]=L(3)*c-L(2)*s
      r[4]=L(4)*c-L(5)*s;r[5]=L(4)*s+L(5)*c
      r[6]=(xx*s*s+zz*c*c+xz*c*s)/.630784+yy
      r[7]=(2*c*s*(xx-zz)+xz*(c*c-s*s))/1.092548
      r[8]=(xx*c*c+zz*s*s-xz*c*s+.315392*r[6])/.546274
      for(let i=0;i<9;i++) out[i].setComponent(k,r[i]*g)
    }
    const l=i=>luma(out[i].toArray())
    const key=uKey.value.set(l(3),l(1),l(2)); key.y=Math.max(key.y,.2*key.length()+1e-5); key.normalize()
    const {x,y,z}=key, Y=[.282095,.488603*y,.488603*z,.488603*x,1.092548*x*y,1.092548*y*z,.315392*(3*z*z-1),1.092548*x*z,.546274*(x*x-y*y)]
    uKeyColor.value.set(0,0,0)
    for(let i=0;i<9;i++) uKeyColor.value.addScaledVector(out[i],Y[i])
    uKeyColor.value.clampScalar(0,40)
  }
  return {uniforms:{uSH,uKey,uKeyColor},update}
}

export const SH_GLSL=`
  uniform vec3 uSH[9],uKey,uKeyColor;
  vec3 around(vec3 n,float a,float b){
    return max(vec3(0.),.282095*uSH[0]+a*.488603*(n.y*uSH[1]+n.z*uSH[2]+n.x*uSH[3])+
      b*(1.092548*(n.x*n.y*uSH[4]+n.y*n.z*uSH[5]+n.x*n.z*uSH[7])+.315392*(3.*n.z*n.z-1.)*uSH[6]+.546274*(n.x*n.x-n.y*n.y)*uSH[8]));
  }
  vec3 openSky(vec3 n){return around(n,.6667,.25);}`

// Vertex: light that arrives here, and how far the brightest side is open.
export const BAKE_VERTEX=SH_GLSL+`
  attribute vec4 bakeA,bakeB;
  attribute float bakeC;
  varying vec4 vBake;
  void receive(vec3 n){
    vec4 a=bakeA*.36,b=bakeB*.36;float c=bakeC*.36;
    vBake.rgb=max(vec3(0.),a.x*uSH[0]+a.y*uSH[1]+a.z*uSH[2]+a.w*uSH[3]+b.x*uSH[4]+b.y*uSH[5]+b.z*uSH[6]+b.w*uSH[7]+c*uSH[8]);
    vec3 k=uKey;
    float lobe=.282095*a.x+.488603*(k.y*a.y+k.z*a.z+k.x*a.w)*1.5+
      4.*(1.092548*(k.x*k.y*b.x+k.y*k.z*b.y+k.x*k.z*b.w)+.315392*(3.*k.z*k.z-1.)*b.z+.546274*(k.x*k.x-k.y*k.y)*c);
    float open=.0796+.2387*dot(n,k)*1.5*.6667+.0995*(3.*dot(n,k)*dot(n,k)-1.);
    vBake.a=clamp(mix(a.x/.282095,lobe/max(open,.09),smoothstep(-.05,.35,dot(n,k))),0.,1.);
  }`

export const BAKE_FRAGMENT=SH_GLSL+`
  varying vec4 vBake;
  // Keep the baked shadow while the finer normal tilts through the light.
  vec3 lightAt(vec3 g,vec3 n){return vBake.rgb*clamp(openSky(n)/max(openSky(g),vec3(1e-5)),vec3(.35),vec3(1.9));}
  // Red travels furthest under skin, so shadows there turn warm and soft.
  vec3 lightInSkin(vec3 g,vec3 n){
    vec3 sky=max(openSky(g),vec3(1e-5));
    vec3 r=clamp(openSky(n)/sky,vec3(.35),vec3(1.9));
    vec3 e=vBake.rgb*mix(vec3(1.),r,vec3(.36,.68,.91));
    float open=clamp(dot(vBake.rgb,vec3(.33))/dot(sky,vec3(.33)),0.,1.);
    // Wrap some of the broad ceiling light onto cheeks and fingers. A cap
    // or lock of hair still occludes the bounce in the baked transfer.
    float wrap=clamp(1.-abs(dot(g,uKey)),0.,1.)*smoothstep(.015,.5,open);
    e+=uKeyColor*vec3(.058,.042,.034)*wrap;
    return e*mix(vec3(1.),vec3(1.28,.97,.84),(1.-open)*smoothstep(.0,.42,open));
  }
  vec3 gloss(vec3 n,vec3 v,float rough,float f0,float key){
    vec3 h=normalize(v+uKey);
    float nl=max(0.,dot(n,uKey)),nv=clamp(dot(n,v),.16,1.),nh=clamp(dot(n,h),0.,1.),vh=clamp(dot(v,h),0.,1.);
    rough=max(.12,rough);
    float a=rough*rough,d=nh*nh*(a*a-1.)+1.,D=a*a/(3.14159*d*d),k=a*.5;
    float G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.),F=f0+(1.-f0)*pow(1.-vh,5.);
    float open=clamp(dot(vBake.rgb,vec3(.33))/max(1e-5,dot(openSky(n),vec3(.33))),0.,1.);
    float edge=(f0+(max(1.-rough,f0)-f0)*pow(1.-nv,5.))*open;
    return uKeyColor*vBake.a*key*min(2.5,D*G*F*nl)+around(reflect(-v,n),mix(1.,.6667,rough),mix(1.,.25,rough))*edge;
  }
  vec3 relief(vec3 n,vec3 at,float h,float k){
    vec3 dx=dFdx(at),dy=dFdy(at),r1=cross(dy,n),r2=cross(n,dx);
    float det=dot(dx,r1);
    vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
    return normalize(abs(det)*n-k*g+n*1e-12);
  }`
