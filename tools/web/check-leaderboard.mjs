// Each test creates a separate disposable database and advances a private
// monotonic clock. No access to the live board or the production server.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { scoreFor, timeBonus } from '../../src/score.js'
import { questions } from '../../src/js-questions.js'
import { makePuzzle } from '../../src/puzzles.js'
import { startRankedRun } from '../../src/ranked-run.js'
import { createLeaderboard } from './leaderboard.mjs'

assert.equal(questions.length,50)
for(const [index,question] of questions.entries()){
  const p=makePuzzle(5,index)
  assert.equal(p.question,index)
  assert.equal(p.id,'javascript')
  assert.equal(typeof question.answer,'string')
  assert.deepEqual(p.answer,[question.answer])
  assert.ok(p.choices.includes(question.answer))
  assert.deepEqual([...p.choices].sort(),[...question.choices].sort())
}

assert.equal(timeBonus(100),200)
assert.equal(timeBonus(101),199)
assert.equal(timeBonus(500),86)
assert.equal(timeBonus(999),53)
assert.equal(timeBonus(1260),36)
assert.equal(timeBonus(1800),0)
assert.equal(scoreFor(0,100,7,3,true,true),10950)
assert.equal(scoreFor(1,101,7,3,true,true),10699)

const dir=mkdtempSync(join(tmpdir(),'krl-board-'))
const dbFile=name=>join(dir,name+'.sqlite')
function seed(file,version,count=1) {
  const old=new DatabaseSync(file)
  const gift=version>=2?',gift INTEGER NOT NULL DEFAULT 1':''
  const garpit=version>=3?',garpit INTEGER NOT NULL DEFAULT 1':''
  const min=version===0?100:0, max=version===3?11000:10000
  old.exec(`CREATE TABLE runs (id INTEGER PRIMARY KEY,run_id TEXT UNIQUE,name TEXT,
    score INTEGER CHECK(score BETWEEN ${min} AND ${max}),mistakes INTEGER,seconds INTEGER,
    submitted_at INTEGER${gift}${garpit}) STRICT;
    CREATE INDEX standings ON runs(score DESC,mistakes,seconds,id);`)
  const insert=old.prepare('INSERT INTO runs(id,run_id,name,score,mistakes,seconds,submitted_at) VALUES(?,?,?,?,?,?,?)')
  old.exec('BEGIN')
  for(let i=0;i<count;i++)insert.run(i+41,randomUUID(),'Old run',count===1?min:max,i===0?0:1,i===0?201:200,129)
  old.exec('COMMIT')
  old.close()
}

async function exercise(file,check) {
  let clock=10000
  const handle=createLeaderboard(file,()=>clock)
  const server=createServer(handle)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const origin='http://127.0.0.1:'+server.address().port
  const url=origin+'/api/scores'
  let cookie=''
  const get=async query=>fetch(url+query)
  const post=async (body,headers={})=>{
    const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',origin,cookie,...headers},
      body:typeof body==='string'?body:JSON.stringify(body)})
    const data=await res.json()
    return {status:res.status,data,headers:res.headers}
  }
  const tick=ms=>{clock+=ms}
  const start=async ()=>{
    const response=await post({action:'start'})
    assert.equal(response.status,201,JSON.stringify(response.data))
    const set=response.headers.get('set-cookie')
    assert.match(set,/HttpOnly; SameSite=Strict; Path=\/api\/scores/)
    cookie=set.split(';')[0]
    const {run,question}=response.data
    assert.deepEqual(Object.keys(response.data).sort(),['question','run','ticket'])
    assert.ok(Number.isInteger(question) && question>=0 && question<questions.length)
    let ticket=response.data.ticket
    const envelope=move=>({action:'event',run,ticket,move})
    const event=async (move,ms=0)=>{
      tick(ms)
      const input=envelope(move)
      const {data,status}=await post(input)
      assert.equal(status,200,JSON.stringify({move,data}))
      assert.notEqual(data.ticket,ticket)
      ticket=data.ticket
      return {input,data}
    }
    const cross=(car,ms=10000,back=car===5)=>event({type:'cross',car,back},ms)
    const answer=(id,input,ms=1500)=>event({type:'answer',id,input},ms)
    const submission=name=>({action:'submit',run,ticket,name})
    async function reachCarFive(wrong=false,gifts=false){
      if(gifts)await event({type:'packet'},2500)
      await cross(2)
      if(gifts)await event({type:'gift'},3000)
      await cross(3)
      const route=['Kebayoran','Pondok Ranji','Jurangmangu']
      if(wrong)await answer('route',route.slice().reverse())
      await answer('route',route)
      if(wrong)await cross(4,4500,true)
      await cross(4)
    }
    async function finishFromCarSix(){
      await cross(6)
      await answer('clock',[...'2336'])
      return cross(7)
    }
    async function finishFromQuestion(){
      await answer('javascript',[questions[question].answer])
      return finishFromCarSix()
    }
    async function finish(wrong=false,gifts=true){
      await reachCarFive(wrong,gifts)
      if(gifts)await event({type:'garpit'},5700)
      await cross(5)
      return finishFromQuestion()
    }
    return {run,question,event,cross,answer,envelope,submission,finish,reachCarFive,finishFromQuestion,finishFromCarSix}
  }
  try {
    await check({get,post,start,tick,close:handle.close,url})
  } finally {
    await new Promise(resolve=>server.close(resolve))
    handle.close()
  }
}

