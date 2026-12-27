// Active journeys and completed runs stay outside dist. The browser reports
// decisions, never a score, elapsed time, error count or bonus total.
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makePuzzle } from '../../src/puzzles.js'
import { questions } from '../../src/js-questions.js'
import { advancesCar, scoreFor, TOTAL_CARS } from '../../src/score.js'
import { activityQuery, localActivity, openActivity } from './activity.mjs'
import { dashboardReader } from './activity-reader.mjs'
import { visitorInfo } from './visitor.mjs'

const database = fileURLToPath(new URL('../../.work/krl-scores.sqlite', import.meta.url))
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const token = /^[\w-]{43}$/
const maxBytes = 1024, pageSize = 20, top = 200, day = 86_400_000
const random = () => randomBytes(32).toString('base64url')
const digest = value => createHash('sha256').update(value).digest('hex')
const epoch = Date.now(), start = performance.now()
const monotonic = () => epoch + Math.floor(performance.now() - start)
const fields = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k))

function nickname(name) {
  if (typeof name !== 'string') return null
  const clean = name.normalize('NFC').trim().replace(/ +/g, ' ')
  return /^[\p{L}\p{M}\p{N} ._'-]{1,20}$/u.test(clean) && /[\p{L}\p{N}]/u.test(clean) ? clean : null
}

function initial(now) {
  return {
    ticket: random(), question: randomInt(questions.length), started: now, entered: now, last: now,
    cleared: 0, solved: 0, mistakes: 0, packet: false, gift: false, garpit: false
  }
}

// Use the assignment saved at boarding, including after retries or a restart.
// Only in-flight journeys started by the previous build have a tap sequence.
function journeyPuzzle(s) {
  if (s.cleared !== 5 || (Number.isInteger(s.question) && questions[s.question])) {
    return makePuzzle(s.cleared, s.question)
  }
  const choices = ['Left','Right']
  if (s.question === undefined && Array.isArray(s.taps) && s.taps.length === 5 && s.taps.every(v => choices.includes(v))) {
    return { id:'knocks', choices, answer:[...s.taps].reverse() }
  }
  return null
}

// At maximum sprint speed (2.28 m/s) a 20.1 m carriage takes 8.8 s.
// Allow for latency, the shorter starting/last stretches and turning back
// at the first door in the fifth car. Puzzles stop movement but not time.
const crossingFloor = [6200, 7000, 6600, 6600, 6600, 6600, 5200]
// Ordered requests can arrive close together after an earlier network delay.
// Only a valid move blocked solely by time gets a retry hint. The ticket
// and the score clock stay unchanged until the server accepts the move.
function advance(s, move, now) {
  if (now < s.last || s.result || !move) return false
  if (s.puzzle) {
    if (!fields(move, ['type','id','input']) || move.type !== 'answer' || move.id !== s.puzzle) return false
    const p = journeyPuzzle(s)
    if (!p || p.id !== s.puzzle) return false
    const { answer } = p
    const input = move.input
    if (!Array.isArray(input) || input.length !== answer.length || input.some(v => !p.choices.includes(v))) return false
    const ready = s.entered + (p.id === 'knocks' ? 450 : 80)
    if (now < ready) return { retryAfterMs: ready - now }
    if (input.every((v, i) => v === answer[i])) {
      s.puzzle = null
      s.solved++
      s.entered = now
    } else s.mistakes = Math.min(999, s.mistakes + 1)
    return true
  }
  if (move.type !== 'cross') {
    if (!fields(move, ['type'])) return false
    // Both handovers take place partway through an unskippable interaction.
    // Even in reduced motion the player cannot leave until control returns.
    const item = move.type
    let minimum
    if (item === 'packet' && s.cleared === 1 && !s.packet) minimum = 1800
    else if (item === 'gift' && s.cleared === 2 && s.packet && !s.gift) minimum = 2500
    else if (item === 'garpit' && s.cleared === 4 && !s.garpit) minimum = 4200
    else return false
    const ready = s.entered + minimum
    if (now < ready) return { retryAfterMs: ready - now }
    s[item] = true
    if (item === 'gift') s.release = now + 950
    if (item === 'garpit') s.release = now + 5400
    return true
  }
  if (!fields(move, ['type','car','back']) || move.car !== s.cleared + 1 || typeof move.back !== 'boolean') return false
  const correct = advancesCar(move.car,move.back)
  const minimum = move.back ? (correct ? 2600 : 1600) : crossingFloor[s.cleared]
  const ready = Math.max(s.release ?? 0, s.entered + minimum)
  if (now < ready) return { retryAfterMs: ready - now }
  s.entered = now
  if (!correct) {
    s.mistakes = Math.min(999, s.mistakes + 1)
    return true
  }
  s.cleared++
  s.puzzle = journeyPuzzle(s)?.id
  if (s.cleared === 5 && !s.puzzle) return false
  if (s.cleared === TOTAL_CARS) {
    if (s.solved !== 3) return false
    const seconds = Math.ceil((now - s.started) / 1000)
    const { mistakes, gift, garpit } = s
    const score = scoreFor(mistakes, seconds, s.cleared, s.solved, gift, garpit)
    s.result = { score, seconds, mistakes, gift, garpit }
  }
  return true
}

function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

function migrate(db) {
  const columns = new Set(db.prepare('PRAGMA table_info(runs)').all().map(c => c.name))
  const legacy = columns.size && !columns.has('verified')
  // Older versions capped points at 10,000 or required at least 100.
  // Copy every row, including duplicate scores, zeroes, IDs and timestamps.
  if (legacy) db.exec('ALTER TABLE runs RENAME TO runs_before_verification')
  db.exec(`
    CREATE TABLE IF NOT EXISTS runs (
      id INTEGER PRIMARY KEY,
      run_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 11000),
      gift INTEGER NOT NULL DEFAULT 0 CHECK(gift IN (0,1)),
      garpit INTEGER NOT NULL DEFAULT 0 CHECK(garpit IN (0,1)),
      mistakes INTEGER NOT NULL CHECK(mistakes BETWEEN 0 AND 999),
      seconds INTEGER NOT NULL CHECK(seconds BETWEEN 1 AND 86400),
      submitted_at INTEGER NOT NULL DEFAULT (unixepoch()),
      verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1))
    ) STRICT;
  `)
  if (legacy) db.exec(`
    INSERT INTO runs(id,run_id,name,score,gift,garpit,mistakes,seconds,submitted_at)
      SELECT id,run_id,name,score,${columns.has('gift') ? 'gift' : '0'},
             ${columns.has('garpit') ? 'garpit' : '0'},mistakes,seconds,submitted_at
      FROM runs_before_verification;
    DROP TABLE runs_before_verification;
  `)
  db.exec(`
    CREATE INDEX IF NOT EXISTS timed_standings ON runs(score DESC,seconds,mistakes,id);
    CREATE TABLE IF NOT EXISTS journeys (
      run_id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      expires INTEGER NOT NULL,
      state TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS journey_expiry ON journeys(expires);
  `)
}

function openScores(file) {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite')
  mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  let activity
  try {
    db.exec('PRAGMA busy_timeout=1200; PRAGMA journal_mode=WAL; PRAGMA trusted_schema=OFF')
    activity=transaction(db, () => {
      migrate(db)
      return openActivity(db)
    })
  } catch (error) {
    db.close()
    throw error
  }
  const first = db.prepare('SELECT id, name FROM runs WHERE run_id = ?')
  const insert = db.prepare('INSERT INTO runs(run_id,name,score,mistakes,seconds,gift,garpit,verified) VALUES(?,?,?,?,?,?,?,1)')
  const list = db.prepare('SELECT name,score,mistakes,seconds,gift,garpit FROM runs ORDER BY score DESC,seconds,mistakes,id LIMIT ? OFFSET ?')
  const count = db.prepare('SELECT count(*) AS total FROM (SELECT 1 FROM runs LIMIT ?)')
  const rank = db.prepare(`
    SELECT count(*) + 1 AS rank FROM runs
    WHERE score > ? OR (score = ? AND (seconds,mistakes,id) < (?,?,?))
  `)
  const begin = db.prepare('INSERT INTO journeys(run_id,owner,expires,state) VALUES(?,?,?,?)')
  const read = db.prepare('SELECT state FROM journeys WHERE run_id=? AND owner=? AND expires>=?')
  const save = db.prepare('UPDATE journeys SET state=?,expires=? WHERE run_id=?')
  const purge = db.prepare('DELETE FROM journeys WHERE expires < ?')
  function page(offset, limit) {
    const scores = list.all(Math.min(limit, top-offset), offset).map((row, i) => ({
      rank: offset + i + 1, ...row, gift: Boolean(row.gift), garpit: Boolean(row.garpit)
    }))
    return { scores, total: count.get(top).total, offset, limit }
  }
  function startRun(owner, now, info) {
    const run = randomUUID(), state = initial(now)
    transaction(db,()=>{
      purge.run(now)
      begin.run(run, owner, now + day, JSON.stringify(state))
      activity.start(run,owner,state,info)
    })
    return { run, ticket: state.ticket, question: state.question }
  }
  function change(owner, now, data) {
    return transaction(db, () => {
      const entry = read.get(data.run, owner, now)
      if (!entry) return { status:410, error:'This run expired or belongs to another browser. Start a new journey.' }
      const state = JSON.parse(entry.state)
      const conflict = { status:409, error:'The server could not verify the order or timing of this journey.' }
      // Presence cannot advance a car, reset the timer, renew an expired
      // journey or consume a verification ticket.
      if (data.action==='presence') {
        if (state.result || data.ticket!==state.ticket) return conflict
        activity.presence(data.run,now,data.active)
        return {status:200,body:{ok:true}}
      }
      if (data.action === 'event') {
        // A lost response may be retried only for the exact previous move.
        const proof = digest(JSON.stringify([data.ticket, data.move]))
        if (state.previous !== proof) {
          if (state.ticket !== data.ticket) return conflict
          const accepted = advance(state, data.move, now)
          if (accepted?.retryAfterMs) {
            return { status:409, body:{error:'This step arrived too early.', retryAfterMs:accepted.retryAfterMs} }
          }
          if (!accepted) return conflict
          state.last = now
          state.previous = proof
          state.ticket = random()
          save.run(JSON.stringify(state), state.result ? now + day : state.started + day, data.run)
          activity.advance(data.run,state)
        }
        return { status:200, body:{ticket:state.ticket, result:state.result} }
      }
      if (data.ticket !== state.ticket || !state.result) return conflict
      const { score, seconds, mistakes, gift, garpit } = state.result
      const existing = first.get(data.run)
      if (existing && existing.name !== data.name) return { status:409, error:'This run already has a saved name.' }
      if (!existing) {
        insert.run(data.run, data.name, score, mistakes, seconds, Number(gift), Number(garpit))
        activity.submit(data.run)
      }
      const id = existing?.id ?? first.get(data.run).id
      const position = rank.get(score, score, seconds, mistakes, id).rank
      return { status:existing ? 200 : 201, body:{rank:position, result:state.result, ...page(0,top)} }
    })
  }
  const reader=dashboardReader(file)
  return { page, startRun, change, activity:reader.page, close: () => {reader.close();db.close()} }
}

function json(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin'
  })
  res.end(JSON.stringify(body))
}

