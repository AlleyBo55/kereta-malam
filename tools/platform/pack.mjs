// node tools/platform/pack.mjs <bakedir> <workdir> <publicdir> [station...]  : geometry, light volumes and pictures for src/station.js
import fs from 'node:fs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {MeshoptEncoder as E} from 'meshoptimizer'
await E.ready
const [D,W,OUT,...pick]=process.argv.slice(2), run=promisify(execFile), jobs=[]
const names=pick.length?pick:['palmerah','kebayoran','pondokranji','jurangmangu','sudimara']
const J=fs.existsSync(OUT+'/pf.json')?JSON.parse(fs.readFileSync(OUT+'/pf.json')):{}
const kit=fs.readFileSync(import.meta.dirname+'/kit.py','utf8'), PAT=Object.fromEntries([...kit.match(/PAT=dict\((.*)\)/)[1].matchAll(/(\w+)=(\d+)/g)].map(m=>[m[1],+m[2]]))
const list=[...kit.slice(kit.indexOf('MATS=['),kit.indexOf('ID={')).matchAll(/\('(\w+)',\(([^)]*)\),([\d.]+),([\d.]+),'(\w+)',([\d.]+)\)/g)]
J.materials=list.map(m=>[...m[2].split(',').map(Number),+m[6],+m[3],+m[4],PAT[m[5]]])
const floors=new Set(['granite','granite2','concrete','epoxy','asphalt','asphalt2','oldfloor','orange','sand','yellow','yline','redbtn'].map(n=>list.findIndex(m=>m[1]===n)))
const webp=(from,to,q)=>jobs.push(()=>run('cwebp',['-quiet','-q',String(q),'-m','5','-sharp_yuv',from,'-o',to]))
const read=(f,T)=>{const b=fs.readFileSync(f);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))}
let grand=0
for(const n of names){
  const m=JSON.parse(fs.readFileSync(`${D}/${n}.json`)), light=JSON.parse(fs.readFileSync(`${W}/${n}.light.json`)), o=J[n]={}, ch=[]
  let at=0
  const push=u=>{const p=at;ch.push(u);at+=u.length;const q=(4-at%4)%4;if(q){ch.push(new Uint8Array(q));at+=q}return [p,u.length]}
  for(const s in m){
    const q=o[s]={...light[s],grid:m[s].grid,lamps:m[s].lamps,parts:{}}
    q.vol=push(new Uint8Array(fs.readFileSync(`${W}/${n}_${s}.vol`)))
    for(const bin of ['lm','vol','step','glass']){
      if(!m[s][bin])continue
      const V=read(`${D}/${n}_${s}_${bin}.v`,Float32Array), I=read(`${D}/${n}_${s}_${bin}.i`,Uint32Array), groups={}
      for(let i=0;i<I.length;i+=3){
        const a=I[i]*10,b=I[i+1]*10,c=I[i+2]*10, side=(V[a]+V[b]+V[c])/3>-2?0:1
        const flat=bin==='lm'&&V[a+4]>.9&&[a,b,c].every(k=>Math.abs(V[k+1]+.03)<.013)&&floors.has(V[a+8])
        const g=bin==='lm'?(flat?'floor':'solid')+side:bin==='vol'?'fine'+side:bin;(groups[g]||=[]).push(I[i],I[i+1],I[i+2])
      }
      for(const [g,idx] of Object.entries(groups)){
        const I=new Uint32Array(idx),[remap,count]=E.reorderMesh(I,true,true),mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]
        for(let i=0;i<remap.length;i++)if(remap[i]!==0xffffffff)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],V[i*10+k]);mx[k]=Math.max(mx[k],V[i*10+k])}
        const sc=Math.max(...mx.map((x,k)=>x-mn[k])), B=new DataView(new ArrayBuffer(count*16))
        for(let i=0;i<remap.length;i++){
          if(remap[i]===0xffffffff)continue
          const j=remap[i]*16,v=i*10
          for(let k=0;k<3;k++)B.setUint16(j+k*2,Math.round((V[v+k]-mn[k])/sc*65535),true)
          B.setUint8(j+6,V[v+8]);B.setUint8(j+7,V[v+9])
          for(let k=0;k<3;k++)B.setInt8(j+8+k,Math.round(V[v+3+k]*127))
          for(let k=0;k<2;k++)B.setUint16(j+12+k*2,Math.round(Math.min(1,Math.max(0,V[v+6+k]))*65535),true)
        }
        grand+=I.length/3
        q.parts[g]={n:count,c:I.length,mn:mn.map(x=>+x.toFixed(5)),sc,v:push(E.encodeVertexBuffer(new Uint8Array(B.buffer),count,16)),i:push(E.encodeIndexBuffer(new Uint8Array(I.buffer),I.length,4))}
      }
    }
    webp(`${W}/pf-${n}-${s}.ppm`,`${OUT}/pf-${n}-${s}.webp`,86);webp(`${W}/pf-${n}-${s}_s.ppm`,`${OUT}/pf-${n}-${s}_s.webp`,82)
    if(fs.existsSync(`${W}/pf-${n}-${s}-env.ppm`)){q.env=1;webp(`${W}/pf-${n}-${s}-env.ppm`,`${OUT}/pf-${n}-${s}-env.webp`,86)}
    console.log(n,s,Object.entries(q.parts).map(([k,p])=>k+' '+p.c/3).join(', '))
  }
  fs.writeFileSync(`${OUT}/pf-${n}.bin`,Buffer.concat(ch.map(c=>Buffer.from(c))));console.log(n,at>>10,'KB')
}
fs.writeFileSync(OUT+'/pf.json',JSON.stringify(J))
await Promise.all([0,1,2,3].map(async()=>{while(jobs.length)await jobs.pop()()}))
console.log('triangles',grand)
