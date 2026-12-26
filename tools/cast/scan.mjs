// Bake Garpit's shadows. His right forearm moves, so his body is traced without
// it and the arm is traced separately in its resting pose; the two are blended.
//   node tools/cast/scan.mjs dump <game url> <playwright/index.mjs>
//   light .work/cast/scan-body.scene body.light;  light .work/cast/scan-arm.scene arm.light
//   node tools/cast/scan.mjs merge
import {readFileSync,writeFileSync} from 'node:fs'
const dir='.work/cast/scan-'
if(process.argv[2]==='merge'){
  const a=new Int8Array(readFileSync(dir+'body.light')),b=new Int8Array(readFileSync(dir+'arm.light')),w=JSON.parse(readFileSync(dir+'weight.json'))
  writeFileSync('public/a/garpit/scan-light.bin',Int8Array.from(a,(x,i)=>Math.round(x+(b[i]-x)*w[i/9|0])));process.exit()
}
const [,,,url,lib]=process.argv,{chromium}=await import(lib)
const b=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),p=await b.newPage()
p.on('pageerror',e=>console.error(e.message))
await p.goto(url+'?clean&fix&preview=blood',{waitUntil:'domcontentloaded'});await p.waitForSelector('#go:enabled',{timeout:45000});await p.click('#go');await p.waitForTimeout(600)
const d=await p.evaluate(async()=>{const n=__krl.night,{man}=n.pocong,was=n.calm;n.calm=true;for(let i=0;i<90;i++)man.update(.03,9.4,'man');let mesh;man.root.traverse(o=>{if(o.isSkinnedMesh)mesh=o});mesh.updateMatrixWorld(true);mesh.skeleton.update()
 const {position:v,normal:N,skinIndex:I,skinWeight:W}=mesh.geometry.attributes,T=await import('/node_modules/.vite/deps/three.js'),q=new T.Vector3(),a=[],c=[],w=[],M=new T.Matrix4(),S=new T.Matrix4(),inv=mesh.matrixWorld.clone().invert(),B=mesh.skeleton.bones,arm=new Set();B[31].traverse(o=>arm.add(B.indexOf(o)))
 for(let i=0;i<v.count;i++){S.elements.fill(0);let k0=0;for(let k=0;k<4;k++){const x=W.getComponent(i,k);if(!x)continue;const j=I.getComponent(i,k);if(arm.has(j))k0+=x;M.multiplyMatrices(B[j].matrixWorld,mesh.skeleton.boneInverses[j]);for(let e=0;e<16;e++)S.elements[e]+=M.elements[e]*x}
  S.premultiply(inv).multiply(mesh.bindMatrix);q.fromBufferAttribute(v,i).applyMatrix4(S);a.push(q.x,q.y,q.z);q.fromBufferAttribute(N,i).transformDirection(S);c.push(q.x,q.y,q.z);w.push(+k0.toFixed(3))}
 n.calm=was;return {a,c,w,t:[...mesh.geometry.index.array]}})
const n=d.a.length/3,write=(name,t)=>writeFileSync(dir+name+'.scene',Buffer.concat([Buffer.from(new Uint32Array([n,t.length/3]).buffer),Buffer.from(new Float32Array(d.a).buffer),Buffer.from(new Float32Array(d.c).buffer),Buffer.from(new Uint32Array(t).buffer),Buffer.alloc(n,4),Buffer.alloc(n)]))
const body=[];for(let i=0;i<d.t.length;i+=3)if(d.t.slice(i,i+3).every(k=>d.w[k]<.5))body.push(...d.t.slice(i,i+3))
write('arm',d.t);write('body',body);writeFileSync(dir+'weight.json',JSON.stringify(d.w));console.log('scan',n,d.t.length/3,'without the forearm',body.length/3);await b.close()
