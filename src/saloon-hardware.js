import { BufferAttribute, Float32BufferAttribute } from 'three'
import { DOORS } from './carriage.js'

// Positions follow the 1:1 Blender master in tools/blender/carriage.py. Its
// (x,y,z) becomes (x,z,-y) in the game. All parts below are rigid and share
// the two existing short-range instanced batches, even in the window mirrors.
const sides = [-1,1]
const bakedScreens = [-6.1,-1.2,5.4]
// The original cabinets intersected the fluorescent tubes. Seat them in
// the 100 mm openings between adjacent light trays. At 80 mm deep each
// housing has 10 mm clearance either side and retains its full display.
const screens = bakedScreens.map(z=>.03+1.38*Math.round((z-.03)/1.38))
export function alignScreen(geo,key) {
  if (!['black','white','screen'].includes(key)) return
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++) {
    if (p.getY(i)<1.83 || Math.abs(p.getX(i))>.691) continue
    const z=p.getZ(i)
    for(let j=0;j<screens.length;j++) {
      const delta=z-bakedScreens[j]
      if(Math.abs(delta)>.08) continue
      if(key==='white' && p.getY(i)>2.12 && Math.abs(p.getX(i))>.52 && Math.abs(p.getX(i))<.62) continue
      p.setZ(i,screens[j]+delta*.53)
    }
  }
}

// Turn the brightwork in place. Keep the chrome shader's view-dependent
// tube reflections and the original packed normals. These parts are fixed
// to the carriage, so their aLeaf attributes must remain zero.
export function fitCollars(geo, small) {
  const positions=[], normals=[], indices=[]
  const start=geo.attributes.position.count
  function turn(x,y,z,axis,profile,segments=small?6:9) {
    const first=start + positions.length/3
    for (let i=0; i<profile.length; i++) {
      const [h,r,ny]=profile[i], nr=Math.sqrt(1-ny*ny)
      for (let j=0; j<segments; j++) {
        const a=2*Math.PI*j/segments, u=Math.sin(a), v=Math.cos(a)
        if (axis==='x') {
          positions.push(x+h,y-r*u,z+r*v)
          normals.push(ny,-nr*u,nr*v)
        } else if (axis==='z') {
          positions.push(x+r*u,y-r*v,z+h)
          normals.push(nr*u,-nr*v,ny)
        } else {
          positions.push(x+r*u,y+h,z+r*v)
          normals.push(nr*u,ny,nr*v)
        }
        if (i) {
          const lo=first+(i-1)*segments, p=lo+j, q=lo+(j+1)%segments
          indices.push(p,q,p+segments,q,q+segments,p+segments)
        }
      }
    }
  }
  for (const side of sides) {
    for (const centre of DOORS) for (const end of sides) {
      // Split clamps over the crossbars at each pair of passenger doors.
      const z=centre+.42*end
      turn(.45*side,1.9,z,'x',[
        [-.025,.013,-.85],[-.020,.021,-.10],[.020,.021,.10],[.025,.013,.85]
      ])
      if (!small) turn(.45*side,2.196,z,'y',[
        [-.012,.008,-.92],[.001,.025,-.55],[.014,.026,0]
      ],8)
      // Retaining foot around the 33 mm stanchion, seated on the partition.
      const partition=centre+end*(Math.abs(centre)>7 && end*centre>0?.81:.77)
      turn(.735*side,.69,partition,'y',[
        [-.012,.03,0],[.015,.03,.18],[.021,.021,.51],[.04,.0155,.15]
      ])
    }
    // Nickel ferrules hold the two ends of every glass fluorescent tube.
    if (!small) for (let i=-7; i<7; i++) for (const end of sides) {
      const z=.03+1.38*(i+.5)+end*.59
      turn(.57*side,2.148,z,'z',[
        [-.011,.014,-.92],[-.008,.017,0],[.012,.017,0]
      ],7)
    }
  }
  const count=positions.length/3
  for (const [name,attr] of Object.entries(geo.attributes)) {
    const array=new attr.array.constructor((start+count)*attr.itemSize)
    array.set(attr.array)
    geo.setAttribute(name,new BufferAttribute(array,attr.itemSize,attr.normalized))
  }
  geo.attributes.position.array.set(positions,start*3)
  for (let i=0;i<count;i++)
    geo.attributes.normal.setXYZ(start+i,normals[3*i],normals[3*i+1],normals[3*i+2])
  const merged=new Uint16Array(geo.index.count+indices.length)
  merged.set(geo.index.array)
  merged.set(indices,geo.index.count)
  geo.setIndex(new BufferAttribute(merged,1))
  geo.boundingSphere=null
}

