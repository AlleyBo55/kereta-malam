import { CHAT, WAKE } from './call.js'
import { sceneCues } from './scene-cues.js'

// The reels keep a fixed grid, even after MP3 compression. Fetch each file
// independently so a slow ambience never blocks the phone or a door hit.
const lines = [...CHAT.filter(row=>row[3]).map(row=>row[3]), WAKE]
// The file uses five-second slots. Leave just a short beat after the last
// syllable of each take before the next speaker can answer.
const sisterLengths = [3.92,3.98,4.19,3.45,3.89,4.28,3.08]
export function callLength(line) {
  return sisterLengths[lines.indexOf(line)] ?? 4.55
}
const clips = new Map()
function fetchClip(key) {
  const url = globalThis.__krlAudio?.[key]
  if (!url) return
  if (!clips.has(key)) {
    const bytes = fetch(url).then(r => {
      if (!r.ok) throw Error()
      return r.arrayBuffer()
    }).catch(() => { console.warn('Missing recording', key) })
    clips.set(key, { bytes })
  }
  return clips.get(key)
}

export function loadRecordings() {
  // The first call and platform slate are the only time-critical downloads.
  for (const key of ['sister','pa','music']) fetchClip(key)
}
export async function take(s,key) {
  const clip = fetchClip(key)
  if (!clip || !s.c) return null
  clip.decoded ??= clip.bytes.then(bytes => bytes && s.c.decodeAudioData(bytes))
    .catch(() => { console.warn('Could not decode recording',key) })
  const sound = await clip.decoded
  if (sound) s.samples[key] = sound
  return sound
}
const finale=['lembur','sudimara','kaiHome','kaiCall','sisterHome']
// Decoding every reel on the title competes with the train and keeps PCM
// for later cars in memory. Keep the first conversation and platform hot,
// then start each later batch before its first possible cue. A preview or
// a late unlock may begin anywhere. Only enter its remaining cue windows.
const opening=['sister','pa','kaiStart','breathing','door','platform']
const rideSounds=[
  [1,7,['step0','step1','step2','step3','step4','step5','kaiBreath','knock0','knock1','knock2','brake','motor','echo']],
  [1,6,['seats','kaiPanic','laugh','chatter']],
  [2,3,['ghostCall','ghostAsk','ghostMemory','guideHome','kaiEye','kaiRani']],
  [2,5,['kaiAisle']],
  [4,5,['techLead']],
  [4,7,['kaiLate','chair','alarm','printer']]
]
export function prepare(s,car=0) {
  if(!s.c || !s.samples)return
  for(const key of opening)if(!s.samples[key])take(s,key)
  for(const [first,last,keys] of rideSounds){
    if(car<first||car>last)continue
    for(const key of keys)if(!s.samples[key])take(s,key)
  }
}
// Use the time spent at the clock to decode the two final movements.
export function prepareFinale(s) {
  if (!s.c) return
  for(const key of finale) take(s,key)
}
function fadeStop(s,track,tc) {
  if (!track?.source) return
  const t=s.now()
  s.hold(track.gain.gain,t)
  track.gain.gain.setTargetAtTime(0,t,tc)
  track.source.stop(t+tc*6)
}
// A lane is replaced on a scene change, even if its previous decode is
// still pending. No duplicate loops on restart or on a fast gangway turn.
async function setLane(s,lane,key,bus,level,tc) {
  if (s[lane]?.key === key) return
  fadeStop(s,s[lane],tc)
  if (!key) { s[lane]=null; return }
  const track = s[lane] = {key}
  const ending=lane==='ending'
  const audio = await take(s,key)
  if (s[lane] !== track || (!s.dark && !ending)) return
  if (!audio) {
    s[lane]=null
    if (lane==='track' && key!=='drone') setLane(s,lane,key==='music'?'drone':'music',bus,.52,.3)
    return
  }
  const source = s.c.createBufferSource(), gain = s.G(0,bus)
  source.buffer=audio
  source.loop=!ending
  source.connect(gain)
  // The first piano attack starts at sample zero. Fade the previous
  // track slowly, but let the new note speak as Kai opens his eyes.
  gain.gain.setTargetAtTime(level,s.now(),key==='lembur' ? .016 : tc)
  source.onended=()=>{
    source.disconnect()
    gain.disconnect()
    if(s[lane]===track) s[lane]=null
  }
  source.start()
  Object.assign(track,{source,gain})
}
export function startBed(s) {
  prepare(s)
  setLane(s,'wheels','rail',s.out,0,.15)
  scoreScene(s,'normal')
}
export function scoreScene(s,scene) {
  if (!s.dark || !s.c) return
  // Keep the opening melody continuous from the title, through boarding,
  // the call and the first flood. Her appearance changes the instrument.
  const office=scene==='rooms', outside=scene==='platform'
  const key = outside ? null : office || scene==='threshold' ? 'lembur' :
    ['memory','shadow','glass','blood','blackout'].includes(scene) ? 'piano' :
    scene==='puzzle' ? (s.track?.key || 'music') : 'music'
  const texture = office ? 'office' : scene==='memory' ? 'memory' :
    scene==='flood' || scene==='blood' ? 'drone' : null
  const level=key==='lembur' ? 1.04 : key==='music' ? .54 : .83
  const fade=outside || office ? .18 : s.track ? .47 : .025
  setLane(s,'track',key,s.music,level,fade)
  setLane(s,'undertone',texture,s.music,texture==='office' ? .14 : .19,.47)
  setLane(s,'tube',office ? 'ballast' : null,s.out,.16,.38)
  // A single performance outlasts the train loops. Web Audio releases its
  // final piano note even after the score card stops the render loop.
  if (outside && s.scene!=='platform') setLane(s,'ending','sudimara',s.music,.83,.015)
  s.scene=scene
}
export function driveBed(s,t,speed) {
  const rail=s.wheels
  const inCut=s.quiet || s.scene==='shadow' && s.st
  const soft=s.st || t<s.fo
  if (rail?.source) {
    const k=Math.min(1,speed/23.5)
    rail.source.playbackRate.setTargetAtTime(.69+.38*k,t,.22)
    rail.gain.gain.setTargetAtTime(inCut ? 0 : .40*k*s.lay.ro*(soft?.32:1),t,.18)
  }
  // Music has its own gain. The fluorescent tube cut and the wheel
  // fade must never bury the score underneath a second speech duck.
  const level=s.scene==='silence' ? 0 : s.scene==='shadow' ? .61 :
    s.scene==='puzzle' ? .73 : soft ? .92 : 1
  s.scoreGain.gain.setTargetAtTime(level,t,.18)
}
export function stopBed(s) {
  for (const lane of ['track','undertone','wheels','tube']) {
    fadeStop(s,s[lane],.26)
    s[lane]=null
  }
}

