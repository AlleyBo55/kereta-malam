import * as THREE from 'three'
import { DOORS, DOOR_SLIDE } from './carriage.js'
import { END, PITCH } from './train.js'

// car.bin is a cabin, with one-sided walls. The platform side has its own
// stainless skin. The door leaves slide behind it, inside the wall pockets.
// All dimensions in metres, matching wall_panel() in tools/blender/carriage.py.
const skin = 1.49, leaf = 1.466, half = .65
const silver = 0xc1c3c1, bright = 0xf2f4ef, dark = 0x34383b, rubber = 0x181a1b
const red = 0xd62235, white = 0xf7f5ec

function rounded(z,y,w,h,r) {
  const loop = []
  for (let i=0; i<4; i++) {
    const a = z + (i===0 || i===3 ? 1 : -1)*(w/2-r)
    const b = y + (i<2 ? 1 : -1)*(h/2-r)
    for (let j=0; j<=5; j++) {
      const angle = (i+j/5)*Math.PI/2
      loop.push(new THREE.Vector2(a+r*Math.cos(angle), b+r*Math.sin(angle)))
    }
  }
  return loop
}

function panels() {
  const positions=[], colors=[], directions=[], indices=[]
  const rgb = new THREE.Color()
  let slide = 0
  function face(points, color, triangles=[[0,1,2],[0,2,3]]) {
    const start = directions.length
    rgb.setHex(color)
    for (const point of points) {
      positions.push(...point)
      colors.push(rgb.r,rgb.g,rgb.b)
      directions.push(slide)
    }
    for (const [a,b,c] of triangles) indices.push(start+a,start+b,start+c)
  }
  const strip = (x,z0,z1,y0,y1,c) => face([[x,y0,z0],[x,y1,z0],[x,y1,z1],[x,y0,z1]],c)
  const edge = (x0,x1,z0,z1,y0,y1,c) => face([[x0,y0,z0],[x1,y0,z1],[x1,y1,z1],[x0,y1,z0]],c)
  const lip = (x0,x1,z0,z1,y0,y1,c) => face([[x0,y0,z0],[x1,y1,z0],[x1,y1,z1],[x0,y0,z1]],c)
  // Flush service covers: the folded edges and lock heads ride the same
  // instance and door attribute as the stainless panel behind them.
  function cover(x,z,y,w,h,c) {
    const a=z-w/2,b=z+w/2,l=y-h/2,u=y+h/2
    strip(x,a-.005,b+.005,l-.005,u+.005,dark)
    strip(x+.004,a,b,l,u,c)
    lip(x,x+.004,a,b,u+.005,u,bright)
    lip(x,x+.004,a,b,l-.005,l,0x515654)
    for(const s of [-1,1])edge(x,x+.004,z+s*(w/2+.005),z+s*w/2,l,u,s>0?silver:dark)
  }
  function fastener(x,z,y,r=.009) {
    // Six flats around a recessed socket, with the top face catching sky.
    const p=(i,t)=>[x+.003*(1-t),y+r*t*Math.sin(i*Math.PI/3),z+r*t*Math.cos(i*Math.PI/3)]
    for(let i=0;i<6;i++)
      face([p(i,1),p(i+1,1),p(i+1,.44),p(i,.44)],i<3?bright:0x787975)
    strip(x+.001,z-r*.48,z+r*.48,y-r*.48,y+r*.48,rubber)
  }
  function windowPanel(x,a,b,lo,hi,z,y,w,h,r) {
    const outline = [[a,lo],[a,hi],[b,hi],[b,lo]].map(p=>new THREE.Vector2(...p))
    const opening = rounded(z,y,w,h,r)
    const triangles = THREE.ShapeUtils.triangulateShape(outline,[opening])
    face([...outline,...opening].map(p=>[x,p.y,p.x]), slide ? 0xb2b5b4 : silver, triangles)
    // Recess the glazing. The actual glass and the interior view come from car.bin.
    let last = opening.map(p=>[x,p.y,p.x])
    for (const [inset,depth,c] of [
      [.006,x+.004,slide ? dark : bright],
      [.021,x+.005,slide ? rubber : 0x898f90],
      [.029,x+.001,rubber],
      [.029,slide ? 1.456 : 1.427,dark]
    ]) {
      const ring=rounded(z,y,w-2*inset,h-2*inset,r-inset).map(p=>[depth,p.y,p.x])
      for (let i=0; i<ring.length; i++) {
        const j=(i+1)%ring.length
        face([last[i],last[j],ring[j],ring[i]],c)
      }
      last=ring
    }
    // Red band, white borders and dark lower rule continue over the moving leaves.
    for (const [low,high,c] of [[.49,.533,dark],[.533,.594,white],[.594,.769,red],[.769,.793,white]])
      strip(x+.001,a,b,low,high,c)
  }

  let start = -END
  for (let i=0; i<=DOORS.length; i++) {
    const end = i===DOORS.length ? END : DOORS[i]-half
    const outer = !i || i===DOORS.length
    windowPanel(skin,start,end,0,1.9, outer ? (i ? 8.76 : -8.76) : (start+end)/2,1.355,outer ? .98 : 2.04,.87,.05)
    for (const h of [.095,.29,.475]) {
      lip(skin,skin+.009,start+.04,end-.04,h+.009,h,bright)
      lip(skin,skin+.009,start+.04,end-.04,h-.009,h,dark)
    }
    if (i<DOORS.length) start=DOORS[i]+half
  }
  strip(skin,-END,END,1.90,2.31,silver)
  strip(skin+.001,-END,END,2.045,2.18,red)
  lip(skin,skin+.007,-END,END,2.026,2.02,bright)
  lip(skin,skin+.007,-END,END,2.014,2.02,dark)
  lip(skin,1.24,-END,END,2.31,2.48,0x939799)
  strip(skin,-END,END,-.15,0,0x86898a)
  strip(1.41,-END,END,-.69,-.15,dark)
  // The interior end walls are one-sided. Return the platform skin around
  // both ends, leaving the 84 cm passage and Train.gangway's tread clear.
  // Each car owns half of the joint, pivoting about the existing train joint.
  for (const sign of [-1,1]) {
    const join=PITCH/2-END
    const z=d=>sign*(END+d)
    const rib=(x0,x1,d0,d1,lo,hi,c)=>edge(x0,x1,z(d0),z(d1),lo,hi,c)
    const panel=(x,d0,d1,lo,hi,c)=>strip(x,z(d0),z(d1),lo,hi,c)
    // Folded stainless corner, end wall, hollow above the gangway and sill.
    rib(skin,1.474,0,.021,-.15,2.31,0xabb2b4)
    rib(1.474,1.451,.021,.032,-.15,2.31,0x7f898c)
    rib(.46,1.451,.032,.032,-.15,2.31,0x747b7e)
    rib(-1.24,.46,.032,.032,1.97,2.31,0x777d7e)
    face([[-1.24,2.31,z(.032)],[1.474,2.31,z(.032)],[1.24,2.48,z(0)],[-1.24,2.48,z(0)]],0x606669)
    face([[skin,2.31,z(0)],[1.474,2.31,z(.021)],[1.474,2.31,z(.032)],[1.24,2.48,z(0)]],0x878b8a)
    face([[1.474,2.31,z(.021)],[1.451,2.31,z(.032)],[1.474,2.31,z(.032)]],0x606669,[[0,1,2]])
    rib(-1.24,1.41,.032,.032,-.69,-.15,0x393f42)
    rib(-.46,.46,.032,.032,-.15,0,dark)
    for (const x of [.685,1.19,1.39]) {
      rib(x,x+.012,.032,.05,0,2.305,0x474d50)
      rib(x+.012,x+.037,.05,.05,0,2.305,0xaeb3b2)
      rib(x+.037,x+.048,.05,.032,0,2.305,0x53575a)
    }
    // Protective weather folds outside the existing gangway lining.
    panel(.566,.032,join+.021,-.11,2.065,0x24272a)
    for(let i=0;i<4;i++) {
      const step=(join-.06)/4, a=.06+i*step
      rib(.568,.626,a,a+step*.44,-.095,2.045,0x383c3d)
      panel(.626,a+step*.44,a+step*.59,-.095,2.045,0x636869)
      rib(.626,.568,a+step*.59,a+step,-.095,2.045,0x212327)
    }
    panel(.641,.034,.067,-.105,2.075,0x838584)
    panel(.636,join-.012,join+.008,-.095,2.055,0x373b3e)
    // Two separate anti-fall guards rise from the sill. Rounded outer
    // edges catch the platform light while the recess behind stays dark.
    const tip=join-.049
    rib(1.33,1.397,.033,.078,.15,1.32,0x646a6a)
    panel(1.397,.078,.096,.15,1.32,0xb7b9b4)
    panel(1.395,.096,tip-.012,.16,1.31,0xd6d6c8)
    rib(1.395,1.383,tip-.012,tip,.16,1.31,0xa1a399)
    panel(1.367,.082,tip,.16,1.31,0x7c817d)
    rib(1.383,1.367,tip,tip,.16,1.31,0x5a5e5b)
    lip(1.367,1.395,z(.078),z(tip),1.315,1.315,bright)
    for (const h of [.21,.68,1.24]) {
      panel(1.4,.08,.098,h-.009,h+.009,0x4c5050)
    }
    // Coupler and two flexible jumper loops below the floor. All of these
    // surfaces are batched with the body and have zero door displacement.
    panel(.44,.03,join+.01,-.48,-.21,dark)
    for(const x of [1.05,1.22]) {
      const sag=x===1.05?.51:.42
      panel(x+.014,.034,.087,-.235,-.126,0x797d7d)
      const path=k=>[x,-.19-sag*Math.sin(k*Math.PI/16),z(.061+(join-.061)*k/8)]
      for(let k=0;k<8;k++) {
        const a=path(k),b=path(k+1)
        const dz=b[2]-a[2],dy=b[1]-a[1],scale=.022/Math.hypot(dz,dy)
        const p=([u,v,w],s)=>[u,v+s*dz*scale,w-s*dy*scale]
        face([p(a,-1),p(a,1),p(b,1),p(b,-1)],0x333639)
      }
    }
  }
  for (const z of DOORS) {
    lip(1.44,skin,z-half,z+half,.004,.004,0x929691)
    for(const x of [1.47,1.482]){
      lip(x-.004,x,z-half,z+half,.005,.008,bright)
      lip(x,x+.004,z-half,z+half,.008,.005,0x434541)
    }
    strip(skin,z-half,z+half,0,.016,dark)
    lip(1.44,skin,z-half,z+half,1.9,1.9,rubber)
    // The rain deflector projects past both channels and ends in a drip fold.
    lip(skin,1.516,z-.698,z+.698,1.936,1.926,bright)
    strip(1.516,z-.698,z+.698,1.905,1.926,0xc9cccc)
    lip(skin,1.516,z-.698,z+.698,1.905,1.905,dark)
    for(const t of [-.665,-.34,.34,.665])fastener(1.517,z+t,1.915,.007)
    // Flush isolation hatch on one side of each door pocket. Set the
    // recessed pull behind the small overhang, outside the passenger path.
    cover(skin+.002,z+.842,1.283,.148,.187,0xaeb2b1)
    strip(skin+.007,z+.796,z+.888,1.24,1.313,0x393e40)
    lip(skin+.007,skin+.019,z+.798,z+.886,1.31,1.298,0x9b3532)
    strip(skin+.019,z+.798,z+.886,1.279,1.298,0xc14939)
    for(const t of [-.056,.056])for(const h of [1.209,1.357])
      fastener(skin+.007,z+.842+t,h,.007)
    for (const side of [-1,1]) {
      const jamb = z+side*half, rail = jamb+side*.052
      edge(1.445,skin,jamb,jamb,.004,1.9,dark)
      strip(skin+.003,jamb,jamb+side*.023,.004,1.90,bright)
      edge(skin+.003,skin,jamb+side*.023,jamb+side*.030,.004,1.90,0x696f70)
      // Channel stop and window drainage slits.
      cover(skin+.004,jamb+side*.012,1.84,.022,.082,0x777d7d)
      for(const h of [.20,.82,1.33,1.84])fastener(skin+.009,jamb+side*.012,h,.008)
      for(const t of [.12,.20])strip(skin+.002,jamb+side*t,jamb+side*(t+.047),.889,.898,dark)
      // Short handrail and its return brackets, just clear of the red stripe.
      for (const h of [.08,.79]) lip(skin,1.54,rail-.009,rail+.009,h,h,bright)
      strip(1.54,rail-.009,rail+.009,.08,.79,0x787d7d)
      strip(1.542,rail-.005,rail+.001,.08,.79,bright)
      slide = side
      windowPanel(leaf,Math.min(z,jamb),Math.max(z,jamb),.012,1.904,z+side*half/2,1.27,.36,.88,.15)
      strip(leaf+.002,z,z+side*.014,.012,1.904,rubber)
      strip(leaf+.002,z+side*.014,z+side*.019,.012,1.904,bright)
      edge(1.441,leaf+.002,z,z,.012,1.9,dark)
      // Reinforced leading edge and the accessible spindle below the hanger.
      edge(leaf+.002,leaf+.005,z+side*.021,z+side*.027,.015,1.898,0x737674)
      strip(leaf+.005,z+side*.027,z+side*.035,.015,1.898,0xd4d7d5)
      fastener(leaf+.002,z+side*.082,1.787,.016)
      fastener(leaf+.002,z+side*.575,1.787)
      slide = 0
    }
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  g.setAttribute('aLeaf',new THREE.Int8BufferAttribute(directions,1))
  g.setIndex(indices)
  return g
}

export function platformSide(scene,train,doors,steel,ctx) {
  const m = new THREE.ShaderMaterial({
    uniforms:{uDoor:{value:doors},uSteel:{value:steel},uNoise:{value:ctx.noise}},
    side:THREE.DoubleSide, vertexColors:true,
    vertexShader:`
      uniform vec2 uDoor;
      attribute float aLeaf;
      varying vec3 vColor, vP;
      varying vec2 vSteel, vPanel;
      void main(){
        vec3 transformed=position;
        ${DOOR_SLIDE}
        vColor=color;
        vSteel=position.zy;
        vPanel=vec2(transformed.z,aLeaf);
        if(abs(position.z)>${END}) vSteel.x+=1.49-position.x;
        vP=(instanceMatrix*vec4(transformed,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
      }`,
    // The platform fluorescents still light the steel when the saloon goes black.
    fragmentShader:`
      uniform sampler2D uSteel, uNoise;
      varying vec3 vColor, vP;
      varying vec2 vSteel, vPanel;
      void main(){
        vec3 view=normalize(cameraPosition-vP);
        float y=vP.y, z=vP.z;
        // The jamb stays on this carriage. The weathering and the centre
        // seam travel on the leaf. Adjacent car pitches are not a multiple
        // of the door spacing, so never use world Z for either one.
        float edge=abs(mod(vPanel.x,4.82)-2.41), leaf=abs(vPanel.y);
        float centre=abs(mod(vSteel.x,4.82)-2.41);
        float jamb=abs(edge-.65)+max(y-1.9,0.);
        float seal=centre+max(y-1.9,0.);
        float header=abs(y-1.9)+max(edge-.65,0.);
        vec2 uv=vSteel+vec2(.37,.15)*vPanel.y;
        float grain=texture2D(uSteel,uv*vec2(.49,.78)).g;
        float stain=texture2D(uSteel,uv*vec2(1.6,.18)).r;
        vec3 wear=texture2D(uNoise,uv*vec2(.31,.029)).rgb-.5;
        float smudge=texture2D(uNoise,uv*.062).r-.5;
        // Short irregular wipe marks over a much longer mill grain.
        // Keep the texture on the leaf through the entire closing stroke.
        vec3 wipe=texture2D(uNoise,vec2(dot(uv,vec2(.23,.16)),dot(uv,vec2(-.35,.51)))).rgb-.5;
        float rough=clamp(.31+.17*wear.g+.20*wipe.r+.13*smudge,.15,.65);

        // Signed distance from the actual rounded window outlines above.
        // Glazing beads shade the steel and trap rain at the lower corners.
        float side=abs(vSteel.x);
        float outer=step(7.88,side);
        float bay=abs(side-mix(4.82*floor(side/4.82+.5),8.76,outer));
        vec2 pane=vec2(mix(bay,abs(centre-.325),leaf),y-mix(1.355,1.27,leaf));
        vec2 halfPane=mix(vec2(mix(1.02,.49,outer),.435),vec2(.18,.44),leaf);
        float radius=mix(.05,.15,leaf);
        vec2 q=abs(pane)-halfPane+radius;
        float frame=length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
        float rim=1.-smoothstep(.0,.044,abs(frame));
        float drip=(1.-smoothstep(.002,.060,abs(q.x-.48*radius)))
                  *smoothstep(-.05,.02,-pane.y-halfPane.y)
                  *(1.-smoothstep(.02,.47,-pane.y-halfPane.y));
        float metal=smoothstep(.12,.42,vColor.g);
        float lamp=.60+.40*cos(z*1.57-.64);
        // A shallow roll where the steel turns into the seals breaks up
        // the brushed reflection of the platform canopy and upright posts.
        float roll=.044*rim+.052*(1.-smoothstep(0.,.085,min(jamb,seal)));
        float band=y-view.y*.91+.012*wear.x+.025*smudge+.014*wipe.g+roll*clamp(pane.y*4.,-1.,1.)+.034*leaf;
        float column=abs(mod(z-view.z*2.8+.08*wear.b+.18*smudge+roll*clamp(view.z*6.,-2.,2.),4.)-2.);
        float light=(.20+.23*lamp)*(.20+.80*smoothstep(-.32,1.73,y));
        float canopy=.24*exp(-5.*abs(band-1.86))+.13*exp(-10.*abs(band-.72));
        float strip=1.-smoothstep(.0,.032+.26*rough,abs(band-1.91));
        light+=canopy*(.60+.4*metal)+.33*strip*metal*lamp*(1.-rough);
        light*=.57+.43*smoothstep(.05,.56,column);
        light*=.55+.45*smoothstep(0.,.052,jamb);
        light*=.48+.52*smoothstep(0.,.055,min(header,seal));
        light*=1.-.28*rim-.11*drip;
        light*=.39+.85*grain+.245*stain+.115*wear.y+.13*smudge+.093*wipe.b;
        float joint=min(abs(jamb-.029),abs(header-.035));
        float collected=(1.-smoothstep(.0,.018,joint))*(1.-leaf);
        light*=1.-.39*collected;
        // The fluted sides of the recess receive less light than the guards.
        light*=.38+.62*smoothstep(.76,1.47,vP.x);
        // Fade down the length of the platform into the unlit end of the line.
        float dist=max(0.,length(cameraPosition-vP)-4.);
        vec3 tint=mix(vec3(.81,.93,.97),vec3(1.01,.87,.73),exp(-3.*column));
        // Road film is strongest near the bogies and drains below seals.
        float dirt=(1.-smoothstep(.03,.60,y))*(.6+.55*wear.r)+drip*(.85+wear.g)+.87*collected;
        tint*=1.-vec3(.09,.15,.23)*dirt;
        vec3 c=vColor*tint*light;
        // A narrow reflected edge survives on the rubber glazing beads.
        c+=vec3(.018,.021,.024)*(1.-metal)*rim*lamp;
        c*=exp(-dist*(.055+.001*dist));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh=train.add(scene,panels(),m)
  mesh.name='platform-side'
  mesh.visible=false
  return mesh
}
