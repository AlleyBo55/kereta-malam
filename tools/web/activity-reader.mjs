// Large all-time groupings run on a read-only connection, away from the
// live score/event handler. No worker exists until the dashboard is used.
import { Worker, parentPort, workerData } from 'node:worker_threads'
import { createRequire } from 'node:module'
import { activityReader } from './activity.mjs'

if (workerData?.krlActivityFile) {
  const {DatabaseSync}=createRequire(import.meta.url)('node:sqlite')
  const db=new DatabaseSync(workerData.krlActivityFile,{readOnly:true})
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=1200')
  const read=activityReader(db)
  parentPort.on('message',({id,options,now})=>{
    try {
      db.exec('BEGIN')
      const result=read(options,now)
      db.exec('COMMIT')
      parentPort.postMessage({id,result})
    } catch(error) {
      if(db.isTransaction)db.exec('ROLLBACK')
      parentPort.postMessage({id,error:error.code || error.name})
    }
  })
}

export function dashboardReader(file) {
  let worker,timer,serial=0
  const pending=new Map()
  function close() {
    clearTimeout(timer)
    worker?.terminate()
    worker=null
    for(const item of pending.values())item.reject(Error('Activity reader closed'))
    pending.clear()
  }
  function open() {
    const w=new Worker(new URL('./activity-reader.mjs',import.meta.url),{
      workerData:{krlActivityFile:file},execArgv:[]
    })
    w.on('message',({id,result,error})=>{
      const task=pending.get(id)
      if(!task)return
      pending.delete(id)
      if(error)task.reject(Error(error))
      else task.resolve(result)
      if(!pending.size) timer=setTimeout(close,60_000).unref()
    })
    w.on('error',e=>console.warn('Activity reader:',e.message))
    w.on('exit',()=>{if(worker===w)close()})
    return w
  }
  function page(options,now) {
    clearTimeout(timer)
    if(pending.size>=8)throw Error('Activity reader busy')
    worker??=open()
    return new Promise((resolve,reject)=>{
      const id=++serial
      pending.set(id,{resolve,reject})
      worker.postMessage({id,options,now})
    })
  }
  return {page,close}
}