// Speech ducking is scheduled on the audio clock. It recovers even while
// the player is reading, and pauses at exactly the same sample as the call.
function duck(s,start,end) {
  const g=s.duck.gain
  s.hold(g,s.now())
  g.setTargetAtTime(.54,start,.06)
  g.setTargetAtTime(1,end,.45)
  s.focus(end-s.now())
}
export async function callTake(s,line,current) {
  const index=lines.indexOf(line)
  if(index<0)return false
  const audio=await take(s,'sister')
  if(!audio || audio.duration<34.4 || !current())return false
  const wake=line===WAKE, t=s.now(), duration=callLength(line)
  // The final line is suddenly beside Kai, free of the telephone filter.
  const source=s.play(audio,{off:index*5,dur:duration,pan:wake?-.32:.18,
    g:wake?.82:1.08,rev:0,bus:wake?s.voice:s.phone,must:true})
  if(!source)return false
  s.call=source
  s.callUntil=t+duration
  foreground(s,t,s.callUntil,.52)
  const release=source.onended
  source.onended=()=>{release();if(s.call===source)s.call=null}
  return true
}
export function releaseSeats(n) {
  const s=n.snd
  if(!s?.ok || n.round || n.wait) return
  const inCall=s.call || n.sceneLine?.key==='phone1'
  if (s.samples.seats) s.play(s.samples.seats,{g:inCall?.19:.58,rev:.08,must:true})
}