export function createLeaderboard(file = database, now = monotonic) {
  let store
  const clients = new Map()
  function allowed(ip, bucket, maximum) {
    const minute = Math.floor(now() / 60000)
    if (clients.get(ip)?.minute !== minute) {
      if (clients.size >= 1024) {
        for (const [key, entry] of clients) if (entry.minute !== minute) clients.delete(key)
        if (clients.size >= 1024) return false
      }
      clients.set(ip, { minute, read:0, write:0, start:0, submit:0 })
    }
    return ++clients.get(ip)[bucket] <= maximum
  }
  async function handle(req, res) {
    const fail = (code, error) => json(res, code, { error })
    const limited = () => {
      res.setHeader('Retry-After', '60')
      return fail(429, 'Too many requests. Please try again in a minute.')
    }
    try {
      const headers = req.headers, ip = req.socket.remoteAddress
      const origin = (req.socket.encrypted ? 'https://' : 'http://') + headers.host
      if ((headers.origin && headers.origin !== origin) ||
          (headers['sec-fetch-site'] && !['same-origin', 'none'].includes(headers['sec-fetch-site']))) {
        return fail(403, 'Open the leaderboard from within the game.')
      }
      if (req.url.split('?')[0]==='/api/activity') {
        if (!localActivity(req)) return fail(403,'Player activity is available only on the host computer.')
        if (req.method!=='GET') return fail(405,'Activity is read-only.')
        if (!allowed(ip,'read',180)) return limited()
        const options=activityQuery(new URL(req.url,'http://localhost').searchParams)
        if (!options) return fail(400,'Invalid activity filter or page.')
        store ??= openScores(file)
        return json(res,200,await store.activity(options,now()))
      }
      if (req.method === 'GET') {
        if (!allowed(ip, 'read', 180)) return limited()
        const params = new URL(req.url, 'http://localhost').searchParams
        const offset = Number(params.get('offset') ?? 0), limit = Number(params.get('limit') ?? pageSize)
        if (!Number.isSafeInteger(offset) || offset < 0 || offset > top || !Number.isInteger(limit) || limit < 1 || limit > top)
          return fail(400, 'Invalid leaderboard page.')
        store ??= openScores(file)
        return json(res, 200, store.page(offset, limit))
      }
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'GET, POST')
        return fail(405, 'Unsupported request method.')
      }
      if (!allowed(ip, 'write', 180)) return limited()
      if (!headers.origin) return fail(403, 'Start a journey in this browser.')
      if (!/^application\/json(?:\s*;|$)/i.test(headers['content-type'] ?? ''))
        return fail(415, 'Use JSON format.')
      if (Number(headers['content-length']) > maxBytes) {
        req.resume()
        return fail(413, 'The request is too large.')
      }
      const chunks = []
      let size = 0
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        size += chunk.length
        if (size > maxBytes) {
          req.resume()
          return fail(413, 'The request is too large.')
        }
        chunks.push(chunk)
      }
      let data
      try { data = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))) }
      catch { return fail(400, 'Invalid request format.') }
      const cookie = headers.cookie?.match(/(?:^|;\s*)krl_board=([\w-]{43})(?:;|$)/)?.[1]
      if (data?.action === 'start' && (fields(data, ['action']) ||
          (fields(data,['action','device']) && ['phone','tablet','desktop'].includes(data.device)))) {
        if (!allowed(ip, 'start', 10)) return limited()
        // Only this browser may advance its journeys. No application key is
        // shipped with the game or written to SQLite as a plaintext credential.
        const browser = cookie || random()
        store ??= openScores(file)
        const run = store.startRun(digest(browser), now(), visitorInfo(req,data.device))
        res.setHeader('Set-Cookie', 'krl_board=' + browser + '; HttpOnly; SameSite=Strict; Path=/api/scores; Max-Age=172800' + (req.socket.encrypted ? '; Secure' : ''))
        return json(res, 201, run)
      }
      const submit = data?.action === 'submit'
      const presence = data?.action === 'presence'
      if ((!submit && !presence && data?.action !== 'event') || (presence && typeof data.active!=='boolean') ||
          !fields(data, ['action','run','ticket',submit ? 'name' : presence ? 'active' : 'move']) ||
          typeof data.run !== 'string' || !uuid.test(data.run) || typeof data.ticket !== 'string' || !token.test(data.ticket))
        return fail(400, 'A ranked journey must start at Palmerah.')
      if (!cookie) return fail(403, 'Enable cookies in the game to verify a ranked run.')
      if (submit) {
        if (!allowed(ip, 'submit', 12)) return limited()
        data.name = nickname(data.name)
        if (!data.name) return fail(400, 'Enter a nickname of 1–20 characters.')
      }
      store ??= openScores(file)
      const out = store.change(digest(cookie), now(), data)
      if (out.error) return fail(out.status, out.error)
      json(res, out.status, out.body)
    } catch (error) {
      if (req.aborted || res.destroyed) return
      console.warn('Leaderboard:', error.code || error.name)
      fail(503, 'The leaderboard is temporarily unavailable.')
    }
  }
  handle.close = () => { store?.close(); store = undefined }
  return handle
}

export const scores = createLeaderboard()
