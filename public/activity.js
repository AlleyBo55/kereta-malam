const $=id=>document.getElementById(id)
const tabs=[...document.querySelectorAll('[data-group]')]
const scope=$('scope'),status=$('status'),list=$('list')
const format=new Intl.NumberFormat('en-US')
const number=n=>format.format(n)
const localTime=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
const duration=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
const text=(id,s)=>{$(id).textContent=s}
let group='stage',page=1,pages=1,pending,timer
function render({summary,rows,total,pageSize,page:current,now}){
  for(const key of ['online','recent','journeys','finished'])text(key,number(summary[key]))
  text('anonymous',number(summary.anonymous)+' anonymous')
  text('rate',summary.journeys?Math.round(100*summary.finished/summary.journeys)+'% of journeys':'No journeys yet')
  text('updated','Updated '+localTime.format(now))
  const named=group==='named'
  const labels={stage:'Last stage',device:'Device',country:'Country',city:'City'}
  const columns=named ? ['Player','Last stage','Time','Score','Device','Location','Finished'] :
    [labels[group],'Journeys','Online','Finished','Unfinished','Avg. score','Top score']
  const head=document.createElement('tr')
  for(const title of columns) {
    const cell=document.createElement('th')
    cell.scope='col'
    cell.textContent=title
    head.append(cell)
  }
  list.querySelector('thead').replaceChildren(head)
  const body=list.querySelector('tbody')
  body.replaceChildren()
  for(const row of rows) {
    const tr=body.insertRow()
    const fields=named?[row.name,row.stage,duration(row.seconds),number(row.score),row.device||'Unknown',
      [row.city,row.country].filter(Boolean).join(', ')||'Unknown',date.format(row.lastSeen)]:
      [row.label,...[row.journeys,row.online,row.finished,row.journeys-row.finished,row.averageScore,row.bestScore].map(number)]
    fields.forEach((value,i)=>{
      const cell=tr.insertCell()
      cell.dataset.title=columns[i]
      if(i===0 && group==='stage'){
        const car=document.createElement('span')
        car.className='car'
        car.textContent='CAR 0'+row.car
        cell.append(car)
      }
      const label=document.createElement('bdi')
      label.textContent=value
      cell.append(label)
    })
  }
  page=current
  pages=Math.max(1,Math.ceil(total/pageSize))
  const offset=(current-1)*pageSize
  $('empty').hidden=!!rows.length
  text('empty',named?'No scores have been submitted for this period.':'No journeys match these filters.')
  list.querySelector('table').hidden=!rows.length
  list.querySelector('.paging').hidden=!rows.length
  const noun=named?'named run':'group'
  text('range',number(offset+1)+'–'+number(offset+rows.length)+' of '+number(total)+' '+noun+(total===1?'':'s'))
  $('pages').hidden=pages<=1
  $('prev').disabled=current<=1
  $('next').disabled=current>=pages
  text('count',number(pages))
  $('page').max=pages
  if(document.activeElement!==$('page'))$('page').value=page
}
async function load(refresh=false){
  clearTimeout(timer)
  pending?.abort()
  const request=pending=new AbortController()
  const timeout=setTimeout(()=>request.abort(),10000)
  list.setAttribute('aria-busy','true')
  $('refresh').disabled=true
  if(!refresh) {
    list.querySelector('table').hidden=true
    list.querySelector('.paging').hidden=true
    $('empty').hidden=false
    text('empty','Loading journeys…')
  }
  const query=new URLSearchParams({group,status:status.value,scope:scope.value,page})
  try {
    const response=await fetch('/api/activity?'+query,{cache:'no-store',signal:request.signal})
    if(pending!==request)return
    if(response.status===403){
      text('error','Open this page on the computer running the game server.')
      $('error').hidden=false
      $('empty').hidden=true
      return
    }
    if(!response.ok)throw Error()
    const data=await response.json()
    if(pending!==request)return
    render(data)
    $('error').hidden=true
  }catch{
    if(pending!==request)return
    text('updated','Offline')
    $('empty').hidden=true
    text('error','Couldn’t refresh activity. Check the game server and try again.')
    $('error').hidden=false
  }finally{
    clearTimeout(timeout)
    if(request===pending){
      pending=null
      list.setAttribute('aria-busy','false')
      $('refresh').disabled=false
      if(!document.hidden)timer=setTimeout(()=>load(true),30000)
    }
  }
}
function go(p){
  page=Math.max(1,Math.min(pages,p))
  load()
}
for(const tab of tabs)tab.onclick=()=>{
  if(group===tab.dataset.group)return
  group=tab.dataset.group
  for(const t of tabs)t.setAttribute('aria-pressed',String(tab===t))
  scope.hidden=group==='named'
  if(group==='named') {
    scope.value='all'
    if(['online','unfinished'].includes(status.value))status.value='all'
  }
  for(const o of status.options)o.hidden=group==='named' && ['online','unfinished'].includes(o.value)
  go(1)
}
scope.onchange=status.onchange=()=>go(1)
$('prev').onclick=()=>go(page-1)
$('next').onclick=()=>go(page+1)
$('page').onchange=e=>{
  const value=e.target.valueAsNumber
  const target=Number.isSafeInteger(value)?Math.min(pages,Math.max(1,value)):page
  e.target.value=target
  if(target!==page)go(target)
}
$('page').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
$('refresh').onclick=()=>load(true)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)clearTimeout(timer)
  else load(true)
})
load()
