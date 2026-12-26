// Inputs are the compact skin and clip from tools/blender/floral.py and wardrobe.py.
import {readFileSync,writeFileSync} from 'node:fs'
import {MeshoptEncoder as encoder} from 'meshoptimizer'
import {execFileSync} from 'node:child_process'
const dir='.work/floral/', target='public/a/hooded/'
const get=file=>readFileSync(dir+file)
const rig=get('rig.json'),motion=get('motion.raw')
await encoder.ready
for(const role of ['visitor','guide'])for(const suffix of ['','-s']){
  const vertices=get(role+suffix+'.raw'), faces=get(role+suffix+'.tri')
  const idx=new Uint32Array(faces.buffer,faces.byteOffset,faces.byteLength/4)
  const [remap,count]=encoder.reorderMesh(idx,true,true)
  const raw=new Uint8Array(count*24)
  for(let i=0;i<count;i++)raw.set(vertices.subarray(i*24,i*24+24),remap[i]*24)
  const v=encoder.encodeVertexBuffer(raw,count,24),t=encoder.encodeIndexBuffer(new Uint8Array(idx.buffer,idx.byteOffset,idx.byteLength),idx.length,4)
  const header=Buffer.from(new Uint32Array([count,idx.length,v.length,t.length,rig.length]).buffer)
  writeFileSync(target+role+suffix+'.bin',Buffer.concat([Buffer.from('KRLROSE2'),header,motion,rig,v,t]))
  console.log('cast',suffix,count,idx.length/3,v.length+t.length)
}
for(const [src,file,edge,q] of [
  ['Image_0.jpeg','face',2048,95],['Image_0.jpeg','face-s',1536,93],['Image_2.jpeg','face-n',1536,91],
  ['gown.jpeg','mourning',2048,94],['mini/textures/M_Tshirt_women_baseColor.jpeg','cotton',1024,94],
  ['mini/textures/M_JeansMiniSkirt_baseColor.png','denim',1024,94],
  ['mini/textures/M_Tshirt_women_normal.png','cotton-n',512,92],
  ['mini/textures/M_JeansMiniSkirt_normal.png','denim-n',768,92]
]){
  if(process.argv.includes('--mesh-only'))break
  execFileSync('cwebp',['-quiet','-resize',String(edge),String(edge),'-q',String(q),dir+src,'-o',target+file+'.webp'])
}
