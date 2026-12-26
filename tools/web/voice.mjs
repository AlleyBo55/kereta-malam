// Optional build-time synthesis. Only the finished audio enters the game.
import { rename, writeFile, rm } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

// Check complete MPEG Layer III frames, skipping the optional ID3v2 tag.
export function validMp3(b) {
  if (b.length<1024 || b.length>1024*1024) return false
  let i=0, frames=0
  if (b.toString('ascii',0,3)==='ID3') {
    i=10+b.subarray(6,10).reduce((size,v)=>size*128+(v&127),0)
    if (b[5]&16) i+=10
  }
  while(i+4<=b.length) {
    if (i+128===b.length && b.toString('ascii',i,i+3)==='TAG') break
    const version=(b[i+1]>>3)&3, index=b[i+2]>>4, rate=(b[i+2]>>2)&3
    if (b[i]!==255 || (b[i+1]&230)!==226 || version===1 || !index || index===15 || rate===3) return false
    const kbps=(version===3?[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160])[index]
    const hz=[44100,48000,32000][rate]/(version===3?1:version===2?2:4)
    i+=Math.floor((version===3?144000:72000)*kbps/hz)+((b[i+2]>>1)&1)
    if (i>b.length) return false
    frames++
  }
  return frames>=3
}

export async function renderVoice(chat,wake,key,request=fetch) {
  if (!key) throw new Error('Set OPENAI_API_KEY in your shell to pre-render voice lines.')
  const lines=new Set(chat.filter(r=>r[1].toLowerCase()==='sister' && r[3]).map(r=>r[3]))
  if (wake) lines.add(wake)
  const takes={}
  for (const input of lines) {
    const response=await request('https://api.openai.com/v1/audio/speech',{
      method:'POST', redirect:'error', signal:AbortSignal.timeout(60000),
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({model:'gpt-4o-mini-tts',voice:'coral',response_format:'mp3',input,
        instructions:'Speak only the supplied Indonesian dialogue. Use casual native Jakarta Indonesian, like a caring older sister quietly talking to her younger brother on the phone at night. Warm, intimate, slightly tired and worried. Natural conversational pace with short pauses. No theatrical horror delivery.'})
    })
    if (!response.ok) throw new Error('Speech request failed (HTTP '+response.status+').')
    const audio=Buffer.from(await response.arrayBuffer())
    if (!validMp3(audio)) throw new Error('The speech service returned invalid or truncated MP3 audio.')
    takes[input]=audio.toString('base64')
  }
  if (!lines.size) throw new Error('No spoken lines found.')
  return takes
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const target=new URL('../../src/phone-takes.js',import.meta.url)
  const tmp=new URL(target.href+'.'+process.pid+'.tmp')
  try {
    const {CHAT,WAKE}=await import('../../src/call.js')
    const takes=await renderVoice(CHAT,WAKE,process.env.OPENAI_API_KEY)
    await writeFile(tmp,'// Optional AI-generated speech. Regenerate with npm run voice.\nexport const PHONE_TAKES = '+JSON.stringify(takes,null,2)+'\n')
    await rename(tmp,target)
    console.log('Saved '+Object.keys(takes).length+' AI-generated Indonesian phone lines.')
  } catch (err) {
    await rm(tmp,{force:true})
    console.error(err.message)
    process.exitCode=1
  }
}
