// Start a game server, then run this with local Playwright and Chrome.
// node tools/web/check-frame-resize.mjs http://127.0.0.1:5178/
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT_PATH || 'playwright')
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--ignore-gpu-blocklist']})
try {
  const url=new URL(process.argv[2] || 'http://127.0.0.1:5178/')
  url.search='?preview=quiet&still&shot'
  const page=await browser.newPage({viewport:{width:1056,height:675}})
  await page.route('**/api/**',r=>r.fulfill({json:{scores:[]}}))
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000})
  await page.waitForSelector('#go:enabled',{timeout:120000})
  await page.evaluate(()=>{
    const {R,film,q}=window.__krl
    const size=R.setDrawingBufferSize.bind(R),draw=film.render.bind(film)
    const check=window.resizeCheck={cleared:0,changes:0}
    let blank=false
    R.setDrawingBufferSize=(...args)=>{
      size(...args)
      blank=true
      check.changes++
      // The drawing buffer is empty from this call until the next draw.
      // A microtask observes the end of this RAF callback before paint.
      queueMicrotask(()=>{if(blank)check.cleared++})
    }
    film.render=(...args)=>{
      draw(...args)
      blank=false
      // Simulate alternating sustained misses and recovery without
      // changing the scene clock or relying on the test GPU's speed.
      if(check.changes<6){
        const slow=check.changes%2===0
        Object.assign(q,{samples:54,sum:slow?1900:861,slow:slow?47:0,stress:1,stable:7,cooldown:0,cap30:false})
      }
    }
  })
  await page.click('#go')
  await page.waitForFunction(()=>window.resizeCheck.changes>=6,null,{timeout:15000})
  const result=await page.evaluate(()=>window.resizeCheck)
  console.log('Car 1 adaptive resolution',result)
  assert.equal(result.cleared,0,'Drawing buffer cleared after the last draw of the frame')
} finally {
  await browser.close()
}
