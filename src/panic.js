// Short breaths, two heart sounds per contraction and a physical recoil
// mark the moment Kai realises what has changed.
const pulse = {
  empty: [0,.77,1.36,1.85,2.32,2.81,3.36,3.98,4.68],
  glass: [0,.71,1.24,1.69,2.15,2.69,3.25],
  flood: [0,.92,1.57,2.16,2.75,3.38],
  rooms: [0,.57,1.08,1.55,2.02,2.57,3.16,3.82,4.56],
}
export function shock(n, source) {
  if(n.shock?.round===n.round && n.shock.source===source)return
  if(source==='shadow' || source==='blood' || source==='pocong'){
    // Game time stops under the dialogue. Use the same independent clock
    // for the pulse, breath, and camera so none of them freeze mid-recoil.
    n.shock={source,round:n.round,start:n.age,t:0,beat:0,last:-1,nextBreath:0,
      inhale:0,strength:1,flinch:0,reply:-5,breaths:0}
    return
  }
  const strong = source==='empty' || source==='glass'
  const beats=pulse[source]
  if (!beats) return
  n.shock = {source,round:n.round,start:n.age,beats}
  const s=n.snd
  if (!s?.ok) return
  const base = s.now()
  const office=source==='rooms'
  // The opening blink can fall in the middle of Kai saying "Palmerah".
  const breath=source==='empty' && (s.call || n.sceneLine?.key==='phone1') ? .18 : 1
  s.focus(office?4.85:strong?3.3:1.6)
  if (strong) {
    s.play('cloth',{g:.22,pan:-.2,rev:.03,rate:1.22,must:true})
    s.play('breath',{bus:s.exertion,off:.39,dur:.34,rate:1.68,g:.43*breath,rev:0,must:true})
  }
  if(office) {
    // Leave the first piano note exposed. The last exhale hits as his
    // eyes pinch shut, just before the ringing starts.
    if(s.samples.kaiBreath) {
      s.play(s.samples.kaiBreath,{bus:s.exertion,t:base,g:.63,rev:0,car:true,must:true})
    } else {
      s.play('breath',{bus:s.exertion,t:base+.33,rate:1.35,g:.17,rev:0,car:true,must:true})
    }
    s.play('ring',{t:base+1.96,g:.014,rate:.83,rev:0,car:true,must:true})
  } else s.play('breath',{bus:s.exertion,t:base+(strong?.67:.14),off:strong?1.37:0,rate:1.09,g:(strong?.28:.19)*breath,rev:0,must:true})
  if (strong) s.play('breath',{bus:s.exertion,t:base+2.21,rate:1.28,g:.19*breath,rev:0,must:true})
  if (n.fatigue) n.fatigue.nextBreath = office?5:strong?4.65:3.2
  for (let i=0;i<beats.length;i++) {
    const fade = Math.min(1,(beats.length-i)*.28)
    const g=(strong?.52:office?.41:.28)*fade*(i===0?1.1:i%2?.87:1)
    const t=base+beats[i]
    // Higher chest resonance carries the transient on a phone speaker.
    s.play('heart',{t,g,rate:1.24+(i%3)*.035,rev:0,must:true,car:office})
    s.play('heart',{t:t+.008,g:g*.36,rate:2.05,rev:0,must:true,car:office})
  }
}
export function bodyPulse(n) {
  const a=n?.shock
  if (!a || n.round!==a.round || n.fatigue?.down || n.puzzle || n.complete) return 0
  if(a.t!=null) {
    const d=a.t-a.last
    return a.strength*(Math.exp(-17*d)+.48*Math.exp(-24*Math.abs(d-.21)))
  }
  const time=n.age-a.start
  if (time<0 || time>a.beats.at(-1)+.6) return 0
  for(let i=a.beats.length-1;i>=0;i--) {
    const t=time-a.beats[i]
    if(t<0)continue
    return Math.min(1,(a.beats.length-i)*.28)*(Math.exp(-16*t)+.5*Math.exp(-19*Math.abs(t-.21)))
  }
  return 0
}

// Offsets and durations of individual breaths in Kai's dry breathing track.
// Leave the gaps open for the other speaker and the second heart sound.
const air=[[2.77,1.47],[5.20,1.45],[8.11,1.17],[10.39,1.62],[12.44,1.72],[3.87,1.07]]
const {sin,exp}=Math
const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const peak=(t,up,end)=>ease(t/up)*(1-ease((t-up)/(end-up)))

