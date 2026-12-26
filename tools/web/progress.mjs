// Update the local sidebar independently of gameplay and hot reload.
import { writeFile, mkdir, rename } from 'node:fs/promises'
const rows = JSON.parse(process.argv[2])
const data = JSON.stringify({time:Date.now(), rows})
await mkdir('.work',{recursive:true})
const file = '.work/krl-progress.json'
await writeFile(file+'.tmp',data)
await rename(file+'.tmp',file)
