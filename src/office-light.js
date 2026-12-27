// Light traced ahead of time by tools/office, and the view from the windows.
import * as T from 'three'
import { sceneFiles } from './load.js'

// Close-up detail drawn by tools/office/grain.cpp: colour and relief for oak,
// sweatshirt knit, carpet loops and upholstery, stacked in one array.
async function grains(small,file,signal) {
  const sheets=await Promise.all(['colour','relief'].map(n=>
    file('office-'+n+(small?'_s':'')+'.webp').then(r=>r.blob())))
  signal?.throwIfAborted()
  const size=small?512:1024, layers=8, data=new Uint8Array(size*size*4*layers)
  const c=document.createElement('canvas')
  c.width=c.height=size
  const g=c.getContext('2d',{willReadFrequently:true})
  // Decode only one sheet at a time. A bitmap already in progress can't
  // be cancelled, so close it without drawing if a sibling has failed.
  for(const [j,blob] of sheets.entries()){
    const sheet=await createImageBitmap(blob,{colorSpaceConversion:'none',premultiplyAlpha:'none'})
    try {
      signal?.throwIfAborted()
      const s=sheet.width
      for(let i=0;i<layers/2;i++) {
        g.drawImage(sheet,0,i*s,s,s,0,0,size,size)
        data.set(g.getImageData(0,0,size,size).data,(i*2+j)*size*size*4)
      }
    } finally {sheet.close()}
    await new Promise(requestAnimationFrame)
    signal?.throwIfAborted()
  }
  const t=new T.DataArrayTexture(data,size,size,layers)
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.magFilter=T.LinearFilter
  t.minFilter=T.LinearMipmapLinearFilter
  t.generateMipmaps=true
  t.anisotropy=small?4:8
  t.needsUpdate=true
  return t
}

// Hoodies draped over a chair back by tools/office/cloth.cpp.
function hoodies(file) {
  const b=file.slice().buffer, [kinds,points,faces,left,right,zip]=new Uint32Array(b,0,6)
  let at=24
  const words=(Kind,n)=>{const a=new Kind(b,at,n);at+=n*2;return a}
  const index=words(Uint16Array,faces*3), zips=[words(Uint16Array,zip),words(Uint16Array,zip)]
  const uv=words(Int16Array,points*2), rib=words(Int16Array,points)
  const metres=a=>Float32Array.from(a,v=>v/20000)
  return Array.from({length:kinds},()=>({index,zips,uv,rib,position:metres(words(Int16Array,points*3)),
    cords:[left,right].map(n=>metres(words(Int16Array,n*3)))}))
}

// The four floor and desk light maps cover the same 12 × 19 m footprint.
// Keep their aspect ratio and normal TextureLoader orientation on small GPUs.
async function lightMap(name,small,tex) {
  const map=await tex('office-'+name+'.webp',{data:true})
  if(!small)return map
  const canvas=document.createElement('canvas')
  canvas.width=map.image.width/2
  canvas.height=map.image.height/2
  const g=canvas.getContext('2d',{alpha:false})
  if(!g)return map
  g.drawImage(map.image,0,0,canvas.width,canvas.height)
  map.image=canvas
  map.needsUpdate=true
  return map
}

export async function officeLight(small,signal) {
  const {bytes,tex,file}=sceneFiles(signal)
  const [grain,cloth,meta,vertex,...maps]=await Promise.all([
    grains(small,file,signal), bytes('hoodie.bin').then(hoodies),
    file('office.json').then(r=>r.json()), bytes('office.bin'),
    ...['floor-a','floor-b','desk-a','desk-b'].map(n=>lightMap(n,small,tex)),
    tex(small?'scbd-night_s.webp':'scbd-night.webp',{aniso:8})
  ])
  const [floorA,floorB,deskA,deskB,photo]=maps
  return {...meta,grain,cloth,vertex:vertex.subarray(0,meta.suite*4),chair:vertex.subarray(meta.suite*4),floorA,floorB,deskA,deskB,photo}
}
