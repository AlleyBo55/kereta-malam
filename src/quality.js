// Device hints choose the first allocation only. The measured frame cadence
// then controls resolution, reflection cost and visible geometry.
const profiles = {
  // starting / maximum / minimum megapixels, max DPR, initial detail
  'desktop-low':  [.85,1.10,.38,1.3,'low'],
  'desktop':      [1.54,1.94,.56,1.7,'balanced'],
  'desktop-high': [2.08,2.44,.64,2,'high'],
  'mobile-low':   [.38,.55,.21,1.28,'low'],
  'mobile':       [.71,1.02,.29,1.8,'balanced'],
  'tablet-low':   [.62,.92,.32,1.24,'low'],
  'tablet':       [1.06,1.25,.43,1.5,'balanced'],
  'ipad':         [1.19,1.6,.46,1.75,'balanced']
}

function detail(q,level) {
  q.level=level
  q.l0=level==='low'?1.85:level==='balanced'?2.7:3.6
  q.l1=level==='low'?4:level==='balanced'?6:8
}

export function initialQuality({touch,shortEdge,ua='',cores,memory,forceLow,dpr=1}) {
  const ipad=/iPad/i.test(ua)||touch&&/Macintosh/i.test(ua)
  const tablet=ipad||touch&&shortEdge>=700 && !/windows/i.test(ua)
  const mobile=touch&&!tablet&&!/windows/i.test(ua)
  const low=forceLow||!!memory&&memory<=4||!!cores&&cores<=4
  const high=cores>=10&&(!memory||memory>=8)
  const profile=tablet?(low?'tablet-low':ipad?'ipad':'tablet'):
    mobile?(low?'mobile-low':'mobile'):low?'desktop-low':high?'desktop-high':'desktop'
  const [initial,top,bottom,maxDpr,tier]=profiles[profile]
  const small=low||mobile||tablet&&(!ipad||!high&&cores<8)
  const q={profile,small,tablet,top,initial,bottom,mp:initial,low:bottom,ceiling:top,
    maxDpr,max:Math.min(maxDpr,dpr),min:small?.78:.9,dpr:Math.min(maxDpr,dpr),
    tier,stress:0,stable:0,cooldown:1.2,samples:0,sum:0,slow:0,changes:0,
    lastSample:null,frames30:0,framesFast:0,cap30:false}
  detail(q,tier)
  return q
}

export function viewport(q,w,h,dpr) {
  q.max=Math.min(q.maxDpr,dpr||1)
  const physical=w*h*q.max*q.max/1e6
  const old=q.ceiling
  q.ceiling=Math.min(physical,q.top)
  q.low=Math.min(q.bottom,.57*q.ceiling)
  q.mp=Math.max(q.low,Math.min(q.ceiling,q.changes?q.mp*q.ceiling/old:q.initial))
}

// Sample raw visible callbacks during loading and the title, before the
// menu's own throttle. Missed frames during play cannot establish a cap.
export function sampleCadence(q,now) {
  const dt=now-q.lastSample
  const first=q.lastSample===null
  q.lastSample=now
  if(first||q.framesFast>=3)return
  if(dt>4&&dt<25) {
    if(++q.framesFast===3)q.cap30=false
  } else if(Math.abs(dt-1000/30)<1.25 && ++q.frames30>=10) {
    q.cap30=true
  }
}

// Allow for timer rounding on 100 Hz panels. Even a 120 Hz interval
// rounded to 9 ms should wait for the next callback.
// 120/144 Hz run on every second refresh, 240 Hz on every third. Count
// from the last rendered frame so a missed refresh still draws immediately.
export function shouldRender(elapsed, monitor=false) {
  return elapsed >= (monitor ? 30 : 9.1)
}

// A missed vsync or an isolated load spike must not reallocate targets.
// Require a sustained miss window, allow recovery only on a long clear run,
// and defer changes across blinks, camera cuts, dialogue and puzzle panels.
export function tune(q,ms,hold=false) {
  if(hold||!Number.isFinite(ms)||ms<=0) {
    q.sum=q.samples=q.slow=0
    return false
  }
  // A browser can drop its power-saving cap once the player interacts.
  if(q.cap30 && ms<25 && ++q.framesFast>=3) {
    q.cap30=false
    q.stress=q.stable=q.sum=q.samples=q.slow=0
  }
  // Cap the weight of long gaps, including a browser resume. Ignoring them
  // entirely would prevent recovery if every frame takes over 350 ms.
  ms=Math.min(ms, 350)
  if(q.cooldown>0) {q.cooldown-=ms*.001; return false}
  const scale=q.cap30?2:1
  q.samples++
  q.sum+=Math.min(85*scale,ms)
  if(ms>21*scale)q.slow++
  if(q.sum<850||q.samples<10)return false
  const avg=q.sum/q.samples/scale, missed=q.slow/q.samples
  q.sum=q.samples=q.slow=0
  const heavy=avg>20.6&&missed>.22
  const clear=avg<17.85&&missed<.06
  q.stress=heavy?q.stress+1:0
  q.stable=clear?q.stable+1:0
  const before=q.mp, level=q.level
  if(q.stress>=2 || heavy&&avg>29) {
    q.mp=Math.max(q.low,q.mp*(avg>31?.69:.82))
    if(q.level==='high') detail(q,'balanced')
    else if(q.mp<=q.low*1.26||avg>29) detail(q,'low')
    q.stress=0
    q.cooldown=1.05
  } else if(q.stable>=8) {
    q.mp=Math.min(q.ceiling,q.mp*1.13)
    if(q.mp>=q.ceiling*.88&&q.tier!==q.level) {
      detail(q,q.level==='low'?'balanced':q.tier)
    }
    q.stable=0
    q.cooldown=2
  }
  if(q.mp===before&&q.level===level)return false
  q.changes++
  return true
}
