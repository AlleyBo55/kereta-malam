import { TOTAL_CARS } from './score.js'
import { questions } from './js-questions.js'

// Online timing starts at boarding. Menu time, the ending and typing a name
// are outside the run. Network traffic stays off the render and input paths.
const unavailable='This run could not be verified. Start a new journey to submit a score.'

async function send(data) {
  const body=JSON.stringify(data)
  for(let retry=0;retry<2;retry++) {
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),9000)
    try {
      const res=await fetch('/api/scores',{
        method:'POST',credentials:'same-origin',cache:'no-store',signal:controller.signal,
        headers:{'Content-Type':'application/json'},body
      })
      if(!res.headers.get('content-type')?.includes('application/json'))return {error:unavailable}
      const message=await res.json()
      if(res.ok)return message
      if(res.status<500)return {error:message.error||unavailable}
    } catch {
      // The server accepts an identical retry after a lost acknowledgement.
    } finally { clearTimeout(timer) }
  }
  return {error:'Could not reach the leaderboard. Check your connection and try again.'}
}

export function startRankedRun(n) {
  if(n.preview || typeof location==='undefined' || location.protocol==='file:' || globalThis.__assets)return null
  const started=performance.now()
  const elapsed=()=>Math.min(86400,Math.max(1,Math.ceil((performance.now()-started)/1000)))
  let frozen=0,proof,official,error,heartbeat,paused=false
  // Keep these best-effort updates out of the ordered score queue. They
  // carry no position or score and never run from the render loop.
  function presence() {
    clearTimeout(heartbeat)
    if(!proof || frozen || error || elapsed()>=86400)return
    const active=!document.hidden && !paused
    fetch('/api/scores',{
      method:'POST',credentials:'same-origin',keepalive:!active,
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'presence',run:proof.run,ticket:proof.ticket,active})
    }).catch(()=>{})
    if(active)heartbeat=setTimeout(presence,30000)
  }
  function stop() {
    clearTimeout(heartbeat)
    document.removeEventListener('visibilitychange',presence)
  }
  const device=n.deviceHint
  let queue=send({action:'start',device}).then(message=>{
    if(!message.run||!message.ticket||!Number.isInteger(message.question)||!questions[message.question])error=message.error||unavailable
    else {
      proof=message
      if(frozen)return
      document.addEventListener('visibilitychange',presence)
      if(document.hidden || paused)presence()
      else heartbeat=setTimeout(presence,30000)
    }
  })
  function event(move) {
    if(error||frozen)return
    queue=queue.then(async()=>{
      if(error)return
      const receipt=await send({action:'event',run:proof.run,ticket:proof.ticket,move})
      if(!receipt.ticket){error=receipt.error||unavailable;stop();return}
      proof.ticket=receipt.ticket
      if(receipt.result)official=receipt.result
      else if(document.hidden || paused)presence()
    })
  }
  return {
    setPaused(value){paused=value;presence()},
    get seconds(){return official?.seconds||frozen||elapsed()},
    cross(state,back) {
      const car=state.cleared+1
      event({type:'cross',car,back})
      if(car===TOTAL_CARS&&!back){frozen=elapsed();stop()}
    },
    mark(type){event({type})},
    get question(){return proof?.question},
    answer(puzzle){event({type:'answer',id:puzzle.id,input:puzzle.input.slice()})},
    async result(){
      await queue
      return official||{error:error||unavailable}
    },
    async submit(name){
      await queue
      if(!official)return {error:error||unavailable}
      return send({action:'submit',run:proof.run,ticket:proof.ticket,name})
    }
  }
}