try {
  for(let version=0;version<4;version++){
    const file=dbFile('schema'+version)
    seed(file,version)
    await exercise(file,async ({get,start,post,tick,close})=>{
      const old=(await (await get('')).json()).scores[0]
      assert.deepEqual([old.score,old.gift,old.garpit],[version===0?100:0,version>=2,version>=3])
      const a=await start()
      await a.cross(1)
      const {data,input}=await a.finish()
      assert.deepEqual(data.result,{score:scoreFor(0,86,7,3,true,true),gift:true,garpit:true,seconds:86,mistakes:0})
      close()
      tick(8000)
      assert.deepEqual((await post(input)).data,data,'last ack can be recovered after reopening the DB')
      const save=a.submission('  Kai   A  ')
      const saved=await post(save)
      assert.equal(saved.status,201)
      assert.equal(saved.data.rank,1)
      assert.equal(saved.data.result.seconds,86)
      assert.equal((await post(save)).status,200)
      assert.equal((await post({...save,name:'Changed'})).status,409)
      assert.equal((await post({...save,score:11000})).status,400)
      const b=await start()
      await b.cross(1)
      await b.finish()
      const duplicate=await post(b.submission('Kai A'))
      assert.equal(duplicate.status,201)
      assert.equal(duplicate.data.rank,2)
      assert.equal(duplicate.data.total,3)
      const board=await (await get('')).json()
      assert.deepEqual(board.scores.map(s=>s.name),['Kai A','Kai A','Old run'])
      assert.ok(board.scores.every(s=>!s.run_id&&!s.ticket&&!s.id))
    })
    const db=new DatabaseSync(file,{readOnly:true})
    assert.equal(db.prepare('SELECT submitted_at FROM runs WHERE id=41').get().submitted_at,129)
    assert.equal(db.prepare('SELECT SUM(verified) as n FROM runs').get().n,2)
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    db.close()
  }

  // Declining and walking past send the same events. The near and far
  // gangways have different travel times, but both require the JS answer.
  await exercise(dbFile('car-five'),async ({start,post,tick})=>{
    for(const back of [true,false]) for(const give of [false,true]){
      const play=await start()
      await play.cross(1)
      await play.reachCarFive()
      if(give)await play.event({type:'garpit'},4200)
      const delay=give ? 5400 : back ? 2600 : 6600
      tick(delay-1)
      const exit=play.envelope({type:'cross',car:5,back})
      const early=await post(exit)
      assert.equal(early.status,409,'car five exited too early')
      assert.equal(early.data.retryAfterMs,1)
      await play.cross(5,1,back)
      tick(10000)
      const skip=play.envelope({type:'cross',car:6,back:false})
      assert.equal((await post(skip)).status,409,'JavaScript puzzle still required')
      const {data}=await play.finishFromQuestion()
      const result=data.result
      assert.equal(result.garpit,give)
      assert.equal(result.mistakes,0)
      assert.equal(result.score,scoreFor(0,result.seconds,7,3,false,give))
      const saved=await post(play.submission('Car Five'))
      assert.equal(saved.status,201)
      assert.deepEqual(saved.data.result,result)
    }
  })

  await exercise(dbFile('challenge'),async ({start,post,tick,close})=>{
    assert.equal((await post({action:'start',question:1})).status,400)
    const play=await start()
    await play.cross(1)
    await play.reachCarFive()
    await play.cross(5)
    const {answer,choices}=questions[play.question]
    const move={type:'answer',id:'javascript',input:[answer]}
    const early=await post(play.envelope(move))
    assert.equal(early.status,409,'instant answer')
    assert.equal(early.data.retryAfterMs,80)
    for(const invalid of [
      {...move,question:(play.question+1)%questions.length},
      {...move,id:'knocks',input:['Left','Right','Left','Left','Right']},
      {...move,input:answer}, {...move,input:[]}, {...move,input:[answer,answer]},
      {...move,input:['not a listed output']}
    ]){
      const malformed=await post(play.envelope(invalid))
      assert.equal(malformed.status,409)
      assert.equal(malformed.data.retryAfterMs,undefined)
    }
    tick(1000)
    const wrong=choices.find(v=>v!==answer)
    assert.equal(typeof wrong,'string')
    const attempt=await play.answer('javascript',[wrong])
    close()
    assert.deepEqual((await post(attempt.input)).data,attempt.data,'one mistake per attempt across retries')
    tick(10000)
    assert.equal((await post(play.envelope({type:'cross',car:6,back:false}))).status,409)
    const {data:{result}}=await play.finishFromQuestion()
    assert.equal(result.mistakes,1)
    assert.equal(result.score,scoreFor(1,result.seconds,7,3,false,false))
  })

  // A browser already in the train before the update can finish its original
  // challenge. A new journey has no way to request that assignment.
  const legacyFile=dbFile('legacy-journey')
  await exercise(legacyFile,async ({start,close})=>{
    const play=await start()
    await play.cross(1)
    await play.reachCarFive()
    close()
    const db=new DatabaseSync(legacyFile)
    const state=JSON.parse(db.prepare('SELECT state FROM journeys WHERE run_id=?').get(play.run).state)
    delete state.question
    state.taps=['Left','Right','Right','Left','Right']
    db.prepare('UPDATE journeys SET state=? WHERE run_id=?').run(JSON.stringify(state),play.run)
    db.close()
    await play.cross(5)
    await play.answer('knocks',state.taps.slice().reverse())
    const {data:{result}}=await play.finishFromCarSix()
    assert.equal(result.mistakes,0)
  })

  const large=dbFile('large')
  seed(large,3,220)
  await exercise(large, async ({get,start,post})=>{
    const all=await (await get('?limit=200')).json()
    assert.equal(all.scores.length,200)
    assert.equal(all.total,200)
    assert.equal(all.scores[0].seconds,200,'time wins before error count')
    assert.equal(all.scores[0].mistakes,1)
    assert.equal((await (await get('?offset=195&limit=20')).json()).scores.length,5)
    assert.equal((await (await get('?offset=200')).json()).scores.length,0)
    for(const bad of ['?limit=201','?offset=201','?offset=-1','?limit=abc','?offset=2.5'])assert.equal((await get(bad)).status,400)
    const play=await start()
    await play.cross(1)
    const {data}=await play.finish(true,false)
    assert.equal(data.result.mistakes,2)
    assert.equal(data.result.gift,false)
    assert.equal(data.result.garpit,false)
    const saved=await post(play.submission('Jalan'))
    assert.equal(saved.data.rank,221)
    assert.equal(saved.data.total,200)
    assert.equal(saved.data.scores.length,200)
  })
  const db=new DatabaseSync(large,{readOnly:true})
  assert.equal(db.prepare('SELECT count(*) AS n FROM runs').get().n,221)
  db.close()

  await exercise(dbFile('rules'),async ({start,post,tick,get})=>{
    assert.equal((await post({name:'Direct',score:1000,mistakes:0,seconds:100,runId:randomUUID()})).status,400)
    assert.equal((await post({action:'start'},{origin:'https://example.org'})).status,403)
    assert.equal((await post({action:'start'},{'sec-fetch-site':'cross-site'})).status,403)
    assert.equal((await post({action:'start'},{'content-type':'text/plain'})).status,415)
    assert.equal((await post('!')).status,400)
    assert.equal((await post('x'.repeat(1100))).status,413)
    const a=await start()
    const first={type:'cross',car:1,back:false}
    assert.equal((await post(a.submission('Kai'))).status,409)
    const early=await post(a.envelope(first))
    assert.equal(early.status,409,'too fast')
    assert.equal(early.data.retryAfterMs,6200)
    assert.equal((await post(a.envelope({...first,car:3}))).data.retryAfterMs,undefined)
    tick(8300)
    assert.equal((await post(a.envelope(first),{cookie:''})).status,403)
    assert.equal((await post(a.envelope(first),{cookie:'krl_board='+'a'.repeat(43)})).status,410)
    assert.equal((await post(a.envelope({...first,car:3}))).status,409)
    assert.equal((await post(a.envelope({...first,back:'false'}))).status,409)
    const ack=await a.event(first)
    assert.deepEqual((await post(ack.input)).data,ack.data)
    const wrongTicket=await post({...ack.input,move:{type:'packet'}})
    assert.equal(wrongTicket.status,409)
    assert.equal(wrongTicket.data.retryAfterMs,undefined)
    const packet=await post(a.envelope({type:'packet'}))
    assert.equal(packet.status,409,'item before reachable')
    assert.equal(packet.data.retryAfterMs,1800)
    await a.cross(2)
    const missingPacket=await post(a.envelope({type:'gift'}))
    assert.equal(missingPacket.status,409)
    assert.equal(missingPacket.data.retryAfterMs,undefined)
    await a.cross(3)
    assert.equal((await post(a.envelope({type:'cross',car:4,back:false}))).status,409)
    assert.equal((await post(a.envelope({type:'answer',id:'route',input:['x','y','z']}))).status,409)
    assert.equal((await post(a.submission('<img src=x>'))).status,400)
    assert.equal((await post(a.submission(' '.repeat(10)))).status,400)
    assert.equal((await post(a.submission('a'.repeat(21)))).status,400)
    tick(86400001)
    assert.equal((await post(a.submission('Late'))).status,410)
    assert.equal((await (await get('')).json()).total,0)
    for(let i=0;i<10;i++)await start()
    assert.equal((await post({action:'start'})).status,429)
    tick(60000)
    await start()
  })

  // Run the actual client queue against the local SQLite server. A 2.8 s
  // delay on the route answer leaves only 6.2 s until car four's exit.
  await exercise(dbFile('jitter'),async ({url,tick})=>{
    const rawFetch=globalThis.fetch
    globalThis.location=new URL(url)
    globalThis.document={hidden:false,addEventListener(){},removeEventListener(){}}
    try {
      const exits=[],submissions=[]
      let cookie=''
      globalThis.fetch=async (path,options)=>{
        const {action,move}=JSON.parse(options.body)
        if(move?.type==='answer')tick(move.id==='route'?5300:2500)
        else if(move?.car===4){
          tick(exits.length?400:6200)
          exits.push(options.body)
        } else if(move)tick(9000)
        const headers={...options.headers,origin:location.origin,cookie}
        const response=await rawFetch(new URL(path,url),{...options,headers})
        if(action==='start')cookie=response.headers.get('set-cookie').split(';')[0]
        if(action==='submit'){
          submissions.push(options.body)
          if(submissions.length===1){
            await response.text()
            throw new DOMException('Acknowledgement lost','AbortError')
          }
        }
        return response
      }
      const run=startRankedRun({deviceHint:'desktop'})
      await run.result()
      for(let car=1;car<=7;car++){
        run.cross({cleared:car-1},false)
        const p=makePuzzle(car,run.question)
        if(p)run.answer({...p,input:p.answer})
      }
      const result=await run.result()
      assert.equal(exits.length,2)
      assert.equal(exits[0],exits[1])
      assert.equal(result.seconds,71)
      assert.equal(result.score,scoreFor(0,71))
      const saved=await run.submit('Kai')
      assert.equal(saved.rank,1)
      assert.equal(saved.total,1)
      assert.equal(submissions.length,2)
      assert.equal(submissions[0],submissions[1])

      for(const body of ['{}','null','{"rank":0}','{']){
        globalThis.fetch=async ()=>new Response(body,{headers:{'Content-Type':'application/json'}})
        assert.match((await run.submit('Kai')).error,/invalid response/)
      }
      let aborted=0
      globalThis.fetch=async ()=>{aborted++;throw new DOMException('Timeout','AbortError')}
      assert.match((await run.submit('Kai')).error,/timed out/)
      assert.equal(aborted,2)

      for(const retryAfterMs of [undefined,0,7001,1]){
        let attempts=0
        globalThis.fetch=async (_,options)=>{
          if(JSON.parse(options.body).action==='start')return Response.json({run:randomUUID(),ticket:'a'.repeat(43),question:0})
          attempts++
          return Response.json({error:'Conflict',retryAfterMs},{status:409})
        }
        const conflict=startRankedRun({deviceHint:'desktop'})
        conflict.cross({cleared:0},false)
        assert.ok((await conflict.result()).error)
        assert.equal(attempts,retryAfterMs===1?3:1)
      }
    } finally {
      globalThis.fetch=rawFetch
      delete globalThis.document
      delete globalThis.location
    }
  })
} finally {
  rmSync(dir,{recursive:true,force:true})
}
console.log('Passed migrations, complete runs, duplicate scores, top 200, clock, 50 JavaScript questions, session and network retry checks.')
