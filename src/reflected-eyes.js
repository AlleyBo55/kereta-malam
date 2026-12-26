import * as THREE from 'three'

// The same blink propagates along the train. Only the wet rim of the lid,
// the socket and a narrow reflection of the fluorescent tube catch light.
// p is measured in half eye widths. The shader returns premultiplied colour.
export const eyeShader = `
vec4 krlEyes(vec2 p, float aa, float delay, float gaze, float strength) {
  if(abs(p.x)>4.35 || abs(p.y)>2.1) return vec4(0.);
  float t=max(0.,uBl.z-delay);
  float side=p.x<0.?-1.:1.;
  vec2 q=vec2(abs(p.x)-2.06,p.y+.018*side);
  float x=q.x;
  float phase=mod(t+1.02,4.75);
  float lid=1.-smoothstep(.0,.078,phase)*(1.-smoothstep(.115,.29,phase));
  float tilt=.075*x-.02;
  float curve=max(0.,1.-x*x);
  float low=tilt-.287*curve*(.98+.12*x);
  float high=low+lid*.758*curve*(1.-.11*x);
  float edge=min(1.-abs(x), min(high-q.y,q.y-low));
  float mask=smoothstep(-aa,aa,edge)*lid;
  vec2 iris=q-vec2(side*clamp(gaze+.032*sin(t*2.4),-.36,.36),.078+.028*sin(t*1.73));
  float r=length(iris);
  float dark=1.-smoothstep(.39-aa,.467+aa,r);
  float pupil=1.-smoothstep(.267-aa,.304+aa,r+.018*sin(t*1.13));
  vec3 grain=textureLod(uNk,vec2(atan(iris.y,iris.x+.00001)*.22,r*.062),.5).rgb;
  vec3 white=mix(vec3(.34,.365,.344),vec3(.16,.072,.05),smoothstep(.55,1.,abs(x)));
  vec3 brown=mix(vec3(.017,.009,.006),vec3(.128,.067,.024),grain.g*.6+grain.r*.4);
  brown*=1.-.79*smoothstep(.316,.41,r);
  vec3 cornea=mix(white,brown,dark)*(1.-pupil*.944);
  cornea*=.14+.86*smoothstep(.01,.29,high-q.y);
  // Tear meniscus and double tube catchlight. Never light the whole iris.
  float line=1.-smoothstep(.008,.035+aa,abs(q.y-low-.018));
  vec2 spec=iris-vec2(side*-.097,.118);
  float glint=1.-smoothstep(.034,.066+aa*.6,length(spec*vec2(.68,1.59)));
  float second=1.-smoothstep(.012,.034+aa*.48,length(spec-vec2(.155,-.053)));
  cornea+=vec3(.84,1.,.97)*(.076*line + .87*glint + .26*second);
  float orbit=dot(q*vec2(.62,.91),q*vec2(.62,.91));
  float falloff=1.-smoothstep(.85,2.32,orbit);
  float crease=abs(q.y-high-.18);
  float rim=(1.-smoothstep(.005,.08+aa,crease))*curve;
  float brow=(1.-smoothstep(.035,.24+aa,abs(q.y-.95+.23*x*x-.1*x)))*(1.-smoothstep(.84,1.47,abs(x)));
  vec3 skin=vec3(.065,.039,.026)*(.12+rim*.62+.26*smoothstep(.24,1.28,orbit))*(1.-brow*.88);
  vec3 colour=mix(skin,cornea,mask);
  float opacity=falloff*strength*.92;
  return vec4(colour*opacity,opacity);
}
`

// The wide window bays and two moving door leaves have distinct centres.
// Only the actual glass fragments are altered, never an opaque wall or pole.
export const paneEyes = `
if(uBl.x>.001 && abs(vKrlW.x)>1.37) {
  float z=vKrlW.z, delta=mod(z,4.82)-2.41;
  bool door=abs(vKrlW.x)>1.445;
  float centre=abs(z)>8.15 ? sign(z)*8.76 : 4.82*floor(z/4.82+.5);
  float reach=abs(z)>8.15 ? .18 : .62;
  if(door) {
    float slide=sd*uDoor.x>.5 ? .642*uDoor.y : 0.;
    centre=z-delta+sign(delta)*(.325+slide);
    reach=.026;
  }
  float scale=door ? .029 : .048;
  float offset=cameraPosition.z-centre;
  float image=centre+clamp(offset*.49,-reach,reach);
  vec2 local=vec2((z-image)*sd, vKrlW.y-clamp(cameraPosition.y,1.31,1.6));
  float aa=clamp(.47*length(fwidth(vKrlW.zy))/scale,.018,.24);
  float angle=clamp((cameraPosition.z-image)*sd*.119+uBl.w*.115,-.34,.34);
  float weight=uBl.x*(1.-.38*smoothstep(3.,10.,abs(offset)));
  vec4 eyes=krlEyes(local/scale,aa,abs(offset)*.039,angle,weight);
  gl_FragColor.rgb=gl_FragColor.rgb*(1.-eyes.a)+eyes.rgb;
  gl_FragColor.a+=eyes.a*(1.-gl_FragColor.a);
}
`

