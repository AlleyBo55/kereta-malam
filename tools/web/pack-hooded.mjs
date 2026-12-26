// Runtime transcodes of the supplied FBX material maps. Preserve all source
// maps in the two original archives, including the unused metallic channel.
import {execFileSync as run} from 'node:child_process'
import {mkdirSync,writeFileSync} from 'node:fs'
const dir='public/a/hooded/'
mkdirSync(dir,{recursive:true})
for (const [name,suffix,size] of [['gown','',2048],['gown-n','_normal',2048],['gown-r','_roughness',1024]]) {
  const f='texture_pbr_20250901'+suffix+'.png'
  const data=run('unzip',['-p','Rani/Source/hantu-kyunti.zip','textures/'+f],{maxBuffer:32<<20})
  writeFileSync('.work/hood/'+f,data)
  run('cwebp',['-quiet','-resize',''+size,''+size,'-q','93','.work/hood/'+f,'-o',dir+name+'.webp'])
}
for (const name of ['skin','skin-n','cap','alpha','hair','jacket','jacket-n','tee','shorts','boot','shorts-n','boot-n']){
  const source='.work/hood/'+name+'.webp'
  const edge=name==='skin'?2048:1024
  if (['alpha','hair','cap'].includes(name)) {
    run('cp',[source,dir+name+'.webp'])
    continue
  }
  run('cwebp',['-quiet','-resize',''+edge,''+edge,'-q','93',source,'-o',dir+name+'.webp'])
}
