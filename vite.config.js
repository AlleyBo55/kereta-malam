import { randomUUID } from 'node:crypto'
import { cpSync, existsSync, renameSync, writeFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { characterAssets } from './src/character-assets.js'
import { recordings } from './tools/web/recordings.mjs'
import { scores } from './tools/web/leaderboard.mjs'

function leaderboard(server) {
  server.middlewares.use((req, res, next) => {
    const path=req.url?.split('?')[0]
    if (path === '/api/scores' || path === '/api/activity') return scores(req, res)
    if (path === '/activity' || path === '/activity/') req.url='/activity.html'
    next()
  })
}
// Write the revision only after all outputs exist. The HTML carries its own
// revision, so a page left open across a build can detect it on the next poll.
function buildRevision() {
  let revision
  return {
    name: 'krl-revision',
    apply: 'build',
    buildStart() { revision = randomUUID() },
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: { name: 'krl-revision', content: revision }, injectTo: 'head' }]
    },
    writeBundle({ dir }) {
      if (!dir) return
      // Vite's default public copy would also publish unused takes and private
      // continuation files. Match the standalone build's recording allowlist.
      const audio = resolve('public/audio')
      const clips = new Set(Object.values(recordings()).map(name => resolve(audio, name)))
      const cast = new Map(Object.entries(characterAssets).map(([folder, files]) =>
        [resolve('public/a', folder), new Set(files)]))
      cpSync(resolve('public'), dir, {
        recursive: true,
        filter: file => file !== audio && file !== resolve('public/krl-progress.js') && !/\.dat$/i.test(file)
          && (cast.get(dirname(file))?.has(basename(file)) ?? true)
      })
      cpSync(audio, resolve(dir, 'audio'), {
        recursive: true,
        filter: file => file === audio || file === resolve(audio, 'manifest.json') || clips.has(file)
      })
      const file = resolve(dir, 'krl-revision.json')
      const temporary = resolve(dir, '.' + revision + '.tmp')
      writeFileSync(temporary, JSON.stringify({ revision }))
      renameSync(temporary, file)
    }
  }
}
export default {
  // The playable route uses packaged scenery. Never inline credentials from
  // local files or a shell into the Vite client, including daylight previews.
  envDir: false,
  envPrefix: [],
  server: {
    watch: { ignored: ['**/.work/**', '**/tools/**'] },
    // Never expose the SQLite database, its WAL or private source archives through /@fs/.
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.work/**', '**/*.sqlite*', '**/*.zip'] }
  },
  plugins: [buildRevision(), {
    name:'local-progress',
    transformIndexHtml(_html, context) {
      const files=Object.fromEntries(Object.entries(recordings()).map(([k,n])=>[k,'/audio/'+n]))
      const tags=[{tag:'script',children:'globalThis.__krlAudio='+JSON.stringify(files),injectTo:'head'}]
      if (context.server && new URL(context.originalUrl || context.path,'http://localhost').searchParams.has('progress') && existsSync('.work/krl-progress.json')) {
        tags.push({tag:'script', attrs:{src:'/krl-progress.js',defer:true},injectTo:'body'})
      }
      return tags
    },
    configureServer(server) {
      server.middlewares.use((req,res,next) => {
        let path
        try { path=decodeURIComponent(req.url.split('?')[0]) } catch { return res.writeHead(400).end() }
        if (/\.dat$|\/\.work\/|\/sound-[\w-]+\//i.test(path)) return res.writeHead(404).end()
        next()
      })
      server.middlewares.use('/krl-progress.json', async (req,res,next) => {
        try {
          const { readFile } = await import('node:fs/promises')
          res.setHeader('Content-Type','application/json')
          res.end(await readFile('.work/krl-progress.json'))
        } catch { next() }
      })
    }
  }, { name: 'scores', configureServer: leaderboard, configurePreviewServer: leaderboard }],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, copyPublicDir: false }
}
