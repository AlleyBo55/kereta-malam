import * as T from 'three'
import { MeshoptDecoder as D } from 'three/addons/libs/meshopt_decoder.module.js'
import { PLATFORM_REFLECTION } from './mirror.js'
import { bytes, bigTex, url } from './load.js'
import { materialSheet, platformMaterial, nightSky, FLOOR } from './platform-material.js'
import { platformSplats } from './platform-splats.js'
import { platformFittings, printMaterial } from './platform-fittings.js'

const ID=['palmerah','kebayoran','pondokranji','jurangmangu','sudimara']
const CELL=20,CELLS=10,SHOW=6
// Metres from the middle of the ride's stop to the hall, so that the open
// door faces what each station is known for.
const OFFSET=[22.28,11.72,11.76,12,12]
// Camera exposure for each station: Palmerah is a cellar, Kebayoran glares.
const EXPOSURE=[3.4,1.85,2.45,2.45,2.7]
// Sharp reflection in the dry floor, in water, and how high it still reads.
const POLISH=[[.62,.9,3.2],[.50,.8,1.7],[.16,.8,1.4],[.12,.8,1.2],[.10,1.,6.]]
const HAZE=[[.010,.013,.017],[.012,.014,.017],[.011,.013,.016],[.012,.013,.015],[.016,.014,.012]]
// Light that a tube or a pendant sends into a highlight.
const LAMP={tube:3.3,tubeg:2.2,tubew:2.7,dome:1.5}
const box=new T.Box3(),frustum=new T.Frustum(),view=new T.Matrix4(),place=new T.Matrix4()

function geometry(bin,q) {
  const v=new Uint8Array(q.n*16),x=new Uint8Array(q.c*4)
  D.decodeVertexBuffer(v,q.n,16,bin.subarray(q.v[0],q.v[0]+q.v[1]))
  D.decodeIndexBuffer(x,q.c,4,bin.subarray(q.i[0],q.i[0]+q.i[1]))
  const s=new Uint16Array(v.buffer),b=new Int8Array(v.buffer),n=q.n
  const P=new Float32Array(n*3),N=new Int8Array(n*4),U=new Uint16Array(n*2),K=new Uint8Array(n*4)
  for(let k=0;k<n;k++) {
    for(let c=0;c<3;c++) {
      P[k*3+c]=s[k*8+c]/65535*q.sc+q.mn[c]
      N[k*4+c]=b[k*16+8+c]
    }
    K[k*4]=v[k*16+6];K[k*4+1]=v[k*16+7]
    U[k*2]=s[k*8+6];U[k*2+1]=s[k*8+7]
  }
  const g=new T.BufferGeometry(),i=new Uint32Array(x.buffer)
  g.setAttribute('position',new T.BufferAttribute(P,3))
  g.setAttribute('normal',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(N,4),3,0,true))
  g.setAttribute('uv',new T.BufferAttribute(U,2,true))
  g.setAttribute('kind',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(K,4),2,0,false))
  g.setIndex(new T.BufferAttribute(n<65536?new Uint16Array(i):i,1))
  return g
}

function airTexture(data,[x,y,z]) {
  const t=new T.Data3DTexture(data,x,y,z*2)
  t.minFilter=t.magFilter=T.LinearFilter
  t.unpackAlignment=1
  t.needsUpdate=true
  return t
}

/** The five platforms of this ride, each modelled after photographs of that
 *  station. A hall in the middle is unique, the sections beyond it repeat into
 *  the haze, and nobody is ever there. */
export class Stations {
  constructor(scene,R,small) {
    Object.assign(this,{scene,R,small,got:{},now:-1,g:new T.Group()})
    this.g.visible=false
    this.time={value:0}
    scene.add(this.g)
  }

  /** Fetched one stop ahead, so everything is on the graphics chip in time. */
  load(i) {
    if(i<0 || i>=ID.length) return Promise.resolve()
    return this.got[i]||=this.build(i).catch(e=>{console.warn('station',e);this.got[i]=null})
  }