// The inter-carriage doors are normally stowed. During this beat the glass
// briefly seems to be closed again. Both ends share one batch with depth
// testing, and the reflection dissolves before Kai crosses the threshold.
export function gangwayGlass(ctx) {
  const geometry = new THREE.BufferGeometry()
  const vertices = []
  for (const z of [-9.71, 9.71]) {
    for (const [x,y] of [[-.37,1.16],[.37,1.16],[.37,1.82],[-.37,1.82]]) vertices.push(x,y,z)
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3))
  geometry.setIndex([0,1,2,0,2,3,4,5,6,4,6,7])
  const material = new THREE.ShaderMaterial({
    uniforms:{uBl:ctx.bl, uNk:{value:ctx.noise}},
    transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor,
    vertexShader:`varying vec3 point;
      void main(){point=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform vec4 uBl;
      uniform sampler2D uNk;
      varying vec3 point;
      ${eyeShader}
      void main(){
        float d=abs(cameraPosition.z-point.z);
        float weight=uBl.x*smoothstep(.5,1.55,d);
        float scale=mix(.034,.082,smoothstep(1.5,10.,d));
        vec2 local=point.xy-vec2(clamp(.46*cameraPosition.x,-.075,.075),clamp(cameraPosition.y,1.35,1.59));
        float aa=clamp(.48*length(fwidth(point.xy))/scale,.02,.23);
        float height=1.-smoothstep(.27,.33,abs(point.y-1.49));
        float plate=height*(1.-smoothstep(.31,.37,abs(point.x)))*weight;
        float streak=texture2D(uNk,point.xy*vec2(.62,.031)).g;
        vec4 eyes=krlEyes(local/scale,aa,d*.039,sign(point.z)*cameraPosition.x*.28+uBl.w*.12,plate);
        vec4 tint=vec4(vec3(.013,.018,.017)*(.27+streak*.56),.52)*plate;
        gl_FragColor=eyes+tint*(1.-eyes.a);
      }`
  })
  const glass = new THREE.Mesh(geometry,material)
  glass.name = 'Reflected eyes in the gangway glass'
  glass.visible = false
  glass.renderOrder = 6
  return glass
}

