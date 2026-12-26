// Regenerate after re-baking either actor. Keep data maps in linear channels.
import {execFileSync} from 'node:child_process'
const jobs = {
  pocong:{normal:1024,rough:512,shroud:1024},
  hooded:{boot:512,'boot-n':512,cap:512,'gown-n':1024,'gown-r':512,gown:1024,hair:512,
    jacket:512,'jacket-n':512,shorts:512,'shorts-n':512,skin:1024,'skin-n':512,tee:512}
}
for(const [dir,maps] of Object.entries(jobs)) for(const [file,size] of Object.entries(maps)){
  const stem='public/a/'+dir+'/'+file
  execFileSync('cwebp',['-quiet','-resize',String(size),String(size),'-q','87',stem+'.webp','-o',stem+'-s.webp'])
}