  async build(i) {
    const {small,R}=this,name=ID[i]
    const J=await (this.J||=fetch(url('pf.json')).then(r=>r.json()).catch(e=>{this.J=null;throw e}))
    const M=J[name],names=Object.keys(M),aniso=small?4:8,tail=small?'_s.webp':'.webp'
    const [bin,grains,...pictures]=await Promise.all([
      bytes(`pf-${name}.bin`),materialSheet(small),
      ...names.map(s=>bigTex(`pf-${name}-${s}${tail}`,{aniso})),
      ...names.map(s=>M[s].env?bigTex(`pf-${name}-${s}-env.webp`,{aniso:1}):null)
    ])
    await D.ready
    for(const t of pictures) if(t) {
      t.colorSpace=T.NoColorSpace
      t.needsUpdate=true
      R.initTexture(t)
    }
    R.initTexture(grains)
    const g=new T.Group(),parts=[],owned=[...pictures.filter(Boolean)],travel={value:0}
    const A=[],B=[]
    for(let k=0;k<64;k++) {
      const m=J.materials[k]||[0,0,0,0,1,0,0]
      A.push(new T.Vector4(m[0],m[1],m[2],m[3]));B.push(new T.Vector4(m[4],m[5],m[6],0))
    }
    const shared={
      matA:{value:A},matB:{value:B},grains:{value:grains},uTravel:travel,uTime:this.time,station:{value:i},
      uB:{value:EXPOSURE[i]},uWet:{value:new T.Vector3(...POLISH[i])},uHaze:{value:new T.Vector3(...HAZE[i])}
    }
    const count=small?4:10
    const glow=Object.fromEntries(J.materials.map((m,k)=>[k,m]).filter(([,m])=>m[3]>0))
    const lampColour={tube:0,tubeg:1,tubew:2,dome:4}, first=J.materials.findIndex(m=>m[3]===95)
    const lights=[]
    names.forEach((s,k)=>{
      const m=M[s],air=airTexture(bin.slice(m.vol[0],m.vol[0]+m.vol[1]),m.size)
      owned.push(air)
      const own={
        ...shared,baked:{value:pictures[k]},range:{value:m.range},air:{value:air},airRange:{value:m.vrange},
        airBox:{value:new T.Vector4(...m.grid)},surround:{value:pictures[names.length+k]||pictures[names.length]}
      }
      const lampSets=[0,1].map(side=>{
        // Lamps near the platform edge matter most to a passenger.
        const near=m.lamps.filter(l=>(l[0]>-2)===!side).sort((a,b)=>(a[1]>4.5)-(b[1]>4.5)||Math.abs(a[0]+2)-Math.abs(b[0]+2)).slice(0,count)
        const at=[],tone=[]
        for(let n=0;n<count;n++) {
          const l=near[n]
          at.push(l?new T.Vector4(l[0],l[1],l[2],l[4]?l[3]:.05):new T.Vector4(0,0,0,-1))
          const c=l?J.materials[first+lampColour[l[5]]]:[0,0,0]
          tone.push(new T.Vector3(c[0],c[1],c[2]).multiplyScalar(l?LAMP[l[5]]:0))
        }
        return {lampAt:{value:at},lampTone:{value:tone}}
      })
      lights.push(m.lamps)
      const mats={}
      const material=(side,def)=>mats[side+Object.keys(def).join()]||=platformMaterial({...own,...lampSets[side]},def,count)
      const put=(geo,mat,side,order=0,flip=false,reach=1e3)=>{
        const mesh=new T.InstancedMesh(geo,mat,SHOW)
        mesh.frustumCulled=false
        mesh.count=0
        mesh.renderOrder=order
        mesh.userData={section:k,side,flip,reach}
        if(side!==1 && !flip) mesh.layers.enable(PLATFORM_REFLECTION)
        g.add(mesh);parts.push(mesh)
      }
      for(const [key,q] of Object.entries(m.parts)) {
        const geo=geometry(bin,q),side=/1$/.test(key)?1:0
        if(key.startsWith('floor')) {put(geo,material(side,{BAKED:1,FLOORS:1}),side,-5);continue}
        if(key==='glass') {put(geo,material(0,{GLASS:1}),0,1,false,45);continue}
        const def=key==='step'?{STEP:1}:key.startsWith('solid')?{BAKED:1}:{}
        put(geo,material(side,def),side,0,false,key.startsWith('fine')?(small?42:75):1e3)
        if(!small && (key!=='step'||i===0)) put(geo,material(side,{...def,FLIP:1}),side,-6,true,i===0||i===4?34:24)
      }
      const signs=platformFittings(i,s)
      if(!this.prints) this.prints={}
      const map=this.prints[i]||=signs.map
      const paint=printMaterial({...own,map:{value:map}})
      put(signs.geo,paint,2)
      if(!small) put(signs.geo,paint,2,-6,true,30)
    })
    // Two long curtains of night behind the houses. They travel with the stop.
    const sky=new T.BufferGeometry(),far=[18.6,-25.4],edge=CELL*CELLS/2
    sky.setAttribute('position',new T.Float32BufferAttribute(far.flatMap(x=>[x,-3,-edge,x,-3,edge,x,24,edge,x,24,-edge]),3))
    sky.setIndex([0,1,2,0,2,3,4,5,6,4,6,7])
    const curtain=new T.Mesh(sky,nightSky(shared))
    curtain.frustumCulled=false
    curtain.layers.enable(PLATFORM_REFLECTION)
    g.add(curtain)
    owned.push(sky,curtain.material)
    const map=this.prints[i]
    R.initTexture(map);owned.push(map)
    const splats=platformSplats(i,names,lights,travel,this.time,small)
    g.add(splats)
    g.visible=false
    this.g.add(g)
    return {g,parts,owned,travel,splats,curtain,names}
  }