// Pressed panels, shadows and the covered cable loom. Vertex values represent
// the static response under the saloon lamps. The existing fittings shader
// still supplies every moving light, blackout, flooded and bloody-car cue.
export function fitPanels(geo, small) {
  const vertices=[], light=[], index=[]
  const start=geo.attributes.position.count
  // All drawing dimensions are relative to the finished surface, with the
  // depth increasing outwards. Faces are one-sided, including at the ends.
  function face(x,y,z,axis) {
    const s=Math.sign(axis)
    return (u,v,d,c)=>{
      if (Math.abs(axis)===1) vertices.push(x+s*d,y+v,z-s*u)
      else if (Math.abs(axis)===2) vertices.push(x+u,y+s*d,z-s*v)
      else vertices.push(x+s*u,y+v,z+s*d)
      light.push(c,c*1.015,c*1.03)
      return start+vertices.length/3-1
    }
  }
  function quad(a,b,c,d) { index.push(a,b,c,a,c,d) }
  function strip(f,u,v,width,height,d,low,high=low){
    const w=width/2,h=height/2
    quad(f(u-w,v-h,d,low),f(u+w,v-h,d,low),f(u+w,v+h,d,high),f(u-w,v+h,d,high))
  }
  // A pressed edge has a shadow at its foot, a sloping step and a flat lip.
  function panel(f,u,v,width,height,d,lip,tone,open=false) {
    const w=width/2,h=height/2
    const outside=[],inside=[]
    for (const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      outside.push(f(u+w*a,v+h*b,.0005,tone*.19))
      inside.push(f(u+(w-lip)*a,v+(h-lip)*b,d,tone*(1+.38*b)))
    }
    for (let i=0;i<4;i++) {
      const j=(i+1)%4
      quad(outside[i],outside[j],inside[j],inside[i])
    }
    if (!open) strip(f,u,v,width-2*lip,height-2*lip,d,tone*.83,tone)
  }
  // Countersunk, slotted fasteners. Angles vary deterministically and the
  // slot is omitted on the smaller displays.
  function screw(f,u,v,d,r=.006) {
    const cap=f(u,v,d+.0019,.45)
    const n=small?6:8
    for (let j=0;j<n;j++) {
      const angle=2*Math.PI*j/n
      const x=Math.cos(angle),y=Math.sin(angle)
      const q=f(u+r*x,v+r*y,d+.00035,.27+.24*y)
      index.push(cap,q,j===n-1?cap+1:q+1)
    }
    if (small) return
    const a=23*u+47*v,x=Math.cos(a)*r,y=Math.sin(a)*r
    const slot=(s,t)=>f(u+s*x-t*y,v+s*y+t*x,d+.002,.022)
    quad(slot(-.65,-.13),slot(.65,-.13),slot(.65,.13),slot(-.65,.13))
  }

  for (let i=0;i<8;i++) {
    // The return-air cassette already has 28 blades. Seat it in a two-step
    // surround, keeping the aperture clear all the way down the roof.
    const f=face(0,2.24,8.45-i*2.414,-2)
    panel(f,0,0,.382,2.328,.009,.009,.74,true)
    for (const s of sides) {
      strip(f,s*.166,0,.032,2.31,.009,.29,.43)
      strip(f,s*.153,0,.006,2.31,.010,.06)
      strip(f,0,s*1.138,.30,.035,.009,.28,.52)
      if (!small) for (const end of sides) screw(f,s*.169,end*1.132,.009,.007)
    }
  }

  for (const z of screens) for (const s of sides) {
    // Removable grille and split case on each face of the information unit.
    const f=face(0,2.035,z+s*.03975,3*s)
    for (const end of sides) {
      const u=.61*end
      panel(f,u,0,.055,.215,.0035,.004,.49)
      for (let j=-5;j<=5;j++)
        strip(f,u,j*.016,.035,.008,.004,.014,.09)
      for (const v of [-.142,.142]) screw(f,u,v,0)
    }
    strip(f,0,-.166,1.22,.005,.001,.12,.61)
    // A conduit rises out of a strain relief on the side of the housing.
    // The upper curve terminates inside the ceiling grommet above the rail.
    const cover=face(.665*s,2.095,z,s)
    panel(cover,0,0,.057,.068,.009,.006,.26)
    for (const end of sides) screw(cover,end*.018,-.021,.009,.004)
    const port=face(.775*s,2.188,z,-2)
    panel(port,0,0,.068,.061,.010,.006,.39)
    const path=[[.673,2.10],[.71,2.097],[.74,2.104],[.762,2.121],[.773,2.146],[.775,2.19]]
    const cable=face(0,0,z,3*s)
    for (const off of small?[0]:[-.009,.009]) {
      let ring
      for (let k=0;k<path.length;k++) {
        const a=path[Math.max(0,k-1)], b=path[Math.min(path.length-1,k+1)]
        const [x,y]=path[k],angle=Math.atan2(b[1]-a[1],b[0]-a[0])
        const next=[]
        for(let j=0;j<5;j++){
          const t=2*Math.PI*j/5,r=small?.009:.006
          const h=r*Math.cos(t)
          next.push(cable(x-h*Math.sin(angle),y+h*Math.cos(angle),off+r*Math.sin(t),.026+.039*(1+Math.cos(t))))
        }
        if(ring) for (let j=0;j<5;j++) {
          const q=(j+1)%5
          quad(ring[j],ring[q],next[q],next[j])
        }
        ring=next
      }
    }
  }

  for (const s of sides) for (const z of DOORS) {
    // The 6.5 mm rubber tread ends at x=1.395. Keep the ridges well
    // inside the leaf at 1.445 and out of the player's step path.
    const sill=face(1.36*s,.0065,z,2)
    for(const u of [-.043,.021]) panel(sill,u*s,0,.013,1.292,.0025,.002,.29)
    strip(sill,.054*s,0,.014,1.294,.0003,.025)
    for(const end of sides) {
      // Quarter-turn catches at the two clear ends of the door header.
      const head=face(1.365*s,1.96,z+end*.645,-s)
      panel(head,0,0,.067,.076,.004,.005,.58)
      screw(head,0,0,.004,.01)
      screw(sill,-.011*s,.61*end,0,.008)
      const nearEnd=Math.abs(z)>7 && z*end>0
      const at=z+end*(nearEnd?.81:.77)
      const p=face(1.012*s,.48,at-end*.013,-3*end)
      // Rolled bottom hem, riveted backing plate and socket for the
      // transparent guard. The notice on the partition remains unobscured.
      panel(p,0,-.181,.66,.023,.003,.004,.28)
      for (const u of [-.296,.296]) for (const v of [-.143,.142])
        screw(p,u,v,0,.007)
      const glass=face(1.012*s,.695,at-end*.003,-3*end)
      for(const u of [-.186,.186]){
        panel(glass,u,.032,.046,.073,.018,.006,.32)
        screw(glass,u,.042,.018,.006)
      }
      // Black rubber insert underneath the kick panel service door.
      const foot=face(.978*s,.13,at+end*.02,-3*end)
      panel(foot,0,0,.105,.171,.004,.006,.088)
      for(let i=-3;i<=3;i++)strip(foot,0,i*.019,.083,.014,.005,.008,.097)
    }
  }
  const uv=new Float32Array((start+vertices.length/3)*2)
  uv.set(geo.attributes.uv.array)
  // A neutral swatch already used for the intercom casing on the print atlas.
  for (let i=start*2;i<uv.length;i+=2) {
    uv[i]=1765/2048
    uv[i+1]=1-1568/2048
  }
  geo.setAttribute('position',new Float32BufferAttribute([...geo.attributes.position.array,...vertices],3))
  geo.setAttribute('uv',new BufferAttribute(uv,2))
  geo.setAttribute('color',new Float32BufferAttribute([...geo.attributes.color.array,...light],3))
  geo.setIndex([...geo.index.array,...index])
}
