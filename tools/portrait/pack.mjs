// Leave costume, lighting and rig untouched. Replace only the compressed groom.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {MeshoptEncoder as enc,MeshoptDecoder as dec} from 'meshoptimizer'
await Promise.all([enc.ready,dec.ready])
for(const role of ['guide','visitor','guide-s','visitor-s']){
  const out='public/a/hooded/'+role+'.bin'
  const original=readFileSync(out), fibres=readFileSync('.work/portrait/'+role+'.baked')
  assert.equal(fibres.length%32,0)
  assert.equal(original.subarray(0,8).toString(),'KRLROSE3')
  const count=fibres.length/32
  const prefix=original.subarray(0,original.length-original.readUInt32LE(32))
  const encoded=enc.encodeVertexBuffer(fibres,count,32)
  const test=Buffer.alloc(fibres.length)
  dec.decodeVertexBuffer(test,count,32,encoded)
  assert.ok(fibres.equals(test))
  prefix.writeUInt32LE(count,28)
  prefix.writeUInt32LE(encoded.length,32)
  const result=Buffer.concat([prefix,encoded])
  console.log(role,count,'segments',result.length,'bytes')
  writeFileSync(out,result)
}
