import { sceneVoice, visitorLine } from './recordings.js'
// Hold the car clock for reading, but let each conversation keep moving.
export const thoughts={
  garpit:[
    ['Kai', 'Bang… dari tadi manggil saya, ya? Butuh apa?', 'Hey… was that you calling out to me? Do you need something?'],
    ['Pocong', 'Minta rokok sebatang, Mas. Tangan saya masih diiket.', 'Could you spare a cigarette? My hands are still tied.'],
    ['Kai', 'Ada satu di kantong. Lho, kok nggak basah, ya?', 'I’ve got one in my pocket. Wait… how’s it still dry?'],
    ['Kai', 'Adanya GarPit. Mau nggak, Bang?', 'All I’ve got is a GarPit. Want it?'],
    ['Pocong', 'Mau, Mas. Tolong nyalain sekalian, ya.', 'Yes, please. Could you light it for me too?']
  ],
  offer:[
    ['Kai', 'Dia mau bilang sesuatu. Kok suaranya dari HP gue?', 'She’s trying to tell me something. Why’s her voice coming through my phone?'],
    ['Perempuan itu  /  The woman', 'Kai… boleh minta Indomie Gorengnya?', 'Kai… could I have your Indomie Mi Goreng?'],
    ['Kai', 'Yang tadi ngapung? Kok dia tahu nama gue?', 'The one that was floating in the water? How does she know my name?'],
    ['Perempuan itu  /  The woman', 'Masih suka bilang “lima menit lagi” tiap diajak pulang?', 'Do you still say “five more minutes” when someone asks if you’re ready to go home?'],
    ['Kai', 'Cara dia ngomong… kayak temen sekantor gue dulu.', 'The way she talks… she sounds like a friend from my old job.']
  ],
  empty:[
    ['Lho… yang duduk di sini tadi ke mana?', 'Wait… where’d everyone go? They were sitting right here.'],
    ['Gue cuma merem sebentar. Keretanya belum berhenti.', 'I only closed my eyes for a second. The train hasn’t even stopped.']
  ],
  crack:[['Aduh, kacanya retak. Mundur, Kai.', 'Oh no, the window’s cracking. Back up, Kai.']],
  flood:[
    ['Anjir, dingin banget! Masuk sampai ke sepatu gue.', 'Damn, that’s cold! The water’s already in my shoes.'],
    ['Bentar… di luar kering. Ini air dari mana?', 'Wait… it’s dry out there. Where’s all this water coming from?']
  ],
  swim:[['Kaki gue nggak napak. Napas dulu… ayo, dikit lagi.', 'I can’t reach the floor. Breathe… come on, almost there.']],
  shadow:[
    ['Astaga… sejak kapan dia di situ?', 'Oh God… how long has she been standing there?'],
    ['Gue merinding… pelan-pelan. Masih bisa lewat.', 'I’ve got chills… Easy. I can still get past her.']
  ],
  glass:[
    ['Dingin banget. Sidik jari gue nempel di es.', 'It’s freezing. I can see my fingerprints in the ice.']
  ],
  blood:[
    ['Darah? Ini darah siapa? Ya Tuhan… gue kena, nggak?', 'Blood? Whose blood is this? Oh God… did I get any on me?']
  ],
  prints:[['Itu bekas sepatu gue. Tumit kirinya udah aus.', 'Those are my footprints. The left heel’s worn down.']],
  crowd:[['Kenapa semuanya senyum ke gue?', 'Why are they all smiling at me?']],
  gone:[['Masih ada yang ketawa. Di sebelah gue, persis.', 'Someone’s still laughing. Right next to me.']],
  count:[['Dua orang? Yang satu lagi di mana?', 'Two passengers? Where’s the other one?']],
  eyes:[['Gue kedip. Mata di kaca itu ikut kedip.', 'I blinked. The eyes in the window blinked too.']],
  rooms:[
    ['Lho… itu meja gue. Ini kan kantor startup tempat gue dulu kerja.', 'Wait… that’s my desk. I’m back at the startup where I used to work.'],
    ['Tadi gue cuma buka pintu gerbong. Kok gue bisa balik ke sini? Kenapa sekarang?', 'I just opened the door to the next car. How did I end up back here? Why now?'],
    ['Gue pasti ketiduran di kereta. Ini cuma mimpi… kan?', 'I must’ve fallen asleep on the train. This is just a dream… right?']
  ],
  blackout:[
    ['Dua puluh meter. Tadi gue udah hitung.', 'Twenty metres. I counted my steps.'],
    ['Harusnya udah sampai dari tadi.', 'I should’ve reached the door ages ago.']
  ]
}
export const phoneText=[
  null,'Baru jalan dari Palmerah, Kak. Dapet yang terakhir.',
  null,'Lampunya udah gue bawa ke kantor minggu lalu.',
  null,'Kak, coba cek laptop kantor gue yang lama. Gue tinggal di kamar.',
  null,'Gue denger suara orang ngetik. Pas gue pilih jawaban, langsung berhenti.',
  'Gue diem. Tapi sepatunya masih bunyi.',
  null,'Alarm itu cuma bunyi jam enam pagi.',
  null,'Udah kelihatan Sudimara. Jangan buka pintu kamar gue dulu, Kak.'
]
const $=id=>document.getElementById(id)
export class Thoughts {
  constructor(story) {
    this.story=story
    this.active=false
    this.keep=$('keepPacket')
    this.keep.onclick=e=>{e.stopPropagation();this.close(false)}
    this.screen=$('thoughtScreen')
    this.next=$('thoughtNext')
    this.next.onclick=e=>{e.stopPropagation();this.advance()}
    this.screen.onclick=()=>{if(!this.choosing)this.advance()}
  }
  get last() { return this.page === thoughts[this.kind]?.length-1 }
  get conversation() { return this.kind==='offer' || this.kind==='garpit' }
  get live() { return this.active && (this.conversation || this.kind==='shadow' || this.kind==='blood') }
  get choosing() { return this.conversation && this.last }
  show(kind='offer') {
    if(this.active || this.story.locked || !thoughts[kind]) return false
    if(kind==='offer' && !this.story.canOffer) return false
    if(kind==='garpit' && !this.story.canAsk) return false
    this.kind=kind
    this.page=0
    this.active=true
    this.frame=true
    this.story.readout.hidden=true
    this.story.until=0
    this.screen.hidden=false
    this.screen.dataset.beat=kind
    document.body.classList.add('thinking')
    this.draw()
    this.next.focus({preventScroll:true})
    return true
  }
  draw() {
    const lines=thoughts[this.kind], line=lines[this.page]
    const n=this.story.n
    if(this.kind==='offer') visitorLine(n,null)
    sceneVoice(n,this.kind+this.page,true)
    if(this.kind==='offer' && (this.page===1 || this.page===3))
      visitorLine(n,this.page===1?'ghostAsk':'ghostMemory')
    const [speaker,id,en] = this.conversation ? line : ['Kai  /  Dalam hati',...line]
    $('thoughtSpeaker').textContent=speaker
    this.keep.hidden=!this.choosing
    $('thoughtID').textContent=id
    $('thoughtEN').textContent=en
    $('thoughtIndex').textContent='0'+(this.page+1)+'   /   0'+lines.length
    this.next.hidden=this.next.disabled=false
    const cigarette=this.kind==='garpit'
    this.keep.textContent=cigarette?'Walk past  /  Lewati':'Keep it  /  Simpan'
    this.next.textContent=this.choosing?(cigarette?'Give GarPit  /  Berikan':'Give Indomie  /  Berikan'):this.last?'Continue  /  Lanjut':'Next  /  Lanjut'
    this.screen.dataset.page=String(this.page)
  }
  advance() {
    if (!this.active || this.story.paused) return
    if(!this.last) {
      this.page++
      this.story.n.snd?.cloth?.(.14,.042)
      this.draw()
      return
    }
    this.close(this.choosing)
  }
  close(give) {
    if(!this.active || this.story.paused) return
    sceneVoice(this.story.n,null)
    if(this.kind==='offer' || this.kind==='shadow') visitorLine(this.story.n,null)
    this.active=false
    this.screen.hidden=true
    this.story.until=this.story.time+.54
    document.body.classList.remove('thinking')
    $('c').focus({preventScroll:true})
    if(this.kind==='offer') this.story.decide(give)
    if(this.kind==='garpit') this.story.decideSmoke(give)
  }
}
