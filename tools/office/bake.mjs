// Trace the light in Kai's office again. Run this after moving furniture.
//   node tools/office/bake.mjs [url] [vertex samples] [map samples]
// The page must come from a development build (npm run dev).
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, openSync, writeSync, closeSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const [base='http://localhost:5178/',N='144',M='100']=process.argv.slice(2)
const here=dirname(fileURLToPath(import.meta.url)), out=join(here,'../../public/a/')
const { chromium }=await import(process.env.PLAYWRIGHT||'playwright')
const work=mkdtempSync(join(tmpdir(),'office-'))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
try {
  const page=await browser.newPage()
  await page.addInitScript(()=>{globalThis.__officeDump=true})
  await page.goto(base+'?clean&fix&preview=rooms',{waitUntil:'domcontentloaded'})
  await page.waitForSelector('#go:enabled',{timeout:40000})
  const kits=await page.evaluate(async()=>{
    const {built,chairBuilt}=__krl.night.office
    // Average light of each picture on the display sheet.
    const c=built.screens, small=document.createElement('canvas'), rows=3
    small.width=64; small.height=96
    const g=small.getContext('2d',{willReadFrequently:true})
    g.drawImage(c,0,0,64,96)
    const cells=Array.from({length:6},(_,i)=>{
      const d=g.getImageData(i%2*32,(i>>1)*96/rows,32,32).data,m=[0,0,0]
      for(let j=0;j<d.length;j+=4)for(let k=0;k<3;k++)m[k]+=(d[j+k]/255)**2.2/1024
      return [m[0]*.96,m[1]*1.0,m[2]*1.05]
    })
    // Where the empty chair comes to rest.
    const a=-.24,cs=Math.cos(a),sn=Math.sin(a)
    const turn=(v,s,dx,dz)=>{const o=v.slice();for(let i=0;i<v.length;i+=s){o[i]=v[i]*cs+v[i+2]*sn+dx;o[i+2]=-v[i]*sn+v[i+2]*cs+dz}return o}
    const pack=(k,moved)=>[moved?turn(k.position,3,-.7,-3.205):k.position,moved?turn(k.normal,4,0,0):k.normal,k.tone,k.owner,k.index,k.glow,
      k.panels,Float32Array.from([...k.cells].flatMap(i=>cells[i])),k.sheets,k.sheetN]
    const text=async a=>{
      const u=new Uint8Array(a.buffer,a.byteOffset,a.byteLength)
      return new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.slice(f.result.indexOf(',')+1));f.readAsDataURL(new Blob([u]))})
    }
    return Promise.all([...pack(built),...pack(chairBuilt,true)].map(text))
  })
  const f=openSync(join(work,'scene.bin'),'w')
  for(const k of kits){const b=k==='undefined'?Buffer.alloc(0):Buffer.from(k,'base64'),n=Buffer.alloc(4);n.writeUInt32LE(b.length);writeSync(f,n);writeSync(f,b)}
  closeSync(f)
} finally { await browser.close() }
execFileSync('clang++',['-O3','-march=native','-ffast-math','-std=c++20',join(here,'trace.cpp'),'-o',join(work,'trace')],{stdio:'inherit'})
execFileSync(join(work,'trace'),[join(work,'scene.bin'),join(work,'light.bin'),N,M],{stdio:'inherit'})
const b=readFileSync(join(work,'light.bin')), [suite,chair,w,h]=[0,4,8,12].map(i=>b.readUInt32LE(i)), range=[b.readFloatLE(16),b.readFloatLE(20)]
let at=24+(suite+chair)*4
writeFileSync(join(out,'office.bin'),b.subarray(24,at))
writeFileSync(join(out,'office.json'),JSON.stringify({suite,chair,range:range.map(x=>+x.toFixed(3))}))
for(const name of ['floor-a','floor-b','desk-a','desk-b']) {
  // PAM is the simplest thing cwebp reads. Row one of the texture is the
  // exit end, so flip for the browser's upload.
  const rgb=Buffer.alloc(w*h*3)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let k=0;k<3;k++)rgb[((h-1-y)*w+x)*3+k]=b[at+(y*w+x)*4+k]
  at+=w*h*4
  const ppm=join(work,name+'.ppm')
  writeFileSync(ppm,Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`),rgb]))
  execFileSync('cwebp',['-quiet','-q','90','-m','6','-sharp_yuv',ppm,'-o',join(out,'office-'+name+'.webp')])
}
if(process.env.KEEP) console.log(work); else rmSync(work,{recursive:true})
console.log({suite,chair,range})
