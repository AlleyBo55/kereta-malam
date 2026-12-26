// node tools/web/check-activity.mjs
// Use isolated databases, an ephemeral loopback port and a simulated clock.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { questions } from '../../src/js-questions.js'
import { scoreFor } from '../../src/score.js'
import { createLeaderboard } from './leaderboard.mjs'

const dir=mkdtempSync(join(tmpdir(),'krl-activity-'))
const file=join(dir,'test.sqlite')
const startTime=Date.UTC(2026,0,1)
let clock=startTime
let handle=createLeaderboard(file,()=>clock)
const server=createServer((req,res)=>handle(req,res))
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const origin='http://127.0.0.1:'+server.address().port
const agent='KRL-Test-Browser/1.0'
const headers={origin,'user-agent':agent}
const get=(query='',extra={})=>fetch(origin+'/api/activity'+query,{headers:{...headers,...extra}})
async function activity({group='stage',scope='all',status='all',page=1}={}) {
  const res=await get('?'+new URLSearchParams({group,scope,status,page}))
  assert.equal(res.status,200)
  assert.match(res.headers.get('cache-control'),/no-store/)
  const data=await res.json()
  assert.equal(data.page,page)
  assert.equal(data.pageSize,20)
  assert.equal(data.rows.length,Math.min(20,Math.max(0,data.total-20*(page-1))))
  const text=JSON.stringify(data)
  assert.doesNotMatch(text,/"(?:run_id|owner|visitor|ticket|cookie|state|question|ip|userAgent)"\s*:/i)
  assert.ok(!text.includes(agent) && !text.includes('127.0.0.1'))
  for(const row of data.rows) {
    if(group==='named') assert.ok(row.name)
    else {
      assert.ok(row.label && row.journeys>0)
      for(const field of ['id','name','device','country','city','score','startedAt','lastSeen','seconds']) {
        assert.ok(!(field in row),'aggregate leaked an individual field: '+field)
      }
    }
  }
  return data
}
async function post(cookie,body,status=200) {
  const res=await fetch(origin+'/api/scores',{method:'POST',
    headers:{...headers,cookie,'Content-Type':'application/json'},body:JSON.stringify(body)})
  const data=await res.json()
  assert.equal(res.status,status,body.action+' returned '+res.status+' '+(data.error??''))
  return {data,cookie:res.headers.get('set-cookie')?.split(';')[0]}
}
async function board(cookie='',device='tablet') {
  const {data,cookie:owner}=await post(cookie,{action:'start',device},201)
  assert.ok(owner)
  const {run,question}=data
  let ticket=data.ticket
  const presence=active=>({action:'presence',run,ticket,active})
  const submit=name=>({action:'submit',run,ticket,name})
  async function event(move) {
    const response=await post(owner,{action:'event',run,ticket,move})
    assert.notEqual(response.data.ticket,ticket)
    ticket=response.data.ticket
  }
  return {cookie:owner,question,event,presence,submit}
}

// Simulate a previous installation with 201 submissions, including one
// whose verification state still exists, plus an interrupted puzzle.
function legacy(file) {
  const old=new DatabaseSync(file)
  try {
    old.exec(`CREATE TABLE runs(id INTEGER PRIMARY KEY,run_id TEXT UNIQUE,name TEXT,
      score INTEGER,mistakes INTEGER,seconds INTEGER,submitted_at INTEGER) STRICT;
      CREATE TABLE journeys(run_id TEXT PRIMARY KEY,owner TEXT,expires INTEGER,state TEXT) STRICT;
      BEGIN;`)
    const save=old.prepare('INSERT INTO runs VALUES(?,?,?,8900,0,200,?)')
    for(let i=1;i<=201;i++)save.run(i,'run'+i,'Player '+i,startTime/1000)
    const begin=old.prepare('INSERT INTO journeys VALUES(?,?,?,?)')
    const state={started:startTime-200000,last:startTime,mistakes:0}
    begin.run('run1','one',startTime+86400000,JSON.stringify({...state,cleared:7,solved:3,result:{score:8900}}))
    begin.run('unfinished','two',startTime+86400000,JSON.stringify({...state,cleared:3,solved:0,puzzle:'route'}))
    old.exec('COMMIT')
  } finally { old.close() }
}

