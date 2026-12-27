import * as T from 'three'

// A world-space Gaussian layer over the platforms. Every primitive has a
// centre, one long axis in metres, a radius and premultiplied radiance; its
// covariance is projected in camera space. It carries
// what surfaces cannot: the bloom of damp air round a tube, haze under the
// lamps, leaves behind the fences, insects, dust and water still dripping.
const vertexShader=`
attribute vec3 centre;
attribute vec4 shape,radiance,motion;
attribute float zone;
uniform float travel,uTime,sections;
varying vec2 ellipse;
varying vec4 colour;
varying float outside;
void main(){
  // Three consecutive 20 m cells. The outer one fades before recycling.
  float cell=20.*(floor((cameraPosition.z+travel)/20.)+float(gl_InstanceID%3));
  float k=abs(cell)<1.?0.:sections>2.5&&abs(cell)>41.?2.:1.;
  vec3 local=centre,axis=shape.xyz;
  float show=1.,t=uTime*motion.z+motion.y;
  if(motion.x>2.5){             // a falling drop, then the crown it leaves
    float q=fract(t),fall=min(1.,q*6.);
    local.y=mix(centre.y,-.02,fall*fall);
    axis=vec3(0.,.02+.10*fall,0.);
    show=q<.1667?1.:0.;
    if(q>=.1667&&q<.21){local.y=.0;axis=vec3(.05,0.,0.)*(q-.16)*30.;show=.6;}
  } else if(motion.x>1.5){      // an insect that cannot leave the lamp
    local+=motion.w*vec3(sin(t*2.7)+.5*sin(t*6.1+1.),.6*sin(t*3.9+2.),1.3*cos(t*2.1)+.5*sin(t*7.3));
    axis=motion.w*.10*vec3(cos(t*2.7),.6*cos(t*3.9),sin(t*2.1));
    show=.55;
  } else if(motion.x>.5){       // drifting dust, and leaves in a light wind
    local+=motion.w*vec3(sin(t),.5*sin(t*.73+1.3),cos(t*.61));
  }
  vec3 world=local+vec3(0.,0.,cell-travel);
  vec3 v=(viewMatrix*vec4(world,1.)).xyz;
  float dz=abs(cameraPosition.z-world.z);
  // The perspective derivative below grows as 1/depth². As an offscreen
  // tube passes the eye, its projected tail used to span the entire train.
  // Fade the centre through a guard band before evaluating that derivative.
  vec2 focal=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  float depth=-v.z;
  vec2 edge=abs(v.xy)*focal;
  float offscreen=max(edge.x,edge.y);
  if(cell<-90.||cell>90.||depth<=.09||offscreen>=1.4*depth||dz>=19.98||show<.01||(zone>=0.&&abs(zone-k)>.5)){
    gl_Position=vec4(3.,3.,3.,1.);
    return;
  }
  show*=1.-smoothstep(1.04,1.4,offscreen/depth);
  vec3 a=mat3(viewMatrix)*axis;
  // A linearised ellipse is only valid while its depth extent is small
  // relative to its distance. Let nearby lamps fade into their actual mesh.
  float spread=length(vec2(shape.w,a.z));
  show*=smoothstep(1.4*spread,2.9*spread,depth);
  vec3 dx=vec3(1.,0.,-v.x/v.z)*projectionMatrix[0][0]/(-v.z);
  vec3 dy=vec3(0.,1.,-v.y/v.z)*projectionMatrix[1][1]/(-v.z);
  vec2 s=vec2(dot(dx,a),dot(dy,a));
  float r2=shape.w*shape.w;
  float l00=sqrt(max(1.e-12,r2*dot(dx,dx)+s.x*s.x));
  float l10=(r2*dot(dx,dy)+s.x*s.y)/l00;
  float l11=sqrt(max(1.e-12,r2*dot(dy,dy)+s.y*s.y-l10*l10));
  ellipse=position.xy*2.9;
  gl_Position=projectionMatrix*vec4(v,1.);
  vec2 offset=vec2(l00*ellipse.x,l10*ellipse.x+l11*ellipse.y)*gl_Position.w;
  gl_Position.xy+=offset;
  // At the projected depth, clip the entire footprint to its platform
  // side. Even very wide mist cannot be painted over a passenger or wall.
  float x=world.x+dot(viewMatrix[0].xy,offset/focal);
  outside=sign(world.x)*x-1.50;
  // Large soft bodies fade as the eye passes through them.
  float body=smoothstep(.12,.65+1.6*shape.w,-v.z);
  colour=radiance*show*(1.-smoothstep(13.,19.98,dz))*body;
}`
const fragmentShader=`
varying vec2 ellipse;
varying vec4 colour;
varying float outside;
void main(){
  float d=dot(ellipse,ellipse);
  if(d>8.41)discard;
  gl_FragColor=colour*((exp(-.5*d)-.01492)*1.01515*smoothstep(0.,.12,outside));
}`
const TINT={tube:[.90,.97,1.],tubeg:[.70,1.,.80],tubew:[1.,.86,.62],dome:[1.,.93,.80]}

