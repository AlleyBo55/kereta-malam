import { apparitions, shadeGhost, ghostUniforms, ghostTime } from './apparition.js'
import {
  BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, LinearFilter,
  LinearMipmapLinearFilter, MathUtils, Mesh, RedFormat, ShaderMaterial
} from 'three'
import { WARDROBE, WEAR_NORMAL, WEAR_COLOR } from './wardrobe.js'
import { sceneFiles } from './load.js'
import { loadHooded, hoodedActor } from './hooded.js'
import { performanceUniforms, visitorRig } from './visitor-motion.js'

const {smoothstep}=MathUtils
const {sin,cos,PI}=Math
const HAIR=3, LOCK=4
// The Blender bake stores static MetaHuman meshes in metres, plus one shared
// bit-packed coverage atlas for the two layers of Unreal hair cards.
function unpack(data){
  const buffer=data.buffer
  const header=new Uint32Array(buffer,0,2)
  if(header[0]!==0x32545356) throw new Error('Unexpected visitor asset')
  const size=header[1], alpha=new Uint8Array(size*size)
  for(let i=0;i<alpha.length;i++) alpha[i]=((data[8+(i>>3)]>>(i&7)) & 1)*255
  const coverage=new DataTexture(alpha,size,size,RedFormat)
  coverage.generateMipmaps=true
  coverage.magFilter=LinearFilter
  coverage.minFilter=LinearMipmapLinearFilter
  coverage.anisotropy=4
  coverage.needsUpdate=true
  let offset=8+alpha.length/8
  // Finish the fitting at boarding. Release the source buffer before the
  // encounter so the revealing frame never has to build normals or indices.
  const bodies=[0,1].map(()=>{
    const [n,count]=new Uint32Array(buffer,offset,2)
    const points=new Int16Array(buffer,offset+8,n*8)
    const triangles=new Uint16Array(buffer,offset+8+n*16,count)
    offset+=8+n*16+(count+(count&1))*2
    return {points,triangles}
  })
  const section=()=>{
    const [n,count]=new Uint32Array(buffer,offset,2)
    const vertices=new Int16Array(buffer,offset+8,n*7)
    const triangles=new Uint16Array(buffer,offset+8+n*14,count)
    offset+=8+n*14+2*count+2*((n+count)&1)
    return {vertices,triangles}
  }
  const outfit=section(), dress=section(), guideSkin=section(), ghostSkin=section()
  const poses=[shape(bodies[0],false,dress,ghostSkin),shape(bodies[1],true,outfit,guideSkin)]
  return {coverage,poses}
}

