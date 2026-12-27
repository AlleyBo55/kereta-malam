// Run against a local Vite server with PLAYWRIGHT_PATH pointing to Playwright.
// The browser intercepts every API request, including the start of a journey.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
const {chromium}=await import(process.env.PLAYWRIGHT_PATH || 'playwright')
const url=new URL(process.argv[2]||'http://127.0.0.1:5178/')
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname))
const out=process.argv[3]
if(out)await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--ignore-gpu-blocklist']})
try{
  const screens={
    desktop:[[1440,900],[1056,675],[960,540],[820,600]],
    phone:[[390,844],[320,568],[375,667],[568,320],[844,390],[412,915]],
    tablet:[[834,1194],[1194,834],[768,1024],[1024,768],[800,800]]
  }
  for(const [profile,sizes] of Object.entries(screens)){
    const touch=profile!=='desktop',phone=profile==='phone'
    const [width,height]=sizes[0]
    const page=await browser.newPage({
      viewport:{width,height},isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?2:1,
      reducedMotion:phone?'reduce':'no-preference',
      ...(touch?{userAgent:'Mozilla/5.0 ('+(phone?'iPhone; CPU iPhone OS':'iPad; CPU OS')+' 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'}:{})
    })
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
    await page.route('**/api/**',r=>r.fulfill({json:{total:0,offset:0,scores:[]}}))
    const tap=s=>touch?page.tap(s):page.click(s)
    const shot=async name=>{if(out)await page.screenshot({path:join(out,name+'.jpg'),quality:92})}
    await page.goto(url.href+'?clean'+(phone?'&small':''),{waitUntil:'domcontentloaded'})
    await page.waitForSelector('#go:enabled',{timeout:65000})
    for(const [w,h] of sizes){
      const name=profile+w
      await page.setViewportSize({width:w,height:h})
      await page.waitForTimeout(300)
      await shot(name)
      const layout=await page.evaluate(()=>{
        const menu=document.querySelector('#start')
        const size=el=>[el.id,el.getBoundingClientRect().toJSON()]
        const buttons=[...menu.querySelectorAll('button')].map(size)
        return {scroll:[menu.scrollWidth-innerWidth,menu.scrollHeight-innerHeight],buttons,
          title:size(document.querySelector('#title svg'))[1],words:menu.innerText.trim().split(/\s+/).length}
      })
      console.log(name,h,layout.scroll,layout.words,'words')
      assert.ok(layout.scroll.every(n=>n<=1),'Menu overflows at '+name)
      assert.ok(layout.title.width>120 && layout.words<38)
      for(const [id,r] of layout.buttons) {
        assert.ok(r.width>=44 && r.height>=44 && r.left>=0 && r.top>=0 && r.right<=w+1 && r.bottom<=h+1,id+' target at '+name)
      }
    }
    await page.setViewportSize({width,height})
    await tap('#helpButton')
    await page.waitForSelector('#help[open]')
    assert.match(await page.locator('#how').textContent(),touch?/stick/:/WASD/)
    await tap('#help summary')
    await shot(profile+'-help')
    await page.keyboard.press('Escape')
    await page.waitForSelector('#help',{state:'hidden'})
    await page.waitForSelector('#helpButton[aria-expanded="false"]')
    await tap('#aboutButton')
    await page.waitForSelector('#artCredits[open]')
    await tap('#artCredits button')
    await tap('#showScores')
    await page.waitForSelector('#scoreDialog[open]')
    await tap('#scoreDialog header button')
    await tap('#testAudio')
    const music=await page.getAttribute('#testAudio','aria-pressed')
    await tap('#testAudio')
    await page.waitForFunction(old=>document.querySelector('#testAudio').getAttribute('aria-pressed')!==old,music,{timeout:5000})
    await tap('#go')
    await page.waitForFunction(()=>document.querySelector('#start').inert && document.body.classList.contains('in'))
    await page.waitForTimeout(870)
    await shot(profile+'-boarded')
    await tap('#pauseButton')
    await page.waitForSelector('dialog[open]')
    assert.match(await page.locator('#pauseRules').textContent(),/Sudimara/)
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
