// Browser regression for the eight device profiles. Run against a local
// dev or test build. Synthetic device hints do not emulate GPU speed.
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT_PATH || 'playwright')
const base=new URL(process.argv[2] || 'http://127.0.0.1:5178/')
assert.ok(['localhost','127.0.0.1'].includes(base.hostname))
const profiles=[
  ['mobile-low',360,800,4,2], ['mobile',390,844,8,8],
  ['tablet-low',1024,768,4,4], ['tablet',800,1200,8,8],
  ['ipad',1194,834,8,undefined],
  ['desktop-low',1024,720,4,4], ['desktop',1280,800,8,8], ['desktop-high',1440,900,12,8]
]
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--ignore-gpu-blocklist']})
try {
  for(const [profile,width,height,cores,memory] of profiles) {
    const touch=!profile.startsWith('desktop')
    const size={width,height}
    const page=await browser.newPage({viewport:size,screen:size,hasTouch:touch,isMobile:touch,
      deviceScaleFactor:touch?2:1,serviceWorkers:'block',
      ...(touch?{userAgent:profile==='ipad'?'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1':'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/132.0.0.0 Mobile Safari/537.36'}:{})})
    try {
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,600))})
      await page.route('**/api/**',r=>r.fulfill({json:{scores:[]}}))
      await page.addInitScript(([cores,memory])=>{
        Object.defineProperty(navigator,'hardwareConcurrency',{value:cores})
        Object.defineProperty(navigator,'deviceMemory',{value:memory})
      },[cores,memory])
      await page.goto(new URL('?preview=quiet&shot',base).href,{waitUntil:'domcontentloaded'})
      await page.waitForSelector('#go:enabled',{timeout:90000})
      assert.deepEqual(errors,[])
      await page.click('#go')
      await page.waitForFunction(()=>window.__krl?.night?.age>.8)
      if(touch)await page.setViewportSize({width:height,height:width})
      const result=await page.evaluate(async()=>{
        const {q,film,R}=window.__krl
        const start=R.info.render.frame
        for(let i=0;i<24;i++)await new Promise(requestAnimationFrame)
        return {profile:q.profile,level:q.level,frameAdvance:R.info.render.frame-start,
          canvas:[R.domElement.width,R.domElement.height],triangles:film.info.triangles,
          textures:R.info.memory.textures,contextLost:R.getContext().isContextLost(),
          iconLoads:performance.getEntriesByType('resource').filter(e=>e.name.endsWith('/indomie.webp')).length}
      })
      console.log(JSON.stringify(result))
      assert.equal(result.profile,profile)
      assert.ok(result.frameAdvance>0 && result.triangles>0 && !result.contextLost)
      assert.ok(result.iconLoads<=1)
      assert.deepEqual(errors,[])
    }finally{await page.close()}
  }
}finally{await browser.close()}