// One clean station name per four-second slot. Before Sudimara, omit the
// platform warning until the train actually stops and the doors unlock.
export async function stationVoice(s,i,delay=0,arrival=false) {
  if(!s.ok || !s.mix.voice) return
  const id=s.vo, time=s.now(delay)
  const start=Math.max(time,s.callUntil||0,s.paUntil||0)
  if (start-time>(arrival?2.7:.9)) return
  const duration=i===4&&!arrival ? 1.92 : [2.44,2.56,2.64,2.62,3.87,3][i]
  const reserved = s.paUntil=start+duration
  const audio=await take(s,'pa')
  if(id!==s.vo) return
  if(!audio || !s.ok || s.out_ || s.now()>start+.7) {
    if(s.paUntil===reserved) s.paUntil=0
    return
  }
  const actual = Math.max(start,s.now())
  if(s.paUntil===reserved) s.paUntil=actual+duration
  const source=s.announcement=s.play(audio,{t:actual,off:i*4,dur:duration,bus:s.speaker,
    g:i===5?.53:.79,pan:-.08,rev:0,must:true})
  // A closing warning can be queued while the station name is still
  // playing. An incoming call takes priority over both of those sources.
  s.announcements ??= new Set()
  s.announcements.add(source)
  const release=source.onended
  source.onended=()=>{
    release()
    s.announcements.delete(source)
    if(s.announcement===source) s.announcement=null
  }
  duck(s,Math.max(actual-.1,s.now()),s.paUntil)
}

// The takes contain their own inhales. Fade only Kai's exertion, including
// breaths that were already scheduled when he started talking.
function restBreath(s,start,end) {
  if(!s.mix.voice)return
  const g=s.exertion.gain
  s.hold(g,start)
  g.setTargetAtTime(0,start,.018)
  g.setTargetAtTime(1,end,.14)
}

// Kai is always close to the listener, even when speaking on the phone.
export function mutter(s,key) {
  const clip=s.samples?.[key]
  if(!clip || !s.ok || !s.on) return
  const start=s.now()
  s.play(clip,{g:.84,bus:s.voice,pan:-.025,rev:.013,must:true})
  restBreath(s,start,start+clip.duration)
  duck(s,start,start+clip.duration-.14)
}

// A late decode can join the current line, but never play over the next.
export function platformVoice(story,key,at) {
  const s=story.n.snd
  if(!s.ok)return
  const play=clip=>{
    const off=Math.max(0,story.out.callTime-at)
    if(!s.ok || !clip || story.done || off>=clip.duration)return
    const phone=key==='sisterHome', start=s.now()
    s.play(clip,{off,g:phone?1.07:.94,bus:phone?s.phone:s.voice,pan:phone?.18:-.025,rev:0,must:true})
    if(!phone)restBreath(s,start,start+clip.duration-off)
    if(s.mix.voice)duck(s,start,start+clip.duration-off-.05)
  }
  if(s.samples[key])play(s.samples[key])
  else take(s,key).then(play)
}

function releaseSpeech(s) {
  const t=s.now()
  for(const bus of [s.duck,s.paLevel,s.railLevel,s.exertion]){
    s.hold(bus.gain,t)
    bus.gain.setTargetAtTime(1,t,.16)
  }
}
function foreground(s,start,end,rail) {
  if(!s.mix.voice)return
  duck(s,start,end)
  for(const bus of [s.paLevel,s.railLevel]){
    s.hold(bus.gain,start)
    bus.gain.setTargetAtTime(bus===s.paLevel ? .115 : rail,start,.028)
    bus.gain.setTargetAtTime(1,end,.22)
  }
}