function breathe(n,a,first,voice) {
  const s=n.snd, blood=a.source==='blood'
  const sample=s.samples?.kaiPanic
  const [off,dur]=first ? blood?[9.23,1.04]:[.38,1.2] : air[a.breaths%air.length]
  const rate=first ? (a.source==='pocong'?1.08:.97) : .78+.19*a.strength+.06*sin(a.t*2.7)
  a.inhale=a.t
  a.length=dur/rate
  a.nextBreath=a.t+a.length+.18+.54*(1-a.strength)+.23*Math.abs(sin(a.t*1.43))
  a.breaths++
  if(!s.ok)return
  if(first)s.play('cloth',{g:.2,rate:1.17,pan:-.13,car:true,rev:.02,must:true})
  // Keep reactions quieter under other speakers. Kai's own lines
  // suppress this bus for exactly the duration of the recorded take.
  const g=(first && !voice ? .58 : voice ? .11 : .29)*a.strength
  if(sample)s.play(sample,{bus:s.exertion,off,dur:a.length,rate,g,pan:-.045,car:true,rev:0,must:true})
  else s.play('breath',{bus:s.exertion,dur:a.length,g:g*.6,rate:1.34,car:true,rev:0,must:true})
}

export function fearResponse(story,cam,dt,steady=false) {
  const n=story.n, a=n.shock
  if(a?.t==null || n.wait || n.complete || n.puzzle || n.fatigue?.down || story.paused)return
  a.t+=dt
  const s=n.snd, d=story.dialogue, t=a.t
  const blood=a.source==='blood', close=d.active && d.conversation
  const reading=d.live, safe=story.exchange || n.gift?.given && n.kind==='shadow' ||
    n.garpit?.given && n.kind==='blood'
  const line=n.sceneLine, ghost=n.walker?.line
  const turn=reading ? d.kind+d.page : line?.key || ghost?.key
  if(turn!==a.turn){
    a.turn=turn
    if(close || turn==='ghostCall' || turn==='behind'){
      a.reply=t
      // Use the speaker on the page even when sound is completely off.
      const other=close && (d.kind==='garpit' ? d.page===1 || d.page===4 : d.page===1 || d.page===3)
      a.flinch=other || turn==='behind' || turn==='ghostCall' ? 1 : .39
    }
  }
  const since=t-a.reply
  const level=safe ? 0 : Math.max(1-ease((t-2.4)/9),reading?(close?.8:.65):0,
    a.flinch*.93*(1-ease((since-.48)/3.3)))
  a.strength+=(level-a.strength)*(1-exp(-dt*(level>a.strength?10:2.7)))
  if(a.strength<.025 && !level)return
  const strength=a.strength
  if(n.fatigue)n.fatigue.nextBreath=Math.max(n.fatigue.nextBreath,.64)
  if(t>=a.beat){
    const interval=.68-(blood?.19:.286)*strength+.018*sin(t*5.27)+.012*sin(t*2.4)
    a.last=t
    a.beat=Math.max(t+.27,a.beat+interval)
    if(s.ok){
      const g=(blood?.5:.68)*strength
      s.play('heart',{g,rate:1.23+.13*strength,rev:0,car:true,must:true})
      s.play('heart',{t:s.now(.008),g:g*.36,rate:2.05,rev:0,car:true,must:true})
    }
  }
  if(t>=a.nextBreath && !safe){
    const voice=line?.source && s.now()<line.start+line.dur ||
      ghost?.source && s.now()<ghost.start+ghost.duration || s.call
    breathe(n,a,!a.breaths,voice)
  }
  if(steady || n.calm)return
  // Short backward start, a second smaller catch in the shoulders, then
  // a slower uneven effort to steady the head. Never change movement or aim.
  const kick=peak(t,.135,.82)*(blood?.62:1)+.27*peak(t-.27,.12,.46)
  const catchUp=peak(since,.17,.86)*a.flinch
  const chest=peak(t-a.inhale,.32,a.length||1.5)
  const heart=bodyPulse(n)
  const shiver=strength*(.5+.24*sin(5.7*t)+.26*sin(3.4*t+.3))+.42*catchUp
  const retreat=.118*kick+.042*catchUp+.014*chest*strength
  cam.position.x+=sin(cam.rotation.y)*retreat
  cam.position.z+=Math.cos(cam.rotation.y)*retreat
  cam.position.y+=strength*.021*chest+.009*heart-.082*kick-.023*catchUp
  cam.rotation.x+=.092*kick-.039*catchUp+.012*heart+.021*chest*strength+
    shiver*(.009*sin(t*42)+.005*sin(t*63.3))
  cam.rotation.y+=.037*kick-.022*catchUp+shiver*(.011*sin(t*34.1)+.006*sin(t*51.7))
  cam.rotation.z+=.049*kick+.021*catchUp-.008*heart+shiver*(.012*sin(t*25.3)+.006*sin(t*54.4))
  if(blood){
    // Check the stain, look to the other side of the aisle, then check
    // the shoes again. Deliberate look input overrides the involuntary glance.
    const aim=1-ease(Math.abs(n.me.pit||0)/.57)
    const look=peak(t-.19,.69,2.13), check=peak(t-2.42,.57,2.18)
    cam.rotation.x-=aim*(.47*look+.31*check)
    cam.rotation.y+=aim*(.18*look-.14*peak(t-1.08,.66,1.75)+.048*check)
  }
}
