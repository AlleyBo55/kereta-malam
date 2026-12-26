// Compile Epic's MTD Archetype material from the Unreal export in .work.
// One data sampler per character. Preserve the original 2K fabric UVs.
// R,G store tangent-space XY, B is dyed fabric relief, A encodes distance
// from a pattern edge for the selvedge and two rows of stitching.
import { execFileSync } from 'node:child_process'
import { readFileSync, renameSync } from 'node:fs'
const root='.work/wardrobe'
const files=JSON.parse(readFileSync(root+'/mtd.json','utf8'))
const side=2048, n=side*side
const raw=(name)=>{
  const key=Object.keys(files).find(k=>k.startsWith('T_mtd_archetype_'+name+'_'))
  if(!key || String(files[key].size)!==[side,side].join()) throw Error('Missing MTD material '+name)
  return execFileSync('magick',[root+'/'+key+'.png','-alpha','off','-depth','8','rgb:-'],{maxBuffer:n*4})
}
const normal=raw('normal'), albedo=raw('diffuse'), rough=raw('metallicroughness'), coverage=raw('opacity')
const edge=new Float32Array(n), out=Buffer.alloc(n*4)
for(let i=0; i<n; i++) edge[i]=coverage[i*3]>128 ? 16 : 0
for(const dir of [1,-1]){
  for(let i=dir>0 ? side+1 : n-side-2; i<n-side-1 && i>side; i+=dir){
    if(!edge[i]) continue
    const j=i-side*dir
    edge[i]=Math.min(edge[i],1+edge[i-dir],1+edge[j],1.4142+edge[j-1],1.4142+edge[j+1])
  }
}
const sat=x=>Math.round(Math.max(0,Math.min(255,x)))
for(let i=0; i<n; i++) {
  const j=i*3, k=i*4
  const knit=rough[j+1]>220
  const dye=albedo[j]/(knit?83:46)
  out[k]=sat(128+2.3*(normal[j]-128))
  out[k+1]=sat(128+2.3*(normal[j+1]-128))
  out[k+2]=coverage[j]<128 ? 175 : sat(178*dye+0.22*(rough[j+1]-(knit?254:194)))
  out[k+3]=sat(95+edge[i]*10)
}
const target=root+'/visitor-cloth.webp'
execFileSync('magick',['-size',side+'x'+side,'-depth','8','rgba:-','-define','webp:method=5','-quality','95',target],{input:out})
renameSync(target,'public/a/visitor-cloth.webp')
