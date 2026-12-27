// Decode the same rig, motion, costume and fibre guides used by the web build.
// Work data and .blend files remain private. Run from the project root.
import { MeshoptDecoder as codec } from 'meshoptimizer'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

await codec.ready
const root='.work/portrait/'
mkdirSync(root,{recursive:true})
for (const actor of ['guide','visitor','guide-s','visitor-s']) {
  const path='public/a/hooded/'+actor+'.bin'
  // Start from the original wardrobe bake, never re-sample reduced output.
  // A fresh run of tools/cast/build.sh can be used via --fresh.
  const b=process.argv.includes('--fresh')?readFileSync(path):
    execFileSync('git',['show','a269323a72e060a192b39ef32a9508168aa01b51:'+path],{maxBuffer:8*1024*1024})
  assert.equal(b.subarray(0,8).toString(),'KRLROSE3')
  const [n,m,vb,ib,meta,h,hb]=new Uint32Array(b.buffer,b.byteOffset+8,7)
  const rig=36+61*52*12*4, start=rig+meta
  assert.equal(start+vb+ib+hb,b.length)
  const vertices=new Uint8Array(n*36),tris=new Uint8Array(m*4),fibres=new Uint8Array(h*32)
  codec.decodeVertexBuffer(vertices,n,36,b.subarray(start,start+vb))
  codec.decodeIndexBuffer(tris,m,4,b.subarray(start+vb,start+vb+ib))
  codec.decodeVertexBuffer(fibres,h,32,b.subarray(start+vb+ib))
  for (const [name,data] of Object.entries({vertices,tris,fibres,clip:b.subarray(36,rig),rig:b.subarray(rig,start)}))
    writeFileSync(root+actor+'.'+name,data)
}
