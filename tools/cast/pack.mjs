// figure + baked light + Gaussian strands -> public/a/hooded/{visitor,guide}(-s).bin
import {readFileSync,writeFileSync} from 'node:fs'
import {MeshoptEncoder as encoder} from 'meshoptimizer'
const dir='.work/cast/',rig=readFileSync('.work/floral/rig.json'),motion=readFileSync(dir+'motion.raw')
await encoder.ready
const pad=b=>Buffer.concat([b,Buffer.alloc((4-b.length%4)%4)])
for(const role of process.argv.slice(2)){
  const vertices=readFileSync(dir+role+'.fig'),faces=readFileSync(dir+role+'.tri'),hair=readFileSync(dir+role+'.gs')
  const idx=new Uint32Array(faces.buffer.slice(faces.byteOffset,faces.byteOffset+faces.byteLength))
  const [remap,count]=encoder.reorderMesh(idx,true,true),raw=new Uint8Array(count*36)
  for(let i=0;i<remap.length;i++)if(remap[i]!==0xffffffff)raw.set(vertices.subarray(i*36,i*36+36),remap[i]*36)
  const v=encoder.encodeVertexBuffer(raw,count,36),t=encoder.encodeIndexBuffer(new Uint8Array(idx.buffer),idx.length,4),n=hair.length/32,h=encoder.encodeVertexBuffer(hair,n,32)
  const header=Buffer.from(new Uint32Array([count,idx.length,v.length,t.length,rig.length,n,h.length]).buffer)
  writeFileSync('public/a/hooded/'+role+'.bin',Buffer.concat([Buffer.from('KRLROSE3'),header,motion,rig,v,t,h]))
  console.log(role,count,idx.length/3,n,((v.length+t.length+h.length)/1e6).toFixed(2)+' MB')
}