  drop(i) {
    const p=this.got[i]
    if(!p) return
    this.got[i]=null
    p.then(o=>{
      if(!o) return
      this.g.remove(o.g)
      if(this.prints) delete this.prints[i]
      // Direct and mirrored copies share geometry; sections share the prints.
      const gone=new Set(o.owned)
      for(const m of o.parts) {gone.add(m.geometry);gone.add(m.material);m.dispose()}
      gone.add(o.splats.geometry);gone.add(o.splats.material)
      for(const r of gone) r.dispose()
    })
  }

  section(o,cell) {
    if(cell===0) return 0
    return o.names.length>2 && Math.abs(cell)>2 ? 2 : 1
  }

  /** L = metres still to go until the middle of the platform is beside you */
  show(i,L,cam) {
    L-=OFFSET[i]||0
    this.time.value=performance.now()/1000%3600
    const pending=this.got[i]
    if(i!==this.now || pending!==this.currentLoad) {
      this.now=i
      this.currentLoad=pending
      for(const c of this.g.children) c.visible=false
      this.cur=null
      pending?.then(o=>{
        if(o && this.now===i && this.currentLoad===pending) {
          this.cur=o
          o.g.visible=true
        }
      })
    }
    const half=CELL*CELLS/2
    this.g.visible=i>=0 && Math.abs(L)<half+60
    const o=this.cur
    if(!o || !this.g.visible) return
    o.travel.value=L
    o.curtain.position.z=-L
    cam||=this.cam
    if(cam) frustum.setFromProjectionMatrix(view.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
    const near=[]
    for(let k=0;k<CELLS;k++) {
      const cell=k-5,z=-L-cell*CELL,middle=Math.abs(z-CELL/2)
      if(middle>72) continue
      const sides=[0,1].map(s=>!cam || (box.min.set(s?-20:-3.4,-3.8,z-CELL),box.max.set(s?-.6:16,9,z),frustum.intersectsBox(box)))
      near.push({z,middle,sides,section:this.section(o,cell)})
    }
    near.sort((a,b)=>a.middle-b.middle)
    o.splats.visible=Math.abs(L)<half+20 && near.some(n=>n.sides[0]||n.sides[1])
    for(const p of o.parts) {
      const {section,side,flip,reach}=p.userData
      let c=0
      for(const n of near) {
        if(c>=SHOW || n.section!==section || n.middle>reach) continue
        if(!(side<2?n.sides[side]:n.sides[0]||n.sides[1])) continue
        place.makeTranslation(0,flip?2*FLOOR:0,n.z)
        if(flip) place.elements[5]=-1
        p.setMatrixAt(c++,place)
      }
      p.count=c
      p.visible=c>0
      if(c) p.instanceMatrix.needsUpdate=true
    }
  }
}
