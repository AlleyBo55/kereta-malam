// Run under Node, without a GPU. Catch corrupted bundles and weight/LOD
// regressions before sending any geometry to a player's device.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { strandAsset, strands } from '../../src/splats.js'
import { PerspectiveCamera } from 'three'
import { facialDiffusion } from '../../src/portrait-diffusion.js'
await MeshoptDecoder.ready
for (const role of ['guide','visitor']){
  const sizes=[]
  for (const lod of ['','-s']){
    const key=role+lod
    const file=readFileSync('public/a/hooded/'+key+'.bin')
    assert.equal(file.subarray(0,8).toString(),'KRLROSE3')
    const [verts,idx,vb,ib,meta,n,len]=new Uint32Array(file.buffer,file.byteOffset+8,7)
    assert.equal(36+61*52*12*4+vb+ib+meta+len,file.length)
    assert.ok(verts>0&&idx>0&&n>0&&n<(lod?24000:70000),key)
    const bytes=new Uint8Array(n*32)
    MeshoptDecoder.decodeVertexBuffer(bytes,n,32,file.subarray(file.length-len))
    let bundles=0,curves=0,previous=256
    for(let i=0;i<bytes.length;i+=32){
      assert.equal(bytes[i+27],1)
      assert.ok(bytes[i+6]&&bytes[i+11]&&bytes[i+25])
      assert.ok(bytes[i+16]<52&&bytes[i+17]<52&&bytes[i+18]<52&&bytes[i+19]<52)
      assert.equal(bytes[i+20]+bytes[i+21]+bytes[i+22]+bytes[i+23],255)
      if(bytes[i+24]<previous){bundles++;curves+=bytes[i+25]}
      previous=bytes[i+24]
    }
    if(!lod)assert.equal(curves,80000)
    else assert.ok(curves>10000 && curves<80000)
    const clip=new Float32Array(file.buffer,file.byteOffset+36,52*12)
    const asset=await strandAsset(bytes,n,clip)
    const {sorted,rows,medium,far}=asset
    assert.ok(asset.compact && far>0 && far<medium && medium<n)
    for(const last of [medium,far])assert.ok(bytes[last*32+24]<bytes[(last-1)*32+24])
    assert.equal(sorted.image.data.byteLength,8*rows*1024*4)
    for(let a=0;a<8;a++){
      const order=sorted.image.data.subarray(a*rows*1024,a*rows*1024+n)
      const seen=new Uint8Array(n)
      let m=0,f=0
      for(const packed of order){
        const i=packed&131071
        assert.ok(i<n&&!seen[i]++)
        if(i<medium)assert.equal(order[m++]>>>17,i)
        if(i<far)assert.equal(order[medium+f++]>>>17,i)
      }
      assert.equal(m,medium)
      assert.equal(f,far)
    }
    const camera=new PerspectiveCamera(62,1,.01,100)
    const actor=strands(asset,{}, {ghost:role==='visitor'})
    const target={width:1080,height:1080}
    for(const [z,height,expected] of [[1,1080,n],[3,1080,medium],[7,1080,far],[1,128,far],[1,1080,n]]) {
      camera.position.set(0,1.52,z)
      camera.updateMatrixWorld()
      target.height=height
      actor.onBeforeRender({getRenderTarget:()=>target},null,camera)
      assert.equal(actor.geometry.instanceCount,expected)
    }
    sizes.push(file.length)
    console.log(key,bundles,'bundles',n,'segments, mid',medium,'far',far)
  }
  assert.ok(sizes[1]<sizes[0]*.65)
}
const result=new Int8Array(16)
facialDiffusion(
  [0,.8,.08, .003,.8,.08, .004,.8,.08, .004,.8,.08],
  [0,0,166,0],
  [5,0,0,0,5,0,0,0,5,0,0,0,3,0,0,0],
  [80,0,0,0,0,0,0,0,54,0,0,0,12,0,0,0],result)
assert.ok(result[0]<0&&result[4]>0)
assert.deepEqual([...result.subarray(8)],Array(8).fill(0))
