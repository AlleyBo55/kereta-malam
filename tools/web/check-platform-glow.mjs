// Optional, with local Chrome and Playwright installed or PLAYWRIGHT_PATH
// pointing to playwright/index.mjs. Start the game server first.
// node tools/web/check-platform-glow.mjs http://127.0.0.1:5178/ [--small] [--opening]
import assert from 'node:assert/strict'

const {chromium}=await import(process.env.PLAYWRIGHT_PATH || 'playwright')
const small=process.argv.includes('--small')
const opening=process.argv.includes('--opening')
const url=new URL(process.argv.slice(2).find(s=>!s.startsWith('--')) || 'http://127.0.0.1:5178/')
url.search='?preview='+(opening?'quiet':'glass')+'&fix&clean&shot&still'+(small?'&small':'')
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--ignore-gpu-blocklist']})
try {
  const page=await browser.newPage(small
    ? {viewport:{width:390,height:844},isMobile:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',hasTouch:true,deviceScaleFactor:2}
    : {viewport:{width:1344,height:756}})
  const errors=[]
  await page.route('**/api/**',r=>r.fulfill({json:{scores:[]}}))
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,800))})
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000})
  await page.waitForFunction(()=>window.__krl?.ready && window.__krl.film.info,null,{timeout:120000})
  const {aisle,control,exposures,profile}=await page.evaluate(async stop=>{
    const {night,cam,film,R,scene}=window.__krl
    const plat=night.plat, station=await plat.load(stop)
    plat.show(stop,0)
    await Promise.resolve() // allow Stations.show to attach the loaded section
    if(!station || plat.cur!==station) throw Error('Missing platform '+stop)

    // Render each pair synchronously so that only the splat layer changes.
    const probe=document.createElement('canvas')
    probe.width=96
    probe.height=54
    const ctx=probe.getContext('2d',{willReadFrequently:true})
    function read() {
      film.render(scene,cam,true,0,0,night.fade,night.vh,.016,0,night)
      ctx.drawImage(R.domElement,0,0,96,54)
      return ctx.getImageData(0,0,96,54).data
    }
    function compare(pos) {
      plat.show(stop,pos)
      plat.present(cam)
      if(!station.splats.visible) throw Error('No platform splats at '+pos)
      const on=read()
      station.splats.visible=false
      const off=read()
      let count=0, centre=0
      for(let i=0;i<96*54;i++) {
        const green=on[4*i+1]-off[4*i+1]
        if(Math.abs(green)>18) count++
        if(Math.abs(i%96-48)<16 && Math.abs(Math.floor(i/96)-27)<12 && green>4) centre++
      }
      return {pos,coverage:100*count/(96*54),centre}
    }
    // Sample the passing tubes across one 20 m station section.
    const aisle=Array.from({length:101},(_,i)=>compare((i-50)/5))
    // A dark seat and a bright tube should not change the camera gain.
    const exposures=[[-1.2,.45,6],[0,.01,6],[.57,2.145,6.21],[0,1.52,-6]].map(target=>{
      cam.lookAt(...target)
      cam.updateMatrixWorld()
      read()
      return film.m.uniforms.lens.value.y
    })
    // Look up at the hall tube over the platform. A disabled layer would
    // appear to fix the aisle while also losing the glow around this light.
    cam.position.set(2.25,1.52,6.5)
    cam.lookAt(3.07,2.98,5.76)
    cam.updateMatrixWorld()
    return {aisle,control:stop===2?compare(0):null,exposures,profile:window.__krl.q.profile}
  },opening?0:2)
  assert.deepEqual(errors,[])
  const worst=aisle.sort((a,b)=>b.coverage-a.coverage)[0]
  assert.ok(worst.coverage<=1,`Platform spill at ${worst.pos} m covered ${worst.coverage.toFixed(2)}% of the aisle view`)
  if(!opening) assert.ok(control.centre>=8,'Missing glow around the visible platform tube')
  assert.ok(exposures[0]>0 && exposures.every(e=>e===exposures[0]),'Exposure changed with gaze: '+exposures)
  const station=opening?'Palmerah':'Pondok Ranji'
  console.log(`${profile}, ${station}, ${aisle.length} positions. Peak aisle coverage ${worst.coverage.toFixed(2)}%. Lit control pixels ${control?.centre??'n/a'}. Exposure ${exposures[0]}.`)
} finally {
  await browser.close()
}
