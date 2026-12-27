import { TOTAL_CARS } from './score.js'
import { questions } from './js-questions.js'

// Online timing starts at boarding. Menu time, the ending and typing a name
// are outside the run. Network traffic stays off the render and input paths.
const unavailable='This run could not be verified. Start a new journey to submit a score.'

function validReceipt(data,message) {
  if(data.action==='submit')return Number.isSafeInteger(message?.rank)&&message.rank>0
  if(typeof message?.ticket!=='string'||!message.ticket)return false
  if(data.action==='start')return typeof message.run==='string'&&message.run&&
    Number.isInteger(message.question)&&questions[message.question]
  const final=data.move.type==='cross'&&data.move.car===TOTAL_CARS&&!data.move.back
  if(!final)return message.result==null
  const result=message.result
  return Number.isSafeInteger(result?.score)&&Number.isSafeInteger(result.seconds)&&Number.isSafeInteger(result.mistakes)
}

async function send(data) {
  const body=JSON.stringify(data)
  const advice=data.action==='submit'?'Try submitting again with the same nickname.':'Start a new journey to try again.'
  const invalid='The leaderboard sent an invalid response. '+advice
  let timingRetries=0,transportRetries=0
  for(;;) {
    let failure,delay
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),9000)
    try {
      const res=await fetch('/api/scores',{
        method:'POST',credentials:'same-origin',cache:'no-store',signal:controller.signal,
        headers:{'Content-Type':'application/json'},body
      })
      if(res.status>=500) {
        await res.text()
        failure='The leaderboard is temporarily unavailable. '+advice
      } else {
        if(!res.headers.get('content-type')?.includes('application/json'))return {error:invalid}
        const message=await res.json()
        if(res.ok)return validReceipt(data,message)?message:{error:invalid}
        const wait=message?.retryAfterMs
        if(data.action!=='event'||res.status!==409||!Number.isSafeInteger(wait)||wait<1||wait>7000) {
          return {error:typeof message?.error==='string'&&message.error||invalid}
        }
        if(timingRetries++>=2)return {error:'The leaderboard could not verify this step in time. '+advice}
        delay=wait+50
      }
    } catch(e) {
      if(controller.signal.aborted||e?.name==='AbortError')failure='The leaderboard request timed out. '+advice
      else if(e instanceof SyntaxError)return {error:invalid}
      else failure='Could not reach the leaderboard. Check your connection. '+advice
    } finally { clearTimeout(timer) }
    // A delayed earlier step can compress the interval between valid moves.
    // Wait in the score queue only and replay exactly the same ticket and move.
    if(delay)await new Promise(resolve=>setTimeout(resolve,delay))
    else if(transportRetries++>=1)return {error:failure}
  }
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
    }).then(response=>response.text()).catch(()=>{})
    if(active)heartbeat=setTimeout(presence,30000)
  }
  function stop() {
    clearTimeout(heartbeat)
    document.removeEventListener('visibilitychange',presence)
  }
  const device=n.deviceHint
  let queue=send({action:'start',device}).then(message=>{
    if(!message.ticket)error=message.error||unavailable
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
