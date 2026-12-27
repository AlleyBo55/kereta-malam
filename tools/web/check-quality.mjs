import assert from 'node:assert/strict'
import { initialQuality, sampleCadence, shouldRender, viewport, tune } from '../../src/quality.js'
const cases=[
  ['desktop-low',false,768,4,4],['desktop',false,900,8,8],['desktop-high',false,1440,16,8],
  ['mobile-low',true,360,4,2],['mobile',true,390,8,8],['tablet',true,800,8,8],
  ['tablet-low',true,720,4,4],['ipad',true,834,8,undefined,'Macintosh']
]
for(const [profile,touch,shortEdge,cores,memory,ua] of cases) {
  const q=initialQuality({touch,shortEdge,cores,memory,ua,dpr:2})
  assert.equal(q.profile,profile)
  viewport(q,shortEdge,shortEdge*1.7,2)
  const start=q.mp
  for(let i=0;i<300;i++)tune(q,i%58===0?160:16.7)
  assert.equal(q.mp,start)
  for(let i=0;i<110;i++)tune(q,38,true)
  assert.equal(q.mp,start)
  for(let i=0;i<420;i++)tune(q,35)
  assert.equal(q.mp,q.low)
  assert.equal(q.level,'low')
  for(let i=0;i<11000;i++)tune(q,16.67)
  assert.equal(q.mp,q.ceiling)
  assert.equal(q.level,q.tier)
  viewport(q,320,500,1)
  assert.ok(q.mp<=.16&&q.mp>0)

  const capped=initialQuality({touch,shortEdge,cores,memory,ua,dpr:2})
  viewport(capped,shortEdge,shortEdge*1.7,2)
  for(let i=0;i<22;i++)sampleCadence(capped,Math.round(i*1000/30)+(i>=12?600:0))
  assert.equal(capped.cap30,true)
  for(let i=0;i<260;i++)tune(capped,1000/30)
  assert.ok(capped.mp>=start && capped.level===capped.tier)
  for(let i=0;i<420;i++)tune(capped,1000/15)
  assert.ok(capped.mp===capped.low && capped.level==='low')
  for(let i=0;i<6000;i++)tune(capped,1000/30)
  assert.ok(capped.mp===capped.ceiling && capped.level===capped.tier)
  for(let i=0;i<10;i++)tune(capped,1000/60)
  assert.equal(capped.cap30,false)
  for(let i=0;i<420;i++)tune(capped,1000/30)
  assert.equal(capped.mp,capped.low)
}
const display=initialQuality({touch:false,shortEdge:800,cores:8})
for(let i=0;i<20;i++)sampleCadence(display,i*1000/60)
for(let i=20;i<80;i++)sampleCadence(display,i*1000/30)
assert.equal(display.cap30,false)
console.log('Passed',cases.length,'profiles, transient stalls, cut holds, 30 Hz caps, sustained load, recovery and resize.')

for (const [hz,rate] of [[30,30],[60,60],[90,90],[96,96],[100,100],[120,60],[144,72],[240,80]]) {
  for(const precision of [1,10]) {
    let previous=0, frames=0
    for(let i=1;i<=hz*10;i++) {
      const now=Math.round(i*1000*precision/hz)/precision
      if(shouldRender(now-previous)){frames++; previous=now}
    }
    assert.equal(frames,rate*10,hz+' Hz')
  }
}
assert.equal(shouldRender(17,true),false)
assert.equal(shouldRender(33,true),true)
const stalled=initialQuality({touch:false,shortEdge:1080,cores:12,memory:8})
for(let i=0;i<80;i++)tune(stalled,400)
assert.equal(stalled.level,'low')
assert.equal(stalled.mp,stalled.low)
console.log('Passed 30–240 Hz pacing and persistent severe load.')
