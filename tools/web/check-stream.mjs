// node tools/web/check-stream.mjs
import assert from 'node:assert/strict'
import { SceneStream, downloadScene, watchSceneResponse } from '../../src/scene-stream.js'
import { bytes, sceneFiles } from '../../src/load.js'

// Older embedded browsers can still consume an unmodified response.
{
  const legacy={body:{}},response=new Response('plain')
  assert.equal(watchSceneResponse(legacy,undefined,()=>{}),legacy)
  const transform=globalThis.TransformStream
  try {
    globalThis.TransformStream=undefined
    assert.equal(watchSceneResponse(response,undefined,()=>{}),response)
  } finally {globalThis.TransformStream=transform}
}

// When several cast members can be fetched, take just one at a time.
// Repeated animation frames must neither duplicate a request nor stop play.
{
  const calls=[]
  const jobs=['shadow','blood','rooms'].map(kind=>{
    const deferred=Promise.withResolvers()
    return {kind,ahead:()=>true,finish:deferred.resolve,prepare(){
      calls.push(kind)
      return deferred.promise
    }}
  })
  const stream=new SceneStream(jobs)
  const n={kind:'flood'}
  stream.advance({...n,wait:true})
  stream.advance({...n,complete:true})
  assert.ok(jobs.every(j=>!j.task))
  for(const [i,job] of jobs.entries()) {
    assert.ok(!stream.advance(n))
    const task=job.task
    assert.ok(task)
    for(let frame=0;frame<30;frame++) assert.ok(!stream.advance(n))
    assert.deepEqual(jobs.filter(j=>j.task),[job])
    assert.equal(stream.advance({kind:job.kind}),job)
    assert.equal(job.task,task)
    job.finish()
    await task
    assert.equal(job.ready,true)
    assert.ok(!job.task)
    assert.deepEqual(calls,jobs.slice(0,i+1).map(j=>j.kind))
  }
  assert.ok(!stream.advance(n))
  assert.equal(calls.length,3)
}

// A failed visitor preload lets car five start early. Retrying at car
// three must join that queue instead of decoding two casts at once.
{
  const order=[]
  const loading=Promise.withResolvers(), started=Promise.withResolvers()
  const visitor={kind:'shadow',ahead:()=>true,prepare(){
    order.push('visitor')
    if(order.length===1) throw Error('lost connection')
  }}
  const blood={kind:'blood',ahead:()=>true,async prepare(){
    order.push('blood starts')
    started.resolve()
    await loading.promise
    order.push('blood ready')
  }}
  const stream=new SceneStream([visitor,blood])
  const warn=console.warn
  try {
    console.warn=()=>{}
    stream.advance({kind:'flood'})
    await visitor.task
  } finally {console.warn=warn}
  assert.ok(visitor.error)
  stream.advance({kind:'flood'})
  await started.promise
  const gate=stream.advance({kind:'shadow'})
  assert.equal(gate,visitor)
  const retry=stream.start(gate)
  assert.equal(stream.start(gate),retry)
  loading.resolve()
  await Promise.all([blood.task,retry])
  assert.deepEqual(order,['visitor','blood starts','blood ready','visitor'])
  assert.ok(visitor.ready && blood.ready && !visitor.error)
  assert.ok(!stream.advance({kind:'shadow'}))
}

// Preview URLs jump straight to the requested asset even before boarding.
// Preview failures go to the loader; a new request may try again.
{
  const problem=Error('offline')
  let calls=0
  const rooms={kind:'rooms',ahead:()=>false,prepare(){if(++calls===1) throw problem}}
  const shadow={kind:'shadow',ahead:()=>true,prepare(){assert.fail('unrelated preview job')}}
  const stream=new SceneStream([shadow,rooms])
  const scene={kind:'rooms',wait:true}
  await stream.preview({kind:'quiet'})
  const warn=console.warn
  try {
    console.warn=()=>{}
    await assert.rejects(stream.preview(scene),problem)
  } finally { console.warn=warn }
  assert.equal(rooms.error,problem)
  assert.ok(!rooms.ready && !rooms.task)
  await Promise.all([stream.preview(scene),stream.preview(scene)])
  await stream.preview(scene)
  assert.ok(rooms.ready && !rooms.error && !shadow.task && !shadow.ready)
  assert.equal(calls,2)
}