try {
  assert.equal((await activity()).total,0)
  for(const query of ['?page=0','?page=-1','?page=1.5','?status=unknown','?scope=unknown','?group=unknown']) {
    assert.equal((await get(query)).status,400)
  }
  for(const extra of [{origin:'https://example.org'},{'x-forwarded-for':'192.0.2.1'}]) {
    assert.equal((await get('',extra)).status,403)
  }
  assert.equal((await fetch(origin+'/api/activity',{method:'POST',headers})).status,405)
  const a=await board(), b=await board('','phone')
  const first=await activity()
  assert.equal(first.total,1)
  assert.equal(first.rows[0].journeys,2)
  assert.equal(first.rows[0].car,1)
  assert.equal(first.summary.online,2)
  assert.equal(first.summary.recent,2)
  assert.equal(first.summary.anonymous,2)
  assert.equal(first.summary.submitted,0)
  assert.equal((await activity({group:'named'})).total,0)
  assert.equal((await activity({scope:'submitted'})).total,0)
  assert.deepEqual((await (await get()).json()).rows,first.rows)
  const devices=(await activity({group:'device'})).rows
  assert.ok(devices.some(row=>/tablet/i.test(row.label)))
  assert.ok(devices.some(row=>/phone/i.test(row.label)))
  for(const group of ['city','country']) {
    const {rows}=await activity({group,scope:'anonymous'})
    assert.equal(rows[0].label,'Unknown')
    assert.equal(rows[0].journeys,2)
  }
  for(const player of [a,b]) {
    const {run,ticket}=player.presence(true)
    for(const value of [run,ticket,player.cookie.split('=')[1]])assert.ok(!JSON.stringify(first).includes(value))
  }

  // Presence cannot change the score or invalidate the next game action.
  const hidden=a.presence(false)
  await post(a.cookie,{...hidden,active:'yes'},400)
  await post(a.cookie,{...hidden,score:11000},400)
  await post(b.cookie,hidden,410)
  assert.equal((await activity({status:'online'})).rows[0].online,2)
  await post(a.cookie,hidden)
  assert.equal((await activity({status:'online'})).rows[0].journeys,1)
  assert.equal((await activity({status:'unfinished'})).rows[0].journeys,2)
  await post(a.cookie,a.presence(true))

  // Advance both players in lockstep for identical scores, times and mistakes.
  async function step(move,ms,car,score,stage) {
    clock+=ms
    for(const player of [a,b]) await player.event(typeof move==='function'?move(player):move)
    const {rows}=await activity()
    assert.equal(rows.length,1)
    assert.equal(rows[0].journeys,2)
    assert.equal(rows[0].car,car)
    assert.equal(rows[0].averageScore,score)
    assert.equal(rows[0].bestScore,score)
    if(stage)assert.match(rows[0].label,stage)
  }
  const cross=car=>({type:'cross',car,back:false})
  const answer=(id,input)=>({type:'answer',id,input})
  await step(cross(1),10000,2,1000)
  await post(a.cookie,hidden,409)
  await step({type:'packet'},2500,2,1000,/Indomie collected/i)
  await step(cross(2),10000,3,2000)
  await step({type:'gift'},3000,3,3000,/Indomie shared/i)
  await step(cross(3),10000,4,3000,/Route/i)
  await step(answer('route',['Kebayoran','Pondok Ranji','Jurangmangu']),1500,4,4250)
  await step(cross(4),10000,5,5250)
  await step({type:'garpit'},5700,5,6250,/GarPit shared/i)
  await step(cross(5),10000,6,6250,/JavaScript/i)
  await step(player=>answer('javascript',[questions[player.question].answer]),1500,6,7500)
  await step(cross(6),10000,7,8500,/Time clock/i)
  await step(answer('clock',[...'2336']),1500,7,9750,/office/i)
  const seconds=Math.ceil((clock+10000-startTime)/1000)
  const score=scoreFor(0,seconds,7,3,true,true)
  await step(cross(7),10000,7,score,/Sudimara/)
  await post(a.cookie,a.presence(true),409)
  const completed=await activity({status:'finished'})
  assert.equal(completed.summary.online,0)
  assert.equal(completed.summary.recent,2)
  assert.equal(completed.rows[0].finished,2)
  assert.equal((await activity({group:'named'})).total,0)
  assert.equal((await post(a.cookie,a.submit('Kai'),201)).data.rank,1)
  assert.equal((await post(a.cookie,a.submit('Kai'))).data.rank,1)
  assert.equal((await activity({scope:'anonymous'})).rows[0].journeys,1)
  assert.equal((await activity({scope:'submitted'})).rows[0].journeys,1)
  assert.equal((await activity({group:'named',scope:'anonymous'})).total,0)
  assert.equal((await post(b.cookie,b.submit('Rani'),201)).data.rank,2)
  handle.close()
  const scores=await (await fetch(origin+'/api/scores')).json()
  assert.deepEqual(scores.scores.map(r=>[r.name,r.score,r.seconds]),[['Kai',score,seconds],['Rani',score,seconds]])
  assert.ok(scores.scores.every(row=>!('city' in row || 'country' in row || 'device' in row)))
  const named=await activity({group:'named'})
  assert.deepEqual(named.rows.map(r=>r.name).sort(),['Kai','Rani'])
  for(const row of named.rows) {
    assert.equal(row.status,'finished')
    assert.equal(row.seconds,seconds)
    assert.equal(row.score,score)
    assert.equal(row.startedAt,startTime)
    assert.equal(row.lastSeen,clock)
    assert.equal(row.country,null)
    assert.equal(row.city,null)
    assert.ok(row.device)
  }

  // Two tabs are two journeys, but only one active browser.
  const c=await board(a.cookie)
  await board(a.cookie)
  const tabs=await activity({status:'online'})
  assert.equal(tabs.summary.online,1)
  assert.equal(tabs.rows[0].online,2)
  assert.equal(tabs.summary.recent,2)
  clock+=90000
  assert.equal((await activity({status:'online'})).rows[0].online,2)
  clock++
  assert.equal((await activity({status:'online'})).total,0)
  await post(c.cookie,c.presence(true))
  assert.equal((await activity({status:'online'})).rows[0].online,1)
  clock+=86400001
  await post(c.cookie,c.presence(true),410)
  assert.equal((await activity({status:'recent'})).total,0)
  await board() // Purge expired credentials and retain anonymous history.
  handle.close()
  const guests=await activity({scope:'anonymous',status:'unfinished'})
  assert.equal(guests.rows[0].journeys,3)
  assert.equal(guests.rows[0].online,1)
  assert.equal(guests.summary.journeys,5)
  assert.equal(guests.summary.anonymous,3)
  assert.equal(guests.summary.submitted,2)
  handle.close()
  const bytes=readFileSync(file)
  for(const raw of ['127.0.0.1',agent,a.cookie.split('=')[1]])assert.ok(!bytes.includes(raw))

  // Tied timestamps and scores must stay stable across all pages. The
  // operator sees 201 names, while the public board stops at rank 200.
  const oldFile=join(dir,'legacy.sqlite')
  legacy(oldFile)
  handle=createLeaderboard(oldFile,()=>clock)
  const migrated=await activity({scope:'anonymous'})
  assert.equal(migrated.total,1)
  assert.equal(migrated.rows[0].car,4)
  assert.match(migrated.rows[0].label,/Route/)
  handle.close()
  // Model more than one page of places without depending on a geo database.
  const db=new DatabaseSync(oldFile)
  try {
    db.exec("UPDATE activity SET city='Place '||(id%21),country='Indonesia' WHERE submitted=1")
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  } finally { db.close() }
  const places=[]
  for(const page of [1,2]) {
    const cities=await activity({group:'city',scope:'submitted',page})
    assert.equal(cities.total,21)
    places.push(...cities.rows)
  }
  assert.equal(new Set(places.map(row=>row.label)).size,21)
  assert.equal(places.reduce((n,row)=>n+row.journeys,0),201)
  const names=new Set(),top=[]
  for(let page=1;page<=11;page++) {
    const history=await activity({group:'named',page})
    assert.equal(history.total,201)
    assert.equal(history.summary.journeys,202)
    assert.equal(history.summary.finished,201)
    assert.equal(history.summary.anonymous,1)
    assert.equal(history.summary.submitted,201)
    for(const row of history.rows)names.add(row.name)
    const standings=await (await fetch(origin+'/api/scores?offset='+(page-1)*20)).json()
    assert.equal(standings.total,200)
    top.push(...standings.scores.map(row=>row.name))
  }
  assert.equal(names.size,201)
  assert.deepEqual(top,Array.from({length:200},(_,i)=>'Player '+(i+1)))
} finally {
  await new Promise(resolve=>server.close(resolve))
  handle.close()
  rmSync(dir,{recursive:true,force:true})
}
console.log('Passed tied scores, anonymous groups, progress, presence, expiry and 201-player history.')
