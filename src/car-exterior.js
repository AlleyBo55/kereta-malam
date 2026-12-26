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
    lip(1.44,skin,z-half,z+half,.004,.004,bright)
    strip(skin,z-half,z+half,0,.016,dark)
    lip(1.44,skin,z-half,z+half,1.9,1.9,rubber)
    strip(skin+.003,z-half-.02,z+half+.02,1.9,1.922,bright)
    for (const side of [-1,1]) {
      const jamb = z+side*half, rail = jamb+side*.052
      edge(1.445,skin,jamb,jamb,.004,1.9,dark)
      strip(skin+.003,jamb,jamb+side*.023,.004,1.90,bright)
      // Short handrail and its return brackets, just clear of the red stripe.
      for (const h of [.08,.79]) lip(skin,1.54,rail-.009,rail+.009,h,h,bright)
      strip(1.54,rail-.009,rail+.009,.08,.79,0x787d7d)
      strip(1.542,rail-.005,rail+.001,.08,.79,bright)
      slide = side
      windowPanel(leaf,Math.min(z,jamb),Math.max(z,jamb),.012,1.904,z+side*half/2,1.27,.36,.88,.15)
      strip(leaf+.002,z,z+side*.014,.012,1.904,rubber)
      strip(leaf+.002,z+side*.014,z+side*.019,.012,1.904,bright)
      edge(1.441,leaf+.002,z,z,.012,1.9,dark)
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
      varying vec2 vSteel;
      void main(){
        vec3 transformed=position;
        ${DOOR_SLIDE}
        vColor=color;
        vSteel=position.zy;
        if(abs(position.z)>${END}) vSteel.x+=1.49-position.x;
        vP=(instanceMatrix*vec4(transformed,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
      }`,
    // The platform fluorescents still light the steel when the saloon goes black.
    fragmentShader:`
      uniform sampler2D uSteel, uNoise;
      varying vec3 vColor, vP;
      varying vec2 vSteel;
      void main(){
        vec3 view=normalize(cameraPosition-vP);
        float y=vP.y, z=vP.z;
        float edge=abs(mod(z,4.82)-2.41);
        float grain=texture2D(uSteel,vSteel*vec2(.55,.78)).g;
        float stain=texture2D(uSteel,vSteel*vec2(1.6,.18)).r;
        vec3 wear=texture2D(uNoise,vSteel*vec2(.31,.029)).rgb-.5;
        float smudge=texture2D(uNoise,vSteel*.062).r-.5;
        float lamp=.60+.40*cos(z*1.57-.64);
        // Broad highlights follow the eye across brushed, slightly bowed panels.
        float band=y-view.y*.91+.012*wear.x+.015*smudge;
        float column=abs(mod(z-view.z*2.8,4.)-2.+.06*wear.b);
        float light=(.20+.23*lamp)*(.20+.80*smoothstep(-.32,1.73,y));
        light+=.26*exp(-6.*abs(band-1.86))+.11*exp(-12.*abs(band-.72));
        light*=.62+.38*smoothstep(.06,.48,column);
        light*=.55+.45*smoothstep(0.,.052,abs(edge-.65)+max(y-1.9,0.));
        float seal=abs(mod(vSteel.x,4.82)-2.41)+max(y-1.9,0.);
        float header=abs(y-1.9)+max(edge-.65,0.);
        light*=.48+.52*smoothstep(0.,.055,min(header,seal));
        light*=.31+.9*grain+.36*stain+.10*wear.y+.13*smudge;
        // The fluted sides of the recess receive less light than the guards.
        light*=.38+.62*smoothstep(.76,1.47,vP.x);
        // Fade down the length of the platform into the unlit end of the line.
        float dist=max(0.,length(cameraPosition-vP)-4.);
        vec3 tint=mix(vec3(.83,.94,.96),vec3(1.06,.84,.67),exp(-3.*column));
        vec3 c=vColor*tint*light*exp(-dist*(.055+.001*dist));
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
