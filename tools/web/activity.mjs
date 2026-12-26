// One durable, read-only-to-the-dashboard snapshot per ranked journey.
// Verification tickets and answers stay in the separate, expiring journeys table.
import { createHash } from 'node:crypto'
import { scoreFor, TOTAL_CARS } from '../../src/score.js'

const day=86_400_000, onlineWindow=90_000, pageSize=20
const stages=['Palmerah','Flooded car','Woman in white','Broken windows','Pocong','Empty seats','Pulang office']
const puzzles={route:'Route puzzle',javascript:'JavaScript puzzle',knocks:'Window taps',clock:'Time clock puzzle'}

function progress(state) {
  const {cleared,solved,mistakes,gift,garpit,packet,result,puzzle}=state
  const car=Math.min(TOTAL_CARS,cleared+1)
  let stage=puzzles[puzzle] || stages[car-1]
  if(result) stage='Sudimara'
  else if(car===2 && packet) stage='Indomie collected'
  else if(car===3 && gift) stage='Indomie shared'
  else if(car===5 && garpit) stage='GarPit shared'
  const score=result?.score ?? scoreFor(mistakes,0,cleared,solved,gift,garpit)
  return {car,stage,score}
}

// Restrict private history to the operator on this computer. A loopback
// connection through a reverse proxy does not qualify as a local request.
export function localActivity(req) {
  const h=req.headers
  return ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
    && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(h.host || '')
    && !Object.keys(h).some(k=>/^(?:forwarded$|x-forwarded-|via$|x-real-ip$|cf-connecting-ip$)/.test(k))
}

const filters={
  all:'1',
  online:'a.active=1 AND a.last_seen>=?',
  recent:'a.last_seen>=?',
  finished:'a.finished=1',
  unfinished:'a.finished=0'
}
// All unsubmitted journeys are counted in groups. A published nickname
// is required for the individual list, including when filtering by status.
const groups={
  stage:'a.stage',
  device:"coalesce(a.device,'Unknown')",
  country:"coalesce(a.country,'Unknown')",
  city:"coalesce(a.city || coalesce(', ' || a.country,''),'Unknown')",
  named:null
}
const scopes={all:'1',anonymous:'a.submitted=0',submitted:'a.submitted=1'}
export function activityQuery(params) {
  const status=params.get('status') ?? 'all', page=params.get('page') ?? '1'
  const group=params.get('group') ?? 'stage', scope=params.get('scope') ?? 'all'
  if(!Object.hasOwn(filters,status) || !Object.hasOwn(groups,group) || !Object.hasOwn(scopes,scope)
    || !/^[1-9]\d{0,11}$/.test(page)) return null
  return {status,page:Number(page),group,scope}
}

export function openActivity(db) {
  const backfill=!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='activity'").get()
  db.exec(`
    CREATE TABLE IF NOT EXISTS activity (
      id INTEGER PRIMARY KEY,
      run_id TEXT NOT NULL UNIQUE,
      visitor TEXT,
      started_at INTEGER NOT NULL,
      last_seen INTEGER NOT NULL,
      active INTEGER NOT NULL CHECK(active IN (0,1)),
      finished INTEGER NOT NULL CHECK(finished IN (0,1)),
      submitted INTEGER NOT NULL DEFAULT 0 CHECK(submitted IN (0,1)),
      car INTEGER NOT NULL CHECK(car BETWEEN 1 AND 7),
      stage TEXT NOT NULL,
      score INTEGER NOT NULL,
      device TEXT, country TEXT, city TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS latest_activity ON activity(last_seen DESC,id DESC,visitor);
    CREATE INDEX IF NOT EXISTS finished_activity ON activity(finished,last_seen DESC,id DESC);
    CREATE INDEX IF NOT EXISTS submitted_activity ON activity(submitted,last_seen DESC,id DESC);
    CREATE INDEX IF NOT EXISTS online_activity ON activity(last_seen DESC,id DESC,visitor) WHERE active=1;
  `)
  const insert=db.prepare(`INSERT INTO activity
    (run_id,visitor,started_at,last_seen,active,finished,car,stage,score,device,country,city)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`)
  function start(run,owner,state,info={},active=true) {
    const {car,stage,score}=progress(state)
    // Short-lived browser cookie already used by the game. No IP, user
    // agent, cookie, or reusable score credential goes into this table.
    const visitor=createHash('sha256').update('activity/'+owner).digest('hex').slice(0,32)
    insert.run(run,visitor,state.started,state.last,Number(active),Number(!!state.result),car,stage,score,
      info.device ?? null,info.country ?? null,info.city ?? null)
  }
  if(backfill) {
    for(const row of db.prepare('SELECT run_id,owner,state FROM journeys ORDER BY rowid').iterate()) {
      start(row.run_id,row.owner,JSON.parse(row.state),{},false)
    }
    // Keep old submissions even when their expiring journey no longer exists.
    // Older imported runs have no browser or device information.
    db.exec(`INSERT INTO activity (run_id,started_at,last_seen,active,finished,car,stage,score)
      SELECT r.run_id,(r.submitted_at-r.seconds)*1000,r.submitted_at*1000,0,1,7,'Sudimara',r.score
      FROM runs r WHERE NOT EXISTS (SELECT 1 FROM activity a WHERE a.run_id=r.run_id)
      ORDER BY r.id;
      UPDATE activity SET submitted=1 WHERE run_id IN (SELECT run_id FROM runs)`)
  }
  const update=db.prepare(`UPDATE activity SET car=?,stage=?,score=?,last_seen=?,active=?,finished=? WHERE run_id=?`)
  function advance(run,state) {
    const {car,stage,score}=progress(state)
    update.run(car,stage,score,state.last,Number(!state.result),Number(!!state.result),run)
  }
  const pulse=db.prepare('UPDATE activity SET last_seen=?,active=? WHERE run_id=? AND finished=0 AND last_seen<=?')
  function presence(run,now,active) {
    pulse.run(now,Number(active),run,now)
  }

  const publish=db.prepare('UPDATE activity SET submitted=1 WHERE run_id=? AND finished=1')
  return {start,advance,presence,submit:run=>publish.run(run)}
}