// Simulate the network deadline without sleeping or running a GPU task
// under that same deadline. The clock puzzle still owns input until solved.
{
  const {setTimeout,clearTimeout,fetch}=globalThis
  const warn=console.warn
  const timers=new Set()
  let now=0
  globalThis.setTimeout=(fire,ms)=>{
    const timer={fire,ms,at:now+ms}
    timers.add(timer)
    return timer
  }
  globalThis.clearTimeout=timer=>timers.delete(timer)
  try {
    assert.equal(await downloadScene(Promise.resolve('ok')),'ok')
    assert.equal(timers.size,0)
    await assert.rejects(downloadScene(Promise.reject(Error('unavailable'))),/unavailable/)
    assert.equal(timers.size,0)

    // Slow is fine. One response can span multiple deadlines as long as
    // bytes keep arriving. Headers and empty chunks don't count as progress.
    const flush=()=>new Promise(resolve=>setImmediate(resolve))
    const advance=async ms=>{
      now+=ms
      for(const timer of timers)if(timer.at<=now)timer.fire()
      await flush()
    }
    let upstream,cancelled=false
    globalThis.fetch=async()=>new Response(new ReadableStream({
      start(c){upstream=c},
      cancel(){cancelled=true}
    }),{headers:{'content-type':'image/webp'}})
    for(const known of [false,true]) {
      const fetchStream=globalThis.fetch,updates=[]
      globalThis.fetch=async()=>{
        const r=await fetchStream()
        if(known)r.headers.set('content-length','4')
        return r
      }
      const train=bytes('car.bin',value=>updates.push(value))
      upstream.enqueue(Uint8Array.of(1,2))
      upstream.enqueue(new Uint8Array())
      await flush()
      assert.deepEqual(updates,known?[.5]:[null])
      upstream.enqueue(Uint8Array.of(3,4))
      upstream.close()
      assert.deepEqual(await train,Uint8Array.of(1,2,3,4))
      assert.deepEqual(updates,known?[.5,1]:[null,null,1])
      globalThis.fetch=fetchStream
    }
    const transfer=downloadScene(signal=>sceneFiles(signal).bytes('large.bin'))
    for(const byte of [8,9,10]) {
      await advance(44000)
      upstream.enqueue(Uint8Array.of(byte))
      await flush()
      assert.equal(timers.size,1)
      assert.equal([...timers][0].at,now+45000)
    }
    upstream.close()
    assert.deepEqual(await transfer,Uint8Array.of(8,9,10))
    assert.equal(timers.size,0)
    const stalled=downloadScene(signal=>sceneFiles(signal).file('sheet.webp').then(r=>r.blob()))
    const failed=assert.rejects(stalled,/timed out/i)
    await advance(20000)
    upstream.enqueue(Uint8Array.of(1))
    await flush()
    await advance(44999)
    upstream.enqueue(new Uint8Array())
    await flush()
    assert.ok(!cancelled)
    await advance(1)
    await failed
    assert.ok(cancelled)
    assert.equal(timers.size,0)

    // A late cached body can resolve despite cancellation. The old mesh
    // must never reach decode after the retry is allowed to start.
    const late=Promise.withResolvers(),reading=Promise.withResolvers()
    const pending=new Set(),decoded=[]
    globalThis.fetch=async(url,{signal})=>{
      if(url.endsWith('bad.json'))return new Response(null,{status:503})
      if(url.endsWith('retry.bin'))return new Response(Uint8Array.of(17))
      if(url.endsWith('cached.bin'))return {ok:true,arrayBuffer(){
        reading.resolve()
        return late.promise
      }}
      pending.add(url)
      return new Promise((_,reject)=>signal.addEventListener('abort',()=>{
        pending.delete(url)
        reject(signal.reason)
      },{once:true}))
    }
    const decode=b=>decoded.push(b[0])
    let stale
    const attempt=downloadScene(signal=>{
      const {bytes,tex,file}=sceneFiles(signal)
      stale=bytes('cached.bin').then(decode)
      return Promise.all([bytes('mesh.bin'),tex('face.webp'),file('meta.json'),stale])
    })
    await reading.promise
    assert.equal(pending.size,3)
    ;[...timers][0].fire()
    await assert.rejects(attempt,/timed out/i)
    assert.equal(pending.size,0)
    await downloadScene(signal=>sceneFiles(signal).bytes('retry.bin').then(decode))
    late.resolve(Uint8Array.of(99).buffer)
    await assert.rejects(stale,/timed out/i)
    assert.deepEqual(decoded,[17])
    await assert.rejects(downloadScene(signal=>{
      const {tex,file}=sceneFiles(signal)
      return Promise.all([tex('orphan.webp'),file('bad.json')])
    }),/bad.json 503/)
    assert.equal(pending.size,0)
    assert.equal(timers.size,0)

    const slow=Promise.withResolvers(), started=Promise.withResolvers()
    let calls=0
    const job={kind:'rooms',ahead:()=>false,prepare(){
      started.resolve()
      return downloadScene(++calls===1 ? slow.promise : Promise.resolve('retry'))
    }}
    const stream=new SceneStream([job])
    const n={kind:'rooms',puzzle:{id:'clock'}}
    assert.ok(!stream.advance(n))
    await started.promise
    assert.equal(timers.size,1)
    const [timer]=timers
    assert.equal(timer.ms,45000)
    console.warn=()=>{}
    timer.fire()
    await job.task
    assert.match(job.error.message,/timed out/i)
    assert.equal(timers.size,0)
    assert.ok(!stream.advance(n))
    n.puzzle=null
    for(let frame=0;frame<30;frame++) assert.equal(stream.advance(n),job)
    assert.equal(calls,1,'failed downloads must wait for explicit retry')
    const retry=stream.start(job)
    assert.equal(stream.start(job),retry)
    assert.ok(!job.error)
    await retry
    slow.resolve('late result')
    await slow.promise
    assert.ok(job.ready && !job.error && !job.task)
    assert.equal(calls,2)
    assert.ok(!stream.advance(n))
    assert.equal(timers.size,0)
  } finally {
    globalThis.setTimeout=setTimeout
    globalThis.clearTimeout=clearTimeout
    globalThis.fetch=fetch
    console.warn=warn
  }
}
console.log('Passed scene streaming, 45s idle cancellation, unknown-size progress, stale-body rejection, puzzle input and retry.')