// One speaking turn belongs to the current subtitle. Replacing it also
// invalidates any pending decoder, including a rapid skip through a choice.
export function sceneVoice(n,key,held=false) {
  const s=n.snd, previous=n.sceneLine, cue=sceneCues[key]
  n.sceneLine=null
  if(previous?.source && s.now()<previous.start+previous.dur){
    fadeStop(s,previous,.009)
    releaseSpeech(s)
  }
  if(!cue)return 0
  const [reel,off,dur]=cue
  if(!s?.ok || !s.c)return dur
  if(s.call || s.callUntil>s.now())s.hushVoice()
  const behind=key==='behind', pocong=key==='garpit1'||key==='garpit4'
  // Phone replies and the thought on the gangway can span a door crossing.
  const car=!key.startsWith('phone') && key!=='rise'
  const epoch=s.carEpoch, line=n.sceneLine={key,off,dur,pocong,start:s.now()}
  function speak(clip) {
    if(!clip || !s.ok || n.sceneLine!==line || car && epoch!==s.carEpoch)return
    const now=s.now()
    // Pages and calls can wait for decoding. Timed reactions stay on
    // the scene clock even when the player enters a car early.
    if(held || key.startsWith('phone'))line.start=now
    const delay=now-line.start
    if(delay>=dur)return
    if(pocong) {
      line.pcm=clip.getChannelData(0)
      line.rate=clip.sampleRate
    }
    line.source=s.play(clip,{off:off+delay,dur:dur-delay,bus:s.voice,
      g:behind?1.12:pocong?1.17:.97,pan:behind?.46:pocong?.085:-.025,
      lp:behind?6400:undefined,rev:0,must:true,car,track:line})
    if(line.source) {
      if(!behind && !pocong)restBreath(s,now,line.start+dur)
      foreground(s,now,line.start+dur,behind||pocong?.38:.49)
    }
  }
  if(s.samples[reel])speak(s.samples[reel])
  else take(s,reel).then(speak)
  return dur
}

// Two turns in one recording. Leave a gap in the scene for Kai to ask
// his question. If the buffer arrives late, join the current syllable.
export function leadLine(n,off,dur) {
  const s=n.snd, g=n.garpit, epoch=s.carEpoch
  const line=g.line={at:g.elapsed,off,dur}
  function speak(clip) {
    if(!clip || g.line!==line || !g.active || epoch!==s.carEpoch) return
    const delay=g.elapsed-line.at
    if(delay>=dur)return
    line.pcm=clip.getChannelData(0)
    line.rate=clip.sampleRate
    if(!s.ok)return
    const start=s.now(), end=start+dur-delay
    line.start=start-delay
    s.play(clip,{off:off+delay,dur:dur-delay,g:1.02,bus:s.voice,pan:-.04,rev:0,must:true,car:true})
    foreground(s,start,end,.63)
  }
  if(s.samples?.techLead) speak(s.samples.techLead)
  else if(s.c) take(s,'techLead').then(speak)
}

// Sample just ahead of the sound. Keep the same lip motion at zero volume.
export function leadJaw(n,line=n.garpit.line) {
  if(!line?.pcm)return 0
  const {pcm,rate,off,start}=line
  const t=start==null ? n.garpit.elapsed-line.at : n.snd.now()-start
  if(t<0 || t>=line.dur)return 0
  const a=Math.max(0,Math.floor((off+t)*rate)), b=Math.min(pcm.length,a+Math.floor(rate*.055))
  let energy=0
  for(let i=a;i<b;i+=5)energy+=pcm[i]*pcm[i]
  return Math.min(1,Math.sqrt(5*energy/Math.max(1,b-a))*7)
}

