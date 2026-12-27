// Check scheduled loads against the real manifest without playing recordings.
import assert from 'node:assert/strict'
import { recordings } from './recordings.mjs'
import { prepare, prepareFinale, loadRecordings } from '../../src/recordings.js'
const originalFetch=globalThis.fetch
const keys=Object.keys(recordings())
const calls=[], decoded=[]
globalThis.__krlAudio=Object.fromEntries(keys.map(k=>[k,k]))
globalThis.fetch=async key=>{
  calls.push(key)
  return {ok:true,arrayBuffer:async()=>key}
}
const s={samples:{},c:{decodeAudioData:async k=>{decoded.push(k);return {key:k}}}}
const flush=()=>new Promise(resolve=>setImmediate(resolve))
try{
  loadRecordings()
  prepare(s)
  await flush()
  assert.deepEqual(new Set(calls),new Set(['sister','pa','music','kaiStart','breathing','door','platform']))
  assert.ok(s.samples.sister && s.samples.kaiStart)
  for(let car=1;car<=7;car++) {
    prepare(s,car)
    prepare(s,car)
    await flush()
    assert.ok(s.samples.step0 && s.samples.kaiBreath)
    assert.equal(!!s.samples.ghostCall,car>=2)
    assert.equal(!!s.samples.kaiAisle,car>=2)
    assert.equal(!!s.samples.kaiLate,car>=4)
    assert.equal(!!s.samples.techLead,car>=4)
  }
  prepareFinale(s)
  await flush()
  const lanes=['music','rail','memory','piano','office','drone','ballast']
  assert.deepEqual(keys.filter(key=>!s.samples[key]&&!lanes.includes(key)),[])
  assert.equal(calls.length,new Set(calls).size)
  assert.equal(decoded.length,new Set(decoded).size)
  console.log('Opening, seven audio stages, finale and duplicate load checks passed for',keys.length,'cues.')
}finally{
  globalThis.fetch=originalFetch
  delete globalThis.__krlAudio
}