export function activityReader(db) {
  const summary=db.prepare(`SELECT
    (SELECT count(*) FROM activity) AS journeys,
    (SELECT count(*) FROM activity WHERE submitted=1) AS submitted,
    (SELECT count(*) FROM activity WHERE finished=1) AS finished,
    (SELECT count(DISTINCT visitor) FROM activity WHERE active=1 AND last_seen>=?) AS online,
    (SELECT count(DISTINCT visitor) FROM activity WHERE last_seen>=?) AS recent`)
  // Query structure is determined solely by the server's allowlists.
  const queries=new Map()
  function queryFor(group,status,scope) {
    const key=group+'/'+status+'/'+scope
    if(queries.has(key))return queries.get(key)
    const where=filters[status]+' AND '+scopes[scope]
    let query
    if(group==='named') {
      const clause='FROM activity a JOIN runs r ON r.run_id=a.run_id WHERE a.submitted=1 AND '+where
      query={
        count:db.prepare('SELECT count(*) AS total '+clause),
        list:db.prepare(`SELECT a.id,r.name,a.car,a.stage,a.score,'finished' AS status,
            a.device,a.country,a.city,a.started_at AS startedAt,a.last_seen AS lastSeen,r.seconds
          ${clause} ORDER BY a.last_seen DESC,a.id DESC LIMIT ? OFFSET ?`)
      }
    } else {
      const byCar=group==='stage'
      query={list:db.prepare(`SELECT ${groups[group]} AS label,${byCar?'a.car,':''}
          count(*) AS journeys,sum(a.finished) AS finished,
          sum(a.active=1 AND a.last_seen>=?) AS online,
          round(avg(a.score)) AS averageScore,max(a.score) AS bestScore,count(*) OVER () AS total
        FROM activity a WHERE ${where} GROUP BY label
        ORDER BY ${byCar?'a.car':'journeys DESC'},label LIMIT ? OFFSET ?`)}
    }
    queries.set(key,query)
    return query
  }
  function page({status,page,group,scope},now) {
    const since=now-onlineWindow, yesterday=now-day
    const totals=summary.get(since,yesterday)
    totals.anonymous=totals.journeys-totals.submitted
    const query=queryFor(group,status,scope)
    const args=status==='recent'?[yesterday]:status==='online'?[since]:[]
    let total,rows
    if(group==='named') {
      total=status==='all' && scope!=='anonymous'?totals.submitted:query.count.get(...args).total
      page=Math.min(page,Math.max(1,Math.ceil(total/pageSize)))
      rows=query.list.all(...args,pageSize,(page-1)*pageSize)
    } else {
      rows=query.list.all(since,...args,pageSize,(page-1)*pageSize)
      if(!rows.length && page>1) {
        page=1
        rows=query.list.all(since,...args,pageSize,0)
      }
      total=rows[0]?.total || 0
      for(const row of rows)delete row.total
    }
    return {page,pageSize,total,summary:totals,rows,now,group,status,scope}
  }
  return page
}