export function platformSplats(i,names,lights,travel,time,small) {
  const centre=[],shape=[],radiance=[],zones=[],motion=[]
  const add=(p,a,w,c,alpha=0,zone=-1,m=[0,0,0,0])=>{
    centre.push(...p);shape.push(...a,w);radiance.push(...c,alpha);zones.push(zone);motion.push(...m)
  }
  let seed=815+i*917
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const spread=()=>random()-.5
  const x=(side,depth)=>side>0?1.62+depth:-5.62-depth

  /** One leafy bough: dark heart, mid tones, then lit leaves in front. */
  function bough(px,py,pz,r,side,leaves,zone,light=1,warm=0) {
    add([px,py-.1*r,pz],[0,.35*r,.4*r],.55*r,[.004,.009,.005],.86,zone)
    for(let j=0;j<leaves;j++) {
      const a=random()*6.283,b=Math.sqrt(random()),X=px-side*r*(.2+.7*random()),Y=py+Math.sin(a)*b*r*.95,Z=pz+Math.cos(a)*b*r*1.15
      const up=.35+.65*Math.max(0,.5+.5*Math.sin(a)*b),l=light*up*(.4+.9*random()),h=random()
      if(j%3===0) add([X+side*.08,Y,Z],[0,.12*spread(),.16*spread()],.075,[.010*l,.026*l,.010*l],.74,zone)
      const o=.70+.28*random(),g=.052*l*o
      add([X,Y,Z],[.05*spread(),.075*spread()-.02,.10*spread()],.007+.009*random(),
        [g*(.42+.5*h+warm),g*(1.-.25*warm),g*(.26+.22*h)],o,zone,[1,random()*6.28,.5+.5*random(),.012])
    }
  }
  function hedge(side,depth,height,count,zone=-1,light=1,warm=0,wide=.7) {
    const list=[]
    for(let j=0;j<count;j++) list.push([depth+random()*wide,height*(.22+.72*random()),-20*(j+.15+.7*random())/count])
    for(const [d,y,z] of list.sort((a,b)=>b[0]-a[0])) bough(x(side,d),y,z,.42+.25*random(),side,small?12:46,zone,light,warm)
  }
  if(i===0) {hedge(1,8.75,2.3,11,-1,.55,.35);hedge(-1,8.75,2.3,9,-1,.55,.35)}
  if(i===1) hedge(1,6.35,1.9,15,1,1.1,.05,.9)
  if(i===2) {hedge(1,6.9,3.7,13,1,.8,.12);hedge(-1,6.9,3.7,15,-1,.8,.12)}
  if(i===3) hedge(1,6.05,1.9,17,-1,1.,.1,1.)
  if(i===4) {
    hedge(1,6.2,1.25,13,-1,.85,.25,1.5)
    // What is left of the potted plants.
    for(const [zone,list] of [[0,[8.6,17.2]],[1,[3.4,14.8]]]) for(const along of list)
      for(let j=0;j<(small?26:120);j++) {
        const a=random()*6.283,h=.25+.75*random(),r=.34*h*h*(.5+.9*random()),l=.12+.34*random()
        add([x(1,4.95)+Math.cos(a)*r,.42+h*.86-r*.2,-along+Math.sin(a)*r],[.048*Math.cos(a),.03*spread()-.03,.048*Math.sin(a)],.0062,
          [.066*l,.082*l,.030*l],.95,zone,[1,random()*6.28,.7,.006])
      }
  }

  names.forEach((name,zone)=>{
    lights[zone].forEach((q,j)=>{
      const [X,Y,Z,half,along,kind]=q,c=TINT[kind]||TINT.tube
      const glow=(k,w,a,down,power)=>add([X,Y-down,Z],a,w,c.map(v=>v*power*k),0,zone)
      if(kind==='dome') {
        glow(1,.085,[0,0,0],.03,.55)
        glow(1,.34,[0,-.12,0],.10,.085)
        if(!small) glow(1,1.05,[0,-.75,0],.95,.0085)
      } else {
        const axis=along?[0,0,half*.62]:[half*.62,0,0]
        glow(1,.045,axis,.004,.48)
        glow(1,.20,axis,.03,.072)
        if(!small) glow(1,.95,axis.map((v,k)=>k===1?-.55:v),.62,.0050)
      }
      if(Y<5 && j%3===0) for(let n=0;n<(small?3:9);n++)
        add([X+.3*spread(),Y-.12-.22*random(),Z+.5*spread()],[0,0,0],.0045+.002*random(),[.42,.40,.34],.25,zone,[2,random()*60,.55+.5*random(),.10+.16*random()])
    })
  })
  // Street lamps burn sodium into the mist.
  const street=[[[1,14.3,3,-.6],[1,14.3,13,-.6],[-1,14.3,3,-.6],[-1,14.3,13,-.6]],[],[[1,11.8,4,-.6],[1,11.8,14,-.6],[-1,11.8,9,-.6]],[[1,10.6,6,-.6],[1,10.6,16,-.6],[-1,10.6,6,-.6],[-1,10.6,16,-.6]],[[1,12.4,5,-.7]]][i]
  for(const [side,depth,along,base] of street) {
    const p=[x(side,depth-2.55),base+5.88,-along]
    add(p,[.12,0,0],.09,[1.1,.50,.11])
    add(p,[.1,-.1,0],.42,[.17,.070,.014])
    if(!small) add([p[0],p[1]-1.1,p[2]],[0,-1.2,0],1.5,[.013,.0055,.0012])
  }
  // Dust in the light at eye level.
  for(let j=0;j<(small?14:70);j++) {
    const side=random()>.3?1:-1
    add([x(side,.3+4.5*random()),.3+2.5*random(),-20*random()],[0,0,0],.0022+.0016*random(),[.13,.135,.135],.0,-1,[1,random()*6.28,.12+.16*random(),.35])
  }
  // The gutter at Sudimara never stopped leaking.
  if(i===4) for(const side of [1,-1]) for(let j=0;j<(small?6:16);j++) {
    const depth=(side>0?2.9:3.2)+.34*spread(),z=-20*random()
    add([x(side,depth),3.0,z],[0,0,0],.0036,[.34,.36,.38],.12,-1,[3,random(),.16+.35*random(),0])
  }
  if(i===1||i===3) for(let j=0;j<4;j++) add([x(1,.05),3.2,-20*random()],[0,0,0],.0036,[.30,.33,.35],.12,-1,[3,random(),.10+.12*random(),0])

  const geo=new T.InstancedBufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  geo.setIndex([0,1,2,0,2,3])
  for(const [key,data,size] of [['centre',centre,3],['shape',shape,4],['radiance',radiance,4],['motion',motion,4],['zone',zones,1]])
    geo.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(data),size,false,3))
  geo.instanceCount=zones.length*3
  const material=new T.ShaderMaterial({
    uniforms:{travel,uTime:time,sections:{value:names.length}},vertexShader,fragmentShader,
    transparent:true,depthWrite:false,premultipliedAlpha:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor
  })
  const field=new T.Mesh(geo,material)
  field.name='Platform Gaussian splats'
  field.renderOrder=-4
  field.frustumCulled=false
  return field
}