// The train is rendered underneath throughout. Closing and reopening Kai's
// lids masks both transitions, so the camera and his route stay continuous.
export function closedEye(ctx) {
  const material = new THREE.ShaderMaterial({
    uniforms: { seconds: { value: 0 }, grain: { value: ctx.noise } },
    depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      varying vec2 frame, point;
      void main() {
        float aspect = abs(projectionMatrix[1][1] / projectionMatrix[0][0]);
        frame = position.xy;
        point = frame * clamp(.60*aspect,.67,1.38) / vec2(1.,aspect);
        gl_Position = vec4(frame,0.,1.);
      }`,
    fragmentShader: `
      varying vec2 frame, point;
      uniform float seconds;
      uniform sampler2D grain;
      float soft(float x, float width) { return 1.-smoothstep(0.,width,abs(x)); }

      // Pigment follows radial folds around the pupil. The inner edge
      // stretches with dilation, while the dark limbal ring stays fixed.
      vec3 iris(vec2 q, float r, float pupil, float aa) {
        float radius = (r-pupil)/(.428-pupil);
        float angle = atan(q.y,q.x+.00001)/6.2831853;
        vec2 fibres = vec2(angle+.008*sin(28.*angle+radius),radius);
        vec3 a = textureLod(grain,fibres*vec2(1.,.014),.3).rgb;
        vec3 b = textureLod(grain,fibres*vec2(3.,.024),.35).rgb;
        float rays = .55*a.x+.26*a.y+.19*b.g;
        float fold = soft(radius-.36-.18*(a.y-.5),.12);
        vec3 amber = mix(vec3(.038,.016,.008),vec3(.38,.154,.042),rays*rays);
        vec3 outer = mix(vec3(.012,.023,.022),vec3(.107,.131,.076),b.r*rays);
        vec3 color = mix(amber,outer,smoothstep(.25,.58,radius+.21*(a.z-.5)));
        color *= (.69+.8*b.b+.63*fold)*(1.-.87*smoothstep(.77,.98,radius));
        return mix(vec3(.0012,.0014,.0015),color,smoothstep(-aa,.011+aa,r-pupil));
      }

      vec3 closeUp(vec2 p, float t, float aa) {
        float x = p.x, y = p.y;
        float curve = max(0.,1.-x*x);
        float tilt = .036*x-.043*x*x;
        float lower = tilt-.303*curve*(1.+.12*x);
        float upper = tilt+.411*curve*(1.-.09*x);
        float top = upper-y, base = y-lower;
        float rim = min(min(base,top),1.-abs(x));
        vec3 pores = textureLod(grain,p*vec2(.61,.96),.4).rgb;
        float fold = abs(top+.119+.021*pores.r);
        float muscle = .38*soft(abs(base+.12)-.022,.065)+.7*soft(top+.067,.081);
        vec3 flesh = vec3(.065,.028,.019)*(.33+.42*pores.g+muscle);
        flesh *= (1.-.74*soft(fold,.039))*(1.-.61*soft(top,.031));
        float falloff = 1.-smoothstep(.65,1.18,length(p*vec2(.96,1.81)));
        if (rim < -.075) return flesh*falloff;

        // Two short searches, then a sustained look straight back at Kai.
        float first = smoothstep(.54,.69,t), second = smoothstep(1.02,1.14,t);
        vec2 gaze = mix(vec2(-.232,.008),vec2(.178,.094),first);
        gaze = mix(gaze,vec2(.008,.015),second)+.003*vec2(sin(t*13.),cos(t*9.));
        vec2 q = p-gaze;
        float r = length(q);
        float pupil = .194+.073*smoothstep(.75,1.74,t);
        float corners = smoothstep(.43,1.,abs(x));
        vec3 white = mix(vec3(.337,.353,.298),vec3(.238,.076,.059),corners);
        // Fine branching capillaries fading into the iris, and a pink inner corner.
        vec2 cap = vec2(x*.039, y*.34+.035*x+.006*pores.r);
        float vessel = textureLod(grain,cap,.3).r;
        white *= mix(vec3(1.),vec3(.95,.56,.52),soft(vessel-.48,.069)*smoothstep(.36,.90,r));
        white = mix(white,vec3(.241,.052,.038),smoothstep(.759,.89,-x+.07*pores.b));
        vec3 color = mix(iris(q,r,pupil,aa),white,smoothstep(.414-aa,.441+aa,r));
        color *= (.12+.88*smoothstep(.012,.255,top))*(.6+.4*smoothstep(.007,.12,base));
        // The two banks of lights bend over the cornea. Their reflections
        // move less than the pupil because the tubes are fixed to the ceiling.
        vec2 h = p-gaze*.29;
        float arc = h.y+.53*h.x*h.x-.105*h.x;
        float band = soft(arc-.151,.015+aa)+.31*soft(arc-.204,.009+aa);
        float gap = smoothstep(.055,.15,abs(fract((h.x+.007)*7.6)-.5));
        float strip = band*gap*soft(h.x+.066,.361);
        float wet = soft(base-.012,.008+aa)*(.20+.48*pores.r);
        float spot = soft(length((h+vec2(.137,-.116))*vec2(.75,1.3)),.031+aa);
        color += vec3(.69,.90,.91)*(wet+strip*.86+spot*.77)*smoothstep(.004,.06,top);
        // Moist lower lid and irregular fine lashes silhouetted at the edge.
        flesh += vec3(.081,.028,.021)*soft(base+.018,.018+aa);
        float lash = textureLod(grain,vec2(.48*(x-.34*top),.055*top),.2).r;
        vec3 outEye = mix(flesh,color,smoothstep(-aa,aa,rim));
        return outEye*falloff*(1.-smoothstep(.65,.94,lash)*.79*soft(top,.067));
      }
      void main() {
        float t = seconds;
        float aa = max(.0007,fwidth(point.x));
        float shut = smoothstep(0.,.245,t)*(1.-smoothstep(1.99,2.39,t));
        float seam = abs(frame.y+.131-.096*frame.x*frame.x);
        float cover = smoothstep(-.094,.078,seam-1.28+1.39*shut);
        vec3 c = vec3(.00052,.00029,.00024);
        float seen = smoothstep(.285,.522,t)*(1.-smoothstep(1.74,1.965,t));
        if (seen>0.) c += closeUp(point,t,aa)*seen;
        gl_FragColor = vec4(c*cover,cover);
      }`
  })
  const eye = new THREE.Mesh(new THREE.PlaneGeometry(2,2),material)
  eye.name = 'Behind closed eyelids'
  eye.frustumCulled = false
  eye.visible = false
  eye.renderOrder = 999
  return eye
}
