// Build a new snapshot in a child process. Only the small filesystem listeners
// stay alive between edits. Run directly to update a pre-existing static server.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, watch } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rename, rm, stat } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const out = join(root, 'dist'), work = join(root, '.work')
const vite = join(root, 'node_modules/vite/bin/vite.js')
const marker = 'krl-revision.json'
const inputs = ['index.html', 'vite.config.js']
const trees = ['src', 'public']

async function files(dir) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true })
  return entries.filter(e => e.isFile()).map(e => relative(dir, join(e.parentPath, e.name)))
}

async function snapshot() {
  const paths = inputs.map(name => join(root, name))
  for (const name of trees) {
    const dir = join(root, name)
    paths.push(dir, ...(await files(dir)).sort().map(file => join(dir, file)))
  }
  const stats = await Promise.all(paths.map(f => stat(f)))
  return {
    signature: stats.map((s, i) => paths[i] + ':' + s.size + ':' + s.mtimeMs).join('\n'),
    newest: stats.reduce((t, s) => Math.max(t, s.mtimeMs), 0)
  }
}

async function publish(stage) {
  // A failed build never empties dist. Move each completed resource into place
  // first, then switch HTML, and only then notify the browsers.
  const { revision } = JSON.parse(await readFile(join(stage, marker), 'utf8'))
  if (!revision || !(await readFile(join(stage, 'index.html'), 'utf8')).includes(revision))
    throw Error('Missing preview revision')
  const latest = new Set(await files(stage))
  await mkdir(out, { recursive: true })
  const old = await files(out)
  const assets = [...latest].filter(f => f !== 'index.html' && f !== marker)
  for (const dir of new Set(assets.map(f => dirname(join(out, f))))) await mkdir(dir, { recursive: true })
  for (const file of [...assets, 'index.html', marker]) await rename(join(stage, file), join(out, file))
  // Give a tab still loading the previous snapshot time to finish.
  for (const file of old) {
    if (latest.has(file) || file.startsWith('.')) continue
    const previous = join(out, file)
    if (Date.now() - (await stat(previous)).mtimeMs > 60000) await rm(previous, { force: true })
  }
  console.log('KRL  Published ' + revision.slice(0, 8))
}

export function watchGame() {
  if (!existsSync(vite)) throw Error('Install project dependencies to enable live builds.')
  const watchers = []
  let timer, child, busy = false, changed = false, closed = false
  let poll, scanning = false, signature
  const close = () => {
    closed = true
    clearTimeout(timer)
    clearInterval(poll)
    for (const watcher of watchers) watcher.close()
    child?.kill('SIGTERM')
  }
  function schedule() {
    if (closed) return
    changed = true
    clearTimeout(timer)
    timer = setTimeout(build, 350)
  }
  async function build() {
    if (busy || closed) return
    busy = true
    changed = false
    let stage
    try {
      await mkdir(work, { recursive: true })
      stage = await mkdtemp(join(work, 'krl-build-'))
      if (closed) return
      child = spawn(process.execPath, [vite, 'build', '--outDir', stage, '--logLevel', 'warn'],
        { cwd: root, stdio: 'inherit' })
      const [code] = await once(child, 'close')
      child = null
      if (closed || changed) return
      if (code !== 0) throw Error('Build failed. Keeping the previous preview until the next edit.')
      await publish(stage)
    } catch (error) {
      if (!closed) console.warn('KRL  ' + error.message)
    } finally {
      if (stage) await rm(stage, { recursive: true, force: true }).catch(() => {})
      busy = false
      if (changed) schedule()
    }
  }
  function fallback(err) {
    if (closed || poll) return
    console.log('KRL  Native watch unavailable (' + err.code + '). Checking edits every second.')
    for (const watcher of watchers) watcher.close()
    poll = setInterval(async () => {
      if (scanning || closed) return
      scanning = true
      try {
        const next = await snapshot()
        if (signature !== next.signature) schedule()
        signature = next.signature
      } catch { /* Editors may briefly remove a file during an atomic save. */ }
      finally { scanning = false }
    }, 1000)
  }
  try {
    watchers.push(watch(root, (_, file) => { if (inputs.includes(file)) schedule() }).on('error', fallback))
    for (const name of trees) watchers.push(watch(join(root, name), { recursive: true }, (_, file) => {
      if (!file || !/(^|[/\\])\.|~$|\.(swp|tmp)$/.test(file)) schedule()
    }).on('error', fallback))
  } catch (err) { fallback(err) }
  console.log('KRL  Watching src, public, index.html and vite.config.js')
  const ready = snapshot().then(async source => {
    signature = source.signature
    const stamp = await stat(join(out, marker)).catch(() => null)
    if (!stamp || !existsSync(join(out, 'index.html')) || source.newest > stamp.mtimeMs) await build()
  }, () => build())
  return { ready, close }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const game = watchGame()
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, game.close)
  await game.ready
}
