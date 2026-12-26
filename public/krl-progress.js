(() => {
  if (!['localhost','127.0.0.1','[::1]'].includes(location.hostname) || self !== top || location.search.includes('clean')) return
  const root = document.createElement('aside')
  root.setAttribute('aria-label','Local build progress')
  root.id='local-progress'
  document.body.append(root)
  const ui=root.attachShadow({mode:'open'})
  ui.innerHTML=`<style>
  :host{position:fixed;z-index:50;right:max(3vw,16px);top:50%;transform:translateY(-50%);font:13px/1.4 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;color:#e1e9e6;pointer-events:none}
  *{box-sizing:border-box}section,button{pointer-events:auto}button{color:inherit;background:none;font:inherit;cursor:pointer;border:0}
  section,#tab{background:#07100ff7;border:1px solid #cde4df38;box-shadow:0 18px 64px #0005}
  section{width:min(310px,92vw);max-height:calc(100dvh - 165px);overflow:auto;padding:17px 18px;border-radius:8px}
  header,footer,div{display:flex;justify-content:space-between;align-items:center;gap:10px}
  h2{font-weight:560;font-size:16px;letter-spacing:-.02em;margin:0}header button{font-size:23px;line-height:24px;color:#acc0bd}
  footer,small,#tab,label{font:11px/1.5 ui-monospace,monospace;color:#9ab3ac}
  small{letter-spacing:.07em;text-transform:uppercase}#items{display:grid;gap:0;margin:10px 0 13px}
  article{border-bottom:1px solid #b6dfdb22;padding:9px 0}b{font-weight:510}p{margin:2px 0 0;color:#abbeb9;font-size:12px}
  label{white-space:nowrap;color:#9bdbb9}label[data-state=Working],label[data-state=Testing]{color:#ffc483}label[data-state=Blocked]{color:#ff967c}
  #tab{border-radius:5px;padding:7px 10px;color:#e0e9e3}#tab::before{content:'◫ ';color:#ffad76}
  #bar{display:flex;gap:3px;margin-top:14px}i{flex:1;height:3px;border-radius:2px;background:#8cc6a8}i[data-state=Working],i[data-state=Testing]{background:#f5b267}i[data-state=Blocked]{background:#d46c5b}
  [hidden]{display:none!important}
  @media(max-width:840px),(max-height:620px){:host{right:10px}section{max-height:82dvh}#tab{writing-mode:vertical-lr;padding:7px 4px;font-size:10px}}
  </style>
  <button id="tab" hidden>Progress</button><section hidden><header><h2>Work in progress</h2><button aria-label="Collapse progress">×</button></header>
  <small id="stats"></small><div id="bar"></div><main id="items"></main><footer><span></span><time></time></footer></section>`
  const el=q=>ui.querySelector(q), box=el('section'), tab=el('#tab')
  let active=false, open=location.search.includes('progress') && innerWidth>=850 && innerHeight>=620 && !location.search.includes('preview') && !location.search.includes('go')
  try { if(sessionStorage.getItem('krl-status')==='closed') open=false } catch {}
  try { if (location.search.includes('progress') && sessionStorage.getItem('krl-status')!=='closed' && innerWidth>=665 && innerHeight>=640) open=true }catch{}
  function render() {
    const playing=document.body.classList.contains('in')
    if (playing && !active) open=false
    active=playing
    root.style.display=playing && !open && !location.search.includes('progress') ? 'none' : ''
    box.hidden=!open
    tab.hidden=open
  }
  function toggle() {
    open=!open
    render()
    try {sessionStorage.setItem('krl-status',open?'open':'closed')}catch{}
  }
  el('header button').onclick=tab.onclick=toggle
  document.addEventListener('keydown',e=>{if(e.code==='Backquote' && !e.repeat && !e.target.closest?.('input,textarea')) toggle()})
  new MutationObserver(render).observe(document.body,{attributes:true,attributeFilter:['class']})
  el('footer span').textContent='Build '+(document.querySelector('meta[name="krl-revision"]')?.content.slice(0,7)||'dev')
  let previous
  async function refresh() {
    if(document.hidden || (active && !open)) return
    try {
      const next=await (await fetch('/krl-progress.json',{cache:'no-store'})).json()
      if (previous===next.time) return
      const items=el('#items'),bar=el('#bar')
      items.replaceChildren();bar.replaceChildren()
      const clips=globalThis.__krlAudio||{}
      if (clips.music || clips.sister) {
        const row=next.rows.find(r=>r[0].startsWith('Sound ·'))
        if (row && row[1]!=='Done') {
          row[1]=clips.music && clips.sister?'Testing':'Working'
          row[2]='Found in public/audio · '+Object.keys(clips).join(', ')
        }
      }
      for(const [name,state,note] of next.rows) {
        const item=document.createElement('article')
        item.innerHTML='<div><b></b><label></label></div><p></p>'
        item.querySelector('b').textContent=name
        item.querySelector('label').textContent=state
        item.querySelector('label').dataset.state=state
        item.querySelector('p').textContent=note
        items.append(item)
        const flag=document.createElement('i')
        flag.dataset.state=state
        bar.append(flag)
      }
      const count=s=>next.rows.filter(r=>s.includes(r[1])).length
      el('#stats').textContent=count(['Done'])+' done · '+count(['Testing','Working'])+' active · '+count(['Blocked'])+' blocked'
      el('time').textContent=new Date(next.time).toLocaleTimeString('en-GB',{timeZone:'Asia/Jakarta'})+' WIB'
      previous=next.time
      render()
    }catch{}
  }
  refresh()
  setInterval(refresh,3500)
})()
