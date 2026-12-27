// Publish only dist. Use --static to skip watching and rebuilding local sources.
import { createServer, get } from 'node:http'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { scores } from './leaderboard.mjs'
import { audioTypes } from './recordings.mjs'
import { open, realpath } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'

const root = fileURLToPath(new URL('../../dist/', import.meta.url))
// Only reuse a preview with this score API and this project's data directory.
const staticOnly = process.argv.includes('--static')
const instance = (staticOnly ? 'scores-v3-' : 'live-v3-') + createHash('sha256').update(root).digest('hex').slice(0, 24)
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.hdr': 'image/vnd.radiance', '.woff2': 'font/woff2', ...audioTypes
}

export async function serve(req, res) {
  if (['/api/scores','/api/activity'].includes(req.url.split('?', 1)[0])) {
    res.setHeader('X-KRL-Preview', instance)
    return scores(req, res)
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
  let path, file
  try { path = decodeURIComponent(req.url.split('?')[0]) }
  catch { return res.writeHead(400).end() }
  if (!path.startsWith('/') || path.includes('\\') || path.includes('\0') ||
      path.split('/').some(part => part.startsWith('.'))) return res.writeHead(403).end()
  if (path === '/') path = '/index.html'
  if (path === '/activity' || path === '/activity/') path = '/activity.html'
  if (staticOnly && path === '/krl-revision.json') res.setHeader('X-KRL-Static', '1')
  try {
    const name = await realpath(root + path.slice(1))
    const ext = extname(name).toLowerCase()
    if (ext === '.dat' || !name.startsWith(root) || name.slice(root.length).split(sep).some(s => s.startsWith('.'))) {
      return res.writeHead(403).end()
    }
    file = await open(name, 'r')
    const info = await file.stat()
    if (!info.isFile()) return res.writeHead(404).end()
    const etag = `W/"${info.size}-${info.mtimeMs}-${info.ino}"`
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('ETag', etag)
    if (req.headers['if-none-match'] === etag) return res.writeHead(304).end()
    res.writeHead(200, {
      'Content-Type': types[ext] || 'application/octet-stream',
      'Content-Length': info.size,
      'X-Content-Type-Options': 'nosniff'
    })
    if (req.method === 'HEAD') return res.end()
    await pipeline(file.createReadStream(), res)
  } catch {
    if (!res.headersSent) res.writeHead(404).end()
    else res.destroy()
  } finally { await file?.close() }
}

function runningGame(port) {
  return new Promise(resolve => {
    // Only check loopback. Never follow a redirect or open an unrelated service.
    const req = get({
      host: '127.0.0.1', port, path: '/api/scores?limit=1',
      agent: false, signal: AbortSignal.timeout(850)
    }, res => {
      const ok = res.statusCode === 200 && res.headers['x-krl-preview'] === instance &&
        res.headers['content-type']?.startsWith('application/json')
      res.destroy()
      resolve(!!ok)
    })
    req.on('error', () => resolve(false))
  })
}

export async function selectPort(server, port, autoOpen) {
  for (let n = port; ; n++) {
    try {
      server.listen(n, '127.0.0.1')
      await once(server, 'listening')
      return n
    } catch (err) {
      if (!autoOpen || err.code !== 'EADDRINUSE') throw err
      if (await runningGame(n)) return n
      if (n >= Math.min(65535, port + 10)) throw err
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 5178)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('PORT must be 1–65535')
  const server = createServer(serve)
  server.once('close', scores.close)
  const autoOpen = process.argv.includes('--open')
  try {
    const selected = await selectPort(server, port, autoOpen)
    const url = `http://127.0.0.1:${selected}/`
    if (server.listening) {
      console.log(`KRL  ${url}  |  Ctrl+C to stop`)
      for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close())
      if (!staticOnly) {
        try {
          const { watchGame } = await import('./watch.mjs')
          const game = watchGame()
          server.once('close', game.close)
          await game.ready
        } catch (err) { console.warn('KRL  Serving static files only.', err.message) }
      }
    } else console.log(`KRL already running at ${url}`)
    if (process.platform === 'darwin' && autoOpen) {
      const { execFile } = await import('node:child_process')
      execFile('/usr/bin/open', [url], err => { if (err) console.warn('Open ' + url + ' in your browser.') })
    }
  } catch (err) {
    if (err.code === 'EADDRINUSE') console.error(autoOpen ? 'No available preview port. Set PORT to another port.' : `Port ${port} is busy. Close the previous preview or set PORT to another port.`)
    else if (['EPERM','EACCES'].includes(err.code)) console.error(`${err.code}: this environment denied listening at http://127.0.0.1:${port}/. Try Play-KRL.command from Finder or open KRL-2336.html offline.`)
    else console.error(err)
    process.exitCode = 1
  }
}
