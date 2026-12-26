import { readFileSync, readdirSync } from 'node:fs'
import { extname, resolve } from 'node:path'

export const audioTypes = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' }

// Retain auto-discovery for the original three clips. Additional effects must
// be named in the manifest. Never publish directories, symlinks or source data.
export function recordings(dir='public/audio') {
  const keys={music:/^(?:music|score|night|music-42(?:\.0)?s-[a-f0-9]{12})\.(?:wav|mp3|ogg)$/i,
    sister:/^(?:sister|call|music-35s-41f12ffdeda8)\.(?:wav|mp3|ogg)$/i,
    seats:/^(?:seats|music-4\.5s-e83702b414bf)\.(?:wav|mp3|ogg)$/i}
  const cfg=JSON.parse(readFileSync(resolve(dir,'manifest.json'),'utf8'))
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) throw Error('Invalid audio manifest')
  const names=readdirSync(dir,{withFileTypes:true}).filter(f=>f.isFile()).map(f=>f.name)
  const files={}
  for(const key of new Set([...Object.keys(keys), ...Object.keys(cfg)])) {
    if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(key) || Object.hasOwn(Object.prototype,key))
      throw Error('Invalid audio cue name')
    const name=cfg[key] ?? (keys[key] && names.find(n=>keys[key].test(n)))
    if(name == null) continue
    if (typeof name !== 'string' || !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(name) ||
        !Object.hasOwn(audioTypes,extname(name).toLowerCase()) || !names.includes(name))
      throw Error('Invalid public audio file for '+key)
    files[key]=name
  }
  return files
}