// Distinct mouth shapes for vowels and closed lips. Each landmark is in
// seconds from the clip start. Also used with the voice slider at zero.
const performances = {
  ghostCall:[2.62,'0.13 a 0.36 i 0.54 - 1.5 - 1.64 e 1.76 e 1.86 a 1.99 u 2.16 a 2.36 -'],
  ghostAsk:[3.33,'0.15 a 0.39 i 0.64 - 1.49 - 1.61 m 1.7 o 1.83 e 1.91 m 1.98 i 2.13 a 2.19 i 2.33 o 2.4 m 2.5 i 2.71 o 2.86 e 3.04 a 3.24 -'],
  ghostMemory:[4.7,'0.19 m 0.28 a 0.45 i 0.63 u 0.85 a 0.97 m 1.13 i 1.41 a 1.62 - 2.14 - 2.29 i 2.42 m 2.52 a 2.62 m 2.69 e 2.78 i 2.97 a 3.15 i 3.33 - 3.44 i 3.59 a 3.76 i 3.85 a 3.96 m 4.02 u 4.24 a 4.49 -'],
  guideHome:[6.34,'0.15 m 0.26 a 0.46 a 0.59 i 0.77 a 0.9 i 1.06 - 1.61 m 1.77 e 1.89 a 2.04 a 2.15 i 2.3 e 2.4 m 2.5 o 2.63 e 2.7 m 2.89 a 3.14 - 3.7 - 3.84 e 4 a 4.17 i 4.39 i 4.63 m 4.7 u 4.89 a 5.07 e 5.18 m 5.28 a 5.49 a 5.7 u 5.95 a 6.14 -']
}
const vowels={'-':[0,0,0],a:[.96,.02,0],e:[.56,.07,0],i:[.32,0,0],o:[.61,.9,0],u:[.34,1,0],m:[0,0,.86]}
function mouthTrack(key,clip) {
  const [length,cues]=performances[key]
  const track=new Float32Array((Math.ceil((clip?.duration||length)*30)+1)*3)
  const words=cues.split(' ')
  let prev=0,from=vowels['-']
  const samples=clip?.getChannelData(0)
  for(let i=0;i<words.length;i+=2){
    const next=Math.round(Number(words[i])*30), to=vowels[words[i+1]]
    for(let frame=prev;frame<next && frame<track.length/3;frame++){
      const f=(frame-prev)/(next-prev), mix=f*f*(3-2*f)
      for(let j=0;j<3;j++)track[frame*3+j]=from[j]+(to[j]-from[j])*mix
      if(!samples) continue
      // A short look-ahead starts the lips just ahead of each audible vowel.
      const start=Math.floor(frame*clip.sampleRate/30)
      const end=Math.min(samples.length,start+Math.floor(clip.sampleRate*.052))
      let energy=0
      for(let j=start;j<end;j+=5)energy+=samples[j]*samples[j]
      const voiced=Math.min(1,Math.sqrt(5*energy/Math.max(1,end-start))*16)
      track[frame*3]*=.09+.91*voiced
      track[frame*3+1]*=.30+.70*voiced
    }
    prev=next
    from=to
  }
  return track
}

export function visitorLine(n,key) {
  const w=n.walker, s=n.snd
  if(!w) return
  const previous=w.line?.source
  if(previous && s.carSounds?.has(previous)){
    const time=s.now(), gain=s.carSounds.get(previous)
    s.hold(gain,time)
    gain.setTargetAtTime(0,time,.009)
    previous.stop(time+.055)
    releaseSpeech(s)
  }
  w.line=null
  if(!key)return
  const clip=s.samples?.[key], guide=key==='guideHome'
  const line=w.line={key,at:w.playTime||0,shape:mouthTrack(key,clip),duration:clip?.duration||performances[key][0]}
  const epoch=s.carEpoch
  function speak(buffer){
    if(!buffer || !s.ok || w.line!==line || n.walker!==w || epoch!==s.carEpoch)return
    if(buffer!==clip){
      line.duration=buffer.duration
      line.shape=mouthTrack(key,buffer)
    }
    line.start=s.now()
    line.source=s.play(buffer,{g:guide ? .93 : key==='ghostCall' ? 1.56 : 1.16,bus:guide?s.voice:s.receiver,
      pan:guide?-.10:.13,rev:0,must:true,car:true})
    if(line.source)foreground(s,line.start,line.start+line.duration-.09,key==='ghostCall'?.29:.66)
  }
  // On a slow first visit the clip may still be decoding when she appears.
  // A quick skip or a door crossing invalidates this exact performance.
  if(clip)speak(clip)
  else if(s.ok)take(s,key).then(speak)
  return line.duration
}
