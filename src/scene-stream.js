// One heavy download/decode at a time. Direct previews can start anywhere
// on the route. A missed preload only pauses the relevant scene at its door.
export class SceneStream {
  constructor(jobs) {
    this.jobs=jobs
  }
  start(job) {
    if(job.ready || job.task)return job.task
    job.error=null
    const previous=this.tail
    job.task=Promise.resolve(previous).then(job.prepare).then(()=>{
      job.ready=true
    }).catch(error=>{
      job.error=error
      console.warn('Preparing '+job.kind,error)
    }).finally(()=>{job.task=null})
    this.tail=job.task
    return job.task
  }
  async preview(n) {
    const job=this.jobs.find(j=>j.kind===n.kind)
    if(!job)return
    await this.start(job)
    if(job.error)throw job.error
  }
  advance(n) {
    if(n.wait || n.complete)return
    const current=this.jobs.find(j=>!j.ready && j.kind===n.kind)
    if(current){
      if(!current.error)this.start(current)
      return n.puzzle ? null : current
    }
    if(this.jobs.some(j=>j.task))return
    for(const j of this.jobs) {
      if(!j.ready && !j.error && j.ahead(n)) {
        this.start(j)
        break
      }
    }
  }
}

// Only actual bytes read by this attempt extend its deadline. Pass the same
// chunks through to the native blob/JSON/arrayBuffer consumer without cloning
// the response or accumulating a second copy of large meshes.
const progress=new WeakMap()
export function watchSceneResponse(response,signal,onBytes) {
  if(typeof TransformStream!=='function' || typeof response.body?.pipeThrough!=='function' ||
      (!onBytes && !progress.has(signal)))return response
  const body=response.body.pipeThrough(new TransformStream({
    transform(chunk,out) {
      if(chunk.byteLength) {
        progress.get(signal)?.()
        onBytes?.(chunk.byteLength)
      }
      out.enqueue(chunk)
    }
  }),{signal})
  return new Response(body,{headers:response.headers})
}

// A stalled asset connection must leave a usable retry path at the door.
// Asset loaders receive one signal per attempt. Cancel siblings on the first
// failure too, before the queue can admit a retry. A JS import is a plain
// promise and has no cancellation API. GPU work stays outside this deadline.
export async function downloadScene(request) {
  const controller=new AbortController()
  const {signal}=controller
  let timer
  const deadline=new Promise((_,reject)=>{
    const arm=()=>{
      clearTimeout(timer)
      timer=setTimeout(()=>reject(Error('Scene download timed out')),45000)
    }
    if(typeof request==='function')progress.set(signal,arm)
    arm()
  })
  try {
    const pending=typeof request==='function'?request(signal):request
    return await Promise.race([pending,deadline])
  } catch(error) {
    controller.abort(error)
    throw error
  } finally {
    progress.delete(signal)
    clearTimeout(timer)
  }
}