function shape({points,triangles},guide,...sections) {
  const positions=[], surface=[],details=[],indices=[]
  let preset=0
  const emit=(x,y,z,part,front,r=0,g=0,b=0)=>{
    positions.push(x,y,z)
    surface.push(part,front)
    details.push(r,g,b)
    return positions.length/3-1
  }
  const hairBase=(rows,count)=>{
    let last
    for(const [y,rx,rz,cz] of rows){
      const start=positions.length/3
      for(let j=0;j<count;j++){
        const a=2*PI*j/count, c=cos(a), s=sin(a)
        const drape=.0027*cos(a*17+.7*sin(8*y))+.0017*sin(a*37-3*y)
        emit(1.04*s*(rx+drape),y,cz+c*(rz+drape)*.90,HAIR,c)
        if(last!==undefined) {
          const k=(j+1)%count
          indices.push(last+j,last+k,start+j,start+j,last+k,start+k)
        }
      }
      last=start
    }
  }
  for(let i=0;i<points.length;i+=8) {
    // Card metadata names the groom in both poses. Older wardrobe bakes
    // stored the strand depth in this slot instead of a constant tag.
    if(!preset && points[i+3]===9 && points[i+4]>0 && points[i+4]%1625===0 &&
      points[i+4]===points[i+12] && points[i+4]===points[i+20]) preset=points[i+4]/1625
    emit(points[i]/16384,points[i+1]/16384,points[i+2]/16384,
      points[i+3],points[i+4]/13000,points[i+5]/30000,points[i+6]/30000,points[i+7]/30000)
  }
  for(const index of triangles) indices.push(index)
  for(const {vertices,triangles} of sections) {
    const base=positions.length/3
    for(let i=0;i<vertices.length;i+=7) {
      emit(vertices[i]/16384,vertices[i+1]/16384,vertices[i+2]/16384,
        vertices[i+3],2,vertices[i+4]/30000,vertices[i+5]/30000,vertices[i+6]/30000)
    }
    for(const index of triangles) indices.push(base+index)
  }
  if(!guide) {
    underlayer(hairBase)
    fringe(emit,indices,preset)
  }

  // The upper limbs and cloth already share the Aera skeletal pose.
  // Shift the weight subtly over one foot and tip the head independently.
  // The dress hangs freely between the legs instead of splitting at x=0.
  const geometry=new BufferGeometry()
  geometry.userData.preset=preset
  geometry.setAttribute('bind',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('detail',new Float32BufferAttribute(details,3))
  for(let i=0;i<positions.length;i+=3){
    const x=positions[i],y=positions[i+1],z=positions[i+2]
    const material=surface[i/3*2], face=material===1
    const skull=face || material===3 || material===4 || material>=9
    const feet=(guide || material===2) ? Math.tanh(x*23)*(1-smoothstep(y,.05,.78)) : 0
    const hip=smoothstep(y,.11,.89)*(1-smoothstep(y,.99,1.45))
    const head=skull ? smoothstep(y,1.45,1.59) : 0
    const shoulder=smoothstep(y,.83,1.37)
    const yaw=hip*.042+head*(guide ? -.05 : -.095)
    const roll=head*(guide ? .044 : -.092)
    const pitch=head*(guide ? .052 : .073)
    const mouth=guide ? 1.541 : 1.572
    const cheek=face ? Math.exp(-(((y-mouth)/.026)**2)-(((Math.abs(x)-.032)/.022)**2))*smoothstep(z,.073,.10) : 0
    const narrow=1-head*(guide ? .036 : .021)
    positions[i]=(x*cos(yaw)+z*sin(yaw))*narrow-.019*hip-(y-1.52)*sin(roll)
      +feet*(-.042+z*.036)-.005*shoulder
    positions[i+1]=y+x*sin(roll)+.0015*Math.sign(x)*cheek+(guide ? -.022 : -.044)*shoulder*x
      +(skull ? (guide ? .019*(face?smoothstep(y,1.448,1.525):1) : -.026) : 0)-z*sin(pitch)
    positions[i+2]=z*cos(yaw)-x*sin(yaw)+feet*.043+head*(guide ? .016 : .026)
      +(y-1.596)*sin(pitch)
  }
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('surface',new Float32BufferAttribute(surface,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

function underlayer(hairBase) {
  // The dark underlayer wraps the skull and hangs down the back. Its
  // front is parted over the face, with loose clumps over the collar.
  hairBase([
    [.973,.089,.137,.016],[1.055,.125,.151,.02],[1.185,.14,.168,.016],
    [1.308,.143,.19,.016],[1.41,.14,.174,.014],[1.49,.118,.146,.019],
    [1.574,.106,.122,.034],[1.66,.098,.119,.029],[1.723,.093,.104,.029],
    [1.757,.077,.084,.024],[1.783,.049,.057,.023],[1.797,.017,.019,.023],
    [1.8,.001,.001,.023]
  ],112)
}

// A second groom follows gravity over her shoulders. Each narrow section
// grows from the part, bends across the cheek and drops free of the collar.
// Uneven tip lengths and a few stray strands soften the silhouette.
function fringe(emit,indices,preset){
  const tied=preset===2 || preset===4 || preset===8
  const sections=34, count=tied?88:124
  // Escaped threads catch the strip light over one eye. Each is a thin
  // tapered ribbon in front of the nose and lips, never a painted line.
  for(let i=0;i<26;i++){
    const side=i%3 ? -1 : 1
    const h=1.756, phase=i*9.16
    const gap=(.010)+.035*((.43813*i)%1)
    for(let j=0;j<=28;j++){
      const t=j/28,y=h-t*(.265+.13*((.6193*i)%1))
      const u=smoothstep(t,.21,.82)
      const x=side*(.013+gap*Math.sqrt(t)+.055*u+
        .007*cos(6*t+phase)+.003*sin(14*t+phase))
      const z=.124+.019*sin(t*PI)+.008*sin(7*t+phase)+.052*t
      const w=(.00035+.00055*((.8811*i)%1))*(1.-t)
      const q=emit(x-w,y,z,LOCK,1,-1,t,.02)
      emit(x+w,y,z+.0002,LOCK,1,1,t,.02)
      if(j) indices.push(q-2,q-1,q,q,q-1,q+1)
    }
  }
  for(let i=0;i<count;i++){
    const side=i%2 ? 1 : -1
    const phase=i*17.245
    const lane=(i*.754877666)%1
    const depth=(i*.342386)%1
    const fly=i%9===0
    const thin=i%4===0 || fly
    const width=thin ? .00052 : .0019+.0042*depth
    const tip=(.891)+.292*((i*.641393)%1)+.034*side+.034*cos(preset)
    const crown=(tied?1.649:1.682)+lane*.027+.007*sin(phase)
    const spread=(.03)+lane*.079
    for(let j=0;j<=sections;j++){
      const t=j/sections
      const y=crown-(crown-tip)*t
      const part=smoothstep(t,0,.164)
      const drop=smoothstep(y,1.39,1.62)
      const temple=(tied?.067:.046)+lane*(.049)
      const front=(.161)+.026*depth-.05*lane
      const cut=fly ? (.031)*sin(3.9*t+phase)*sin(PI*t) : 0
      const wave=.004*sin(19*y+phase)+.003*sin(37*y+phase)+.011*(1-drop)*sin(19*y+depth*5.1+side+preset)
      const x=side*(drop*(.062+(temple-.062)*part)+(1-drop)*(spread+.024)+
        wave*(1.05-.7*drop)+cut)+.005*sin(phase)-.009*(1-part)
      const z=.016+.109*Math.sqrt(smoothstep(t,0,.155))+.014*depth-.034*lane+
        (1-drop)*(front-.097+.013*sin(22*y+phase))+.011*sin(9*t+phase)*part+.031*(1-smoothstep(y,1.31,1.53))
      const w=width*(.52+.48*smoothstep(t,.0,.24))*(1-smoothstep(t,.7,1))
      const q=emit(x-w,y,z-w*.43,LOCK,1,-1,t,depth)
      emit(x,y,z+w*.31,LOCK,1,0,t,depth)
      emit(x+w,y,z-w*.42,LOCK,1,1,t,depth)
      if(j) {
        indices.push(q-3,q-2,q,q,q-2,q+1,q-2,q-1,q+1,q+1,q-1,q+2)
      }
    }
  }
}

const vertexShader=`
  uniform float wink,human;
  ${visitorRig}
  attribute vec2 surface;
  attribute vec3 bind,detail;
  varying vec2 layer;
  varying vec3 p,n,eye,aux;
  void main() {
    layer=surface;
    p=bind;
    aux=detail;
    vec3 q=position;
    float lid=max(look.w,bind.x>0.?wink:0.);
    if(lid>0. && (surface.x==1. || surface.x==11.)){
      // Fit the upper and lower rims of Aera's left eye to a shared
      // curve, in millimetres. Turn the upper lashes down over the globe.
      vec2 d=1000.*(vec2(abs(bind.x),bind.y)-vec2(.0346,human>.5?1.621:1.653));
      float pull=(1.-smoothstep(10.7,17.8,abs(d.x)))*smoothstep(.087,.098,bind.z);
      float seam=-2.38+.083*d.x+.008*d.x*d.x;
      float target=seam+(d.y>-1.5 ? -.20 : .16);
      float weight=pull*(1.-smoothstep(4.6,13.8,abs(d.y+.28)));
      if(surface.x==11.) {
        target=seam+(d.y>-1.5 ? -.22+.27*(d.y-2.8)-350.*max(.0,bind.z-.106) : .47*(d.y+5.));
        weight=pull;
      }
      float lift=.001*lid*weight*(target-d.y);
      q+=vec3(-.043*lift,lift,.0014*lid*weight);
      p.y+=lift;
    }
    vec3 normalDir=normal;
    perform(q,normalDir,bind,surface.x,false,human>.5,detail.xy);
    n=mat3(modelMatrix)*normalDir;
    vec4 world=modelMatrix*vec4(q,1.);
    eye=cameraPosition-world.xyz;
    gl_Position=projectionMatrix*viewMatrix*world;
  }
`
// One lighting model for both forms. The skin uses the MetaHuman
// head UV set. Hair, lashes and brow cards each have their own coverage UVs.
// All other fabric and wetness details are evaluated in local metres.
const fragmentShader=`
  uniform sampler2D skinMap,skinDetail,bodyMap,grain,coverage,brows,lashes,fabric;
  uniform float human,carEnd,wink,preset;
  uniform vec4 look;
  varying vec2 layer;
  varying vec3 p,n,eye,aux;
  float bell(vec2 q,vec2 radius) {q/=radius;return exp(-dot(q,q));}
  float light(vec3 a,vec3 b){return max(.0,dot(a,b));}
  // Four unlit normal tiles are stored in one atlas. Preserve the gradients
  // across each repeat so neighbouring quadrants remain independent.
  vec2 weave(vec2 uv,vec2 tile){
    return textureGrad(fabric,tile*.5+.004+.492*fract(uv),.492*dFdx(uv),.492*dFdy(uv)).rg*2.-1.;
  }
  ${WARDROBE}
  ${apparitions}
  void main(){
    vec3 N=normalize(n), V=normalize(eye);
    if(dot(N,V)<0.) N=-N;
    vec3 geometric=N;
    bool cloth=layer.x>4.5 && layer.x<6.5;
    ${WEAR_NORMAL}
    // Derive the two tangent directions from the native UVs. The exported
    // UE normal's green component is inverted for the OpenGL coordinate frame.
    float cavity=.16;
    if(layer.x>.5 && layer.x<2.5) {
      vec3 raw=layer.x<1.5 ? texture2D(skinDetail,aux.xy*vec2(preset==9.?.4:.666667,1.),-.53).rgb :
        texture2D(bodyMap,vec2(.5+.5*aux.x,aux.y),-.49).rgb;
      vec2 bump=(raw.rg-.5)*vec2(2.,-2.);
      vec3 px=-dFdx(eye), py=-dFdy(eye);
      vec2 ux=dFdx(aux.xy), uy=dFdy(aux.xy);
      vec3 a=cross(py,N), b=cross(N,px);
      vec3 T=a*ux.x+b*uy.x, B=a*ux.y+b*uy.y;
      float unit=inversesqrt(max(1.e-17,max(dot(T,T),dot(B,B))));
      N=normalize(N+(T*bump.x+B*bump.y)*unit*(layer.x<1.5 ? 1.02 : .81));
      cavity=raw.b;
    }
    vec3 L=normalize(vec3(.078*carEnd,1.,.46*carEnd));
    vec3 H=normalize(L+V);
    float key=light(N,L), wrap=max(.0,.31+.69*dot(N,L));
    float rim=pow(max(.0,1.-light(N,V)),3.);
    float edge=light(N,normalize(vec3(-.41*carEnd,.57,-.54*carEnd)));
    float hot=light(N,H);
    vec3 noise=texture2D(grain,p.xy*vec2(4.,3.)+p.z*.79).rgb-.5;
    vec3 micro=texture2D(grain,p.xy*vec2(17.,12.)-p.z*2.1).rgb-.5;
    bool guide=human>.5;
    float id=layer.x, x=abs(p.x), y=p.y, z=p.z;
    vec2 face=vec2(x,y-(guide?1.621:1.653));
    float orbit=bell(face-vec2(.034,-.004),vec2(.023,.014));
    vec3 c;
    if(id>12.5){
      // The incisor edges sit in front of the lower teeth. Occlusion and a
      // small transmission term keep them separate even in low light.
      float enamel=smoothstep(.086,.112,z);
      float recess=smoothstep(.42,1.,dot(N,V));
      float lateral=1.-smoothstep(.012,.034,x);
      c=mix(vec3(.031,.009,.007),vec3(.78,.72,.61),enamel);
      c*=(.37+.63*recess)*(.39+.42*lateral+.19*key);
      c+=.07*pow(hot,45.);
      c*=guide ? vec3(.64,.62,.60) : vec3(.36,.42,.43);
      c*=.75+.25*smoothstep(.095,.114,z);
    } else if(id>11.5) {
      if(look.w>.83 || p.x>0. && wink>.83) discard;
      // Each iris is set behind the corneal surface. Converge the gaze
      // slightly toward the front of the aisle. The catchlight tracks the
      // reflected ceiling strip as the player walks past.
      vec2 centre=vec2(.502+(guide?.019:-.022)*sign(p.x),.492);
      vec2 eyeUV=aux.xy-centre;
      float r=length(eyeUV);
      float iris=guide ? 1.-smoothstep(.154,.172,r) : 1.-smoothstep(.145,.163,r);
      float pupil=1.-smoothstep(.063,.075,r);
      vec2 irisUV=clamp(eyeUV*2.74+.5,.01,.99);
      vec2 tile=vec2(preset==9.?.2:.333333,.5);
      vec3 brown=pow(texture2D(skinDetail,irisUV*tile+vec2(tile.x*2.,0.)).rgb,vec3(2.2));
      vec3 sphere=pow(texture2D(skinDetail,aux.xy*tile+vec2(tile.x*2.,.5)).rgb,vec3(2.2));
      if(preset==9.){
        float amber=.26+.74*smoothstep(.026,.14,brown.r);
        brown=mix(vec3(.056,.024,.011),vec3(.13,.056,.017),amber)*
          (.46+2.4*brown.r);
      }
      float eyelid=1.-.75*smoothstep(-.015,.112,eyeUV.y);
      float tear=.20*pow(smoothstep(.165,.35,r),2.);
      sphere*=mix(vec3(.89,.90,.92),vec3(1.,.65,.55),tear);
      float ring=1.-smoothstep(.106,.152,r);
      sphere*=.47+.47*key;
      c=mix(sphere,brown*(.19+.84*ring),iris);
      c=mix(c,vec3(.002,.001,.001),pupil);
      c*=eyelid*(guide?.66:.20);
      vec3 refl=reflect(-V,N);
      float strip=bell(refl.xy-vec2(.10*carEnd,.81),vec2(.39,.075)+.12*fwidth(refl.xy));
      float shine=bell(eyeUV-vec2(.035,.045),vec2(.033,.014)+.23*min(fwidth(eyeUV),vec2(.07)));
      c+=vec3(.80,.91,1.)*(shine*.43+.26*strip+.074*pow(hot,91.));
    } else if(id>10.5){
      if(texture2D(lashes,aux.xy,-.4).r<(guide?.39:.32)) discard;
      c=vec3(.007,.005,.004)*(.52+.59*key);
      if(guide)c+=vec3(.072,.031,.018)*(1.-smoothstep(-.008,-.003,face.y));
    } else if(id>9.5){
      float value=preset==9. ? texture2D(skinDetail,aux.xy*vec2(.4,1.)+vec2(.6,0.),-.87).r :
        texture2D(brows,aux.xy,-1.3).r;
      if(value<.091) discard;
      c=vec3(.020,.011,.008)*(.57+.42*key)*(1.70-.7*value);
      if(preset==9. && guide)c+=vec3(.022,.012,.006)*(1.-smoothstep(.011,.026,x));
    } else if(id<2.5){
      // Match the native UE head chart with the calibrated body swatch.
      bool skin=id<1.5;
      vec3 base=skin ? texture2D(skinMap,aux.xy,-.45).rgb :
        texture2D(bodyMap,aux.xy*vec2(.5,1.),-.47).rgb;
      if(!skin && preset<.5) {
        vec3 shift=(base-vec3(.432,.413,.418))*5.9;
        base=(vec3(85.55,33.32,18.68)+vec3(16.2,8.04,5.74)*shift)/255.;
      }
      float ao=skin ? layer.y : .16+.84*aux.z;
      float lips=skin ? bell((aux.xy-vec2(.5,.416)),vec2(.077,.036)) : 0.;
      float cheeks=bell(face-vec2(.041,-.032),vec2(.019,.015));
      float hairShadow=1.-.48*smoothstep(.047,.081,x)*smoothstep(1.40,1.52,y);
      float arch=.016+.003*sin(94.*x-1.9)-.001*smoothstep(.046,.058,x);
      float brow=bell(vec2(face.x-.035,face.y-arch),vec2(.021,.0039));
      base*=1.-.86*brow;
      base*=1.+clamp((cavity-.20)*.65,-.13,.17);
      float exposed=skin ? aux.z : ao;
      if(guide){
        base*=vec3(1.24,1.31,1.35);
        if(skin) {
          ao=.33+.67*ao;
          ao=mix(ao,1.,.38*orbit);
          // A warm wash above the lid, rose on the cheeks and lip stain.
          float lid=bell(face-vec2(.037,.006),vec2(.016,.005));
          float blush=bell(face-vec2(.043,-.025),vec2(.023,.014));
          float highlight=bell(face-vec2(.030,-.013),vec2(.020,.007));
          base=mix(base,vec3(.46,.192,.108),.066*exposed*(1.-brow));
          base+=vec3(.057,.002,.013)*blush+vec3(.022,.009,.005)*cheeks;
          base+=vec3(.032,.016,.013)*orbit+vec3(.043,.022,.013)*highlight;
          base*=1.-lid*vec3(.23,.43,.38);
          if(preset==9.){
            // Follow the upper lid into the small wing at the outer corner.
            float offset=face.x-.034;
            float top=.0038+.103*offset-18.*offset*offset;
            float liner=bell(vec2(offset,face.y-top),vec2(.016,.00135));
            base=mix(base,vec3(.044,.021,.012),.48*liner);
          }
          if(wink>0. && p.x>0.){
            float dx=(p.x-.0346)*1000.;
            float seam=-2.38+.083*dx+.008*dx*dx;
            base*=1.-.87*wink*bell(vec2(dx,face.y*1000.-seam),vec2(12.7,.94));
          }
        }
        base=mix(base,vec3(.26,.037,.048),.82*lips);
        if(preset==9.)base=mix(base,vec3(.301,.08,.068),.24*lips);
      } else {
        // Keep the native skin variation under a cold, desaturated cast.
        float pale=dot(base,vec3(.23,.67,.10));
        vec2 offset=vec2(x-.034,face.y+.004);
        float sockets=bell(offset,vec2(.025,.019));
        float streak=bell(offset-vec2(.002,-.020),vec2(.015,.027));
        float drip=.5+.5*cos(632.*x+noise.r+sin(y*62.)+p.x*68.);
        base=mix(base*vec3(.9,1.,1.14),vec3(.80,.96,.99)*(.039+1.20*pale),.72);
        base*=1.-.84*min(1.,sockets*(1.09+.18*noise.r)+streak*(.31+.34*drip));
        base*=1.-.66*lips;
        base*=.93+.17*noise.r+.06*micro.g;
      }
      // Red light travels further through skin than blue light. Broaden
      // the diffuse falloff over the cheeks, bridge of the nose and ears.
      float broad=dot(geometric,L);
      vec3 diffuse=max(vec3(.0),(broad+vec3(.64,.46,.35))/vec3(1.64,1.46,1.35));
      diffuse=mix(diffuse,vec3(wrap),.48);
      vec3 direct=vec3(.94,1.,1.01)*diffuse*(.40+.60*exposed);
      vec3 ambient=vec3(.21,.24,.26)*(.96+.29*edge);
      c=base*(ambient+direct*.88);
      // Oil highlights and a wider soft lobe from the fluorescent housing.
      float spec=pow(hot,23.)*.041+pow(hot,103.)*(.074+.057*lips);
      if(!skin) spec*=.43;
      spec*=.56+1.2*max(.0,cavity)+.70*lips;
      c+=vec3(.94,1.,1.02)*spec*exposed;
      c*=pow(max(.025,ao),guide?.87:1.13);
      if(skin){
        vec3 neck=c*vec3(.728,.684,.727);
        c*=hairShadow;
        c*=mix(.58,1.,smoothstep(-.132,-.078,face.y));
        c*=mix(.69,1.,1.-smoothstep(.032,.07,x));
        c*=.83+.17*smoothstep(-.149,-.128,face.y);
        if(guide)c=mix(neck,c,smoothstep(1.425,1.512,y));
        // Darken the scalp inside the cards while preserving the visible
        // rim of the ear and fading out beneath the hairline.
        float scalp=smoothstep(.062,.075,face.y)+smoothstep(.02,.054,face.y)*(1.-smoothstep(.0,.032,z));
        c=mix(c,vec3(.014,.008,.006),min(1.,scalp));
      } else {
        c*=guide ? vec3(.676,.701,.745) : vec3(.75);
        c*=.72+.28*smoothstep(.11,.83,y);
      }
      c+=vec3(.017,.013,.012)*rim*ao*smoothstep(-.114,-.047,face.y);
      if(guide && preset>.5 && y<1.457 && y>1.30 && x<.095 && z>.054){
        // The head and torso have separate UDIM seams on the clavicle.
        // Cross-fade their colour using the native upper chest UV border.
        float seam=1.373+1.86*p.x*p.x;
        float collar=(1.-smoothstep(.006,.065,abs(y-seam)))*(1.-smoothstep(.042,.085,x));
        vec3 joint=texture2D(skinMap,vec2(.5+1.48*p.x,.015+max(.0,y-seam))).rgb;
        vec3 matched=joint*(ambient+vec3(.95,1.,1.01)*diffuse*.68)*vec3(.94,.908,.974);
        matched*=1.-.39*smoothstep(.0,.043,x);
        c=mix(c,matched,collar);
      }
    } else if(id<4.5 || id>7.5){
      bool card=id>8.5, lock=id>3.5 && id<4.5;
      float cover=card ? texture2D(coverage,aux.xy,-.48).r : 1.;
      if(card && cover<.18) discard;
      float angle=atan(p.x,p.z-.02);
      float strand=angle+.073*sin(17.*y+angle*3.)+.016*cos(27.*y-angle*6.);
      float fiber=.48+.23*sin(81.*strand)+.17*sin(133.*strand)+.12*cos(253.*strand);
      if(!card && !lock){
        float aperture=.072+.005*smoothstep(1.46,1.553,y);
        aperture*=1.-smoothstep(1.69,1.759,y);
        aperture+=.0045*sin(y*31.+z*17.)+.0022*sin(y*49.+x*65.);
        if(y<1.012+.139*fiber || (layer.y>.0 && (x<aperture || y<1.538)) ||
            (preset>.5 && (layer.y>-.26 || y>1.641)))discard;
      }
      vec3 hair=guide?vec3(.033,.019,.013):vec3(.009,.013,.017);
      vec3 tint=guide?vec3(.65,.57,.48):vec3(.51,.73,.85);
      if(guide){
        if(preset==2.) hair=vec3(.013,.009,.007);
        if(preset==3.) hair=vec3(.132,.052,.025);
        if(preset==4.) hair=vec3(.021,.012,.009);
        if(preset==5.) hair=vec3(.018,.015,.014);
        if(preset==6.) hair=vec3(.087,.041,.022);
        if(preset==9.) hair=vec3(.023,.013,.009);
      }
      // Follow the longitudinal axis of each real hair card, including
      // the curl at the nape and the parting at the crown.
      vec3 axis=vec3(.09*cos(22.*y+angle),1.,.09*sin(y*27.+angle));
      vec3 along=dFdx(eye)*dFdy(aux.x)-dFdy(eye)*dFdx(aux.x);
      if((card || lock) && dot(along,along)>1.e-17) axis=normalize(along);
      if(axis.y<0.) axis=-axis;
      float line=dot(axis,H)-.085;
      float gloss=exp(-line*line*73.)+.48*exp(-pow(abs(line+.18),2.)*44.);
      float scatter=.42+.58*fiber;
      c=hair*(.42+.75*key+.32*edge)*scatter;
      c+=tint*(.021*rim+.054*gloss+.039*pow(hot,31.)+.027*edge)*fiber;
      if(card) {
        float k=.42+.58*cover;
        c=k*(hair*(.52+.53*key)+tint*(.016*rim+.043*gloss+.023*pow(hot,22.)+.012*edge));
        if(guide)c+=k*vec3(.86,.56,.36)*(.016*gloss+.008*fiber+.003);
        if(guide && preset==9.)c*=.89+.24*fiber-.17*gloss;
      }
      if(lock) {
        float f=.52+.22*sin(aux.x*14.+aux.z*7.+2.*aux.y)+.22*sin(aux.x*39.+aux.z*13.);
        if(abs(aux.x)>.92+.071*sin(45.*aux.y+aux.z*14.))discard;
        float wet=guide?.32:.74;
        c=hair*(.32+.67*f)+tint*(.006+.034*gloss+.058*pow(hot,18.)+.024*rim)*wet*(.12+.81*f);
        c+=tint*(guide?.018:.025)*f*aux.z;
        float wave=sin(24.*p.y+aux.z*3.8+angle*1.91);
        c*=.74+.42*wave;
        c+=tint*wet*pow(abs(wave),4.)*f*.037;
        if(aux.z<.03)c*=.34;
      }
    } else {
      ${WEAR_COLOR}
    }
    c*=.37+.63*smoothstep(.0,.131,y);
    if(guide) {
      c*=vec3(.78,.845,.83);
    }
    ${shadeGhost}
    gl_FragColor=vec4(c,1.);
  }`

let visitor,guide,assets
export async function preparePresence(small,signal) {
  if(assets || !globalThis.document?.createElement) return
  if(new URLSearchParams(globalThis.location?.search).get('cast')!=='creator'){
    const loaded=await loadHooded(small,signal)
    signal?.throwIfAborted()
    assets=loaded
    return
  }
  const {bytes,tex}=sceneFiles(signal)
  const [skinMap,bodyMap,skinDetail,brows,lashes,fabric,wardrobe,pack]=await Promise.all([
    tex('visitor-skin.webp',{aniso:8}),
    tex('visitor-body.webp',{aniso:8,data:true}),
    tex('visitor-detail.webp',{aniso:8,data:true}),
    tex('Eyebrows_M_Natural_CardsAtlas_Attribute.webp',{aniso:4,data:true}),
    tex('LashF_CardsAtlas_Attribute.webp',{aniso:4,data:true}),
    tex('visitor-weave.webp',{aniso:4,data:true}),
    tex('visitor-cloth.webp',{data:true,aniso:8}),
    bytes('visitor.bin').then(unpack)
  ])
  signal?.throwIfAborted()
  assets={skinMap,skinDetail,bodyMap,brows,lashes,fabric,wardrobe,...pack}
}

export function hidePresence() {
  if(visitor) visitor.visible=false
  if(guide) guide.visible=false
}

function build(n,kind){
  const {coverage,poses,skinMap,skinDetail,bodyMap,brows,lashes,fabric,wardrobe}=assets
  const actor=assets.materials ? hoodedActor(n,assets,kind) : new Mesh(poses[kind],new ShaderMaterial({
    vertexShader,fragmentShader,side:DoubleSide,
    uniforms:{...ghostUniforms,...performanceUniforms,human:{value:kind},carEnd:{value:1},skinMap:{value:skinMap},skinDetail:{value:skinDetail},bodyMap:{value:bodyMap},grain:{value:n.ctx.noise},
      wink:{value:0},preset:{value:poses[kind].userData.preset},
      coverage:{value:coverage},wardrobe:{value:wardrobe},fabric:{value:fabric},brows:{value:brows},lashes:{value:lashes}}
  }))
  actor.name=kind ? 'Guide in the aisle' : 'Visitor in the aisle'
  actor.layers.enable(3)
  return actor
}

// Prepare the materials and geometry before the initial offscreen draw.
export function warmPresence(n,group=n.scene) {
  if(!assets||!n.scene)return
  visitor??=build(n,0)
  guide??=build(n,1)
  hidePresence()
  group.add(visitor,guide)
}

export function posePresence(n,a) {
  if(!assets || !n.scene) return
  const body=a.guide ? (guide??=build(n,1)) : (visitor??=build(n,0))
  hidePresence()
  if(body.parent!==n.scene) n.scene.add(body)
  ghostTime(n)
  body.visible=true
  a.act=body.userData.act
  if(!assets.materials) {
    body.material.uniforms.carEnd.value=a.dir
    body.material.uniforms.wink.value=a.guide ? MathUtils.clamp(n.gift?.wink||0,0,1) : 0
  }
  body.position.set(a.side,0,a.z)
  body.rotation.y=(a.dir>0?0:Math.PI)+.73
  body.userData.light?.()
  return body
}

