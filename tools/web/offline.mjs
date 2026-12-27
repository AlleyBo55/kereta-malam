import { extname } from 'node:path'
import { audioTypes, recordings } from './recordings.mjs'
import { characterAssets } from '../../src/character-assets.js'
// Standalone preview for the night journey. No dev server, remote imagery or tokens.
import { build } from 'vite'
import { readFile, writeFile, readdir } from 'node:fs/promises'
const output = await build({
  configFile: false, logLevel: 'error', publicDir: false, envDir: false,
  plugins: [{ name: 'offline', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/src/load.js')) return code.replace('f => A + f', 'f => globalThis.__assets[f] || A + f')
    if (id.endsWith('/src/main.js')) return code.replace('import.meta.env.VITE_CESIUM_ION_TOKEN', 'undefined')
      .replace('new URLSearchParams(location.search)', "new URLSearchParams([...new URLSearchParams(location.search)].filter(([key]) => ['small','preview','go'].includes(key)))")
    if (id.endsWith('/src/sound.js')) return code.replace("new URL('./synth.js', import.meta.url)", "globalThis.__synth")
  } }],
  build: { write: false, target: 'esnext', rolldownOptions: { input: 'src/main.js', output: { codeSplitting: false } } }
})
const js = output.output.find(x => x.isEntry).code
// Only embed the night ride. No city, legacy nightmare or daytime skin maps.
const explicit = new Set([
  'world/route.json', 'layout.json', 'scene.json', 'scene_s.json', 'env_n.hdr',
  'car.bin', 'aisle.bin', 'visitor.bin', 'visitor-skin.webp', 'visitor-weave.webp', 'visitor-body.webp', 'visitor-cloth.webp', 'visitor-detail.webp', 'packet.bin', 'indomie.webp',
  'LashF_CardsAtlas_Attribute.webp','Eyebrows_M_Natural_CardsAtlas_Attribute.webp',
  'people.bin', 'people_s.bin', 'mesh.png', 'pf.json',
  'office.json','office.bin','hoodie.bin',
  ...['floor-a','floor-b','desk-a','desk-b','colour','colour_s','relief','relief_s'].map(k=>'office-'+k+'.webp'),
  'scbd-night.webp','scbd-night_s.webp',
  ...['saloon-metal','saloon-metal_s','saloon-vinyl','saloon-vinyl_s',
    'ceil','floor','floor_r','grey','moquette','prints','steel','steel_r','tan','wall',
    'sil','blood','rooms','lm_big_p','lm_rest_p','lm_big_n','lm_rest_n','Hair_S_Messy_CardsAtlas_Attribute'
  ].map(k=>k+'.webp')
])
for (const scene of ['scene.json','scene_s.json']) {
  const {people} = JSON.parse(await readFile('public/a/'+scene,'utf8'))
  for (const [id, rider] of Object.entries(people)) {
    // Both guest seats are empty in the night ride (see main.js).
    if (id==='b04' || id==='d04') continue
    explicit.add(id+'n.webp')
    explicit.add(id+'n_h.webp')
    for (const {atlas} of rider.hair) explicit.add(atlas + '.webp')
  }
}
for (const f of await readdir('public/a')) if (/^pf-.*\.(bin|webp)$/.test(f)) explicit.add(f)
for (const [dir, names] of Object.entries(characterAssets)) {
  for (const name of names) explicit.add(dir + '/' + name)
}
const files = [...explicit]
const assets = {}
for (const f of files) {
  const mime = ({ json: 'application/json', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' })[f.split('.').pop()] || 'application/octet-stream'
  assets[f] = 'data:' + mime + ';base64,' + (await readFile('public/a/' + f)).toString('base64')
}
const synth = await readFile('src/synth.js', 'utf8')
const score={}
for(const [key,file] of Object.entries(recordings())) {
  const mime=audioTypes[extname(file).toLowerCase()]
  score[key]='data:'+mime+';base64,'+(await readFile('public/audio/'+file)).toString('base64')
}
const embed = 'globalThis.__krlAudio='+JSON.stringify(score)+';globalThis.__assets=' + JSON.stringify(assets) + ';globalThis.__synth=URL.createObjectURL(new Blob([' + JSON.stringify(synth) + '],{type:"text/javascript"}));'
const safe = text => text.replaceAll('</script', '<\\/script')
let html = (await readFile('index.html', 'utf8')).replace('<script type="module" src="/src/main.js"></script>', () =>
  '<script>' + safe(embed) + '</script><script type="module">' + safe(js) + '</script>')
for (const file of output.output) if (file.fileName.endsWith('.css')) html = html.replace('</head>', () => '<style>' + file.source + '</style></head>')
if (!js.includes('__assets') || !js.includes('__synth') || /\/assets\/synth-/.test(js) || !html.includes('__assets=')) throw Error('Missing embedded resources')
const file = process.argv[2] || 'KRL-2336.html'
await writeFile(file, html)
console.log(file, files.length, 'embedded game assets,', Object.keys(score).length, 'audio clips')
