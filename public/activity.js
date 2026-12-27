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
// Reuse a filter's result only within this tab. Never persist activity data.
const recent=new Map(),inFlight=new Map()
let displayed
function requestPage(query){
  const existing=inFlight.get(query)
  if(existing)return existing.promise
  // Going back to a tab while it loads can reuse its request. Bound the
  // outstanding work even when someone rapidly changes pages or filters.
  if(inFlight.size>=3){
    const oldest=inFlight.keys().next().value
    inFlight.get(oldest).controller.abort()
    inFlight.delete(oldest)
  }
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),10000)
  const promise=fetch('/api/activity?'+query,{cache:'no-store',signal:controller.signal})
    .then(async response=>{
      if(response.status===403)return null
      if(!response.ok)throw Error()
      const data=await response.json()
      if(controller.signal.aborted || !data?.summary || !Array.isArray(data.rows))throw Error()
      if(recent.size>=12)recent.delete(recent.keys().next().value)
      recent.set(query,{data,expires:Date.now()+10000})
      return data
    }).finally(()=>{
      clearTimeout(timeout)
      if(inFlight.get(query)?.controller===controller)inFlight.delete(query)
    })
  inFlight.set(query,{controller,promise})
  return promise
}
async function load(refresh=false){
  clearTimeout(timer)
  const query=new URLSearchParams({group,status:status.value,scope:scope.value,page}).toString()
  const request=pending=Symbol()
  const cached=recent.get(query)
  const reuse=!refresh && cached && cached.expires>Date.now()
  $('error').hidden=true
  if(!reuse){
    recent.delete(query)
    list.setAttribute('aria-busy','true')
    $('refresh').disabled=true
    if(displayed!==query){
      list.querySelector('table').hidden=true
      list.querySelector('.paging').hidden=true
      $('empty').hidden=false
      text('empty','Loading journeys…')
    }
  }
  try {
    const data=reuse ? cached.data : await requestPage(query)
    if(pending!==request)return
    if(!data){
      recent.clear()
      for(const item of inFlight.values())item.controller.abort()
      inFlight.clear()
      displayed=null
      for(const key of ['online','recent','journeys','finished','anonymous','rate','updated'])text(key,'—')
      list.querySelector('tbody').replaceChildren()
      text('range','')
      list.querySelector('table').hidden=list.querySelector('.paging').hidden=true
      text('error','Open this page on the computer running the game server.')
      $('error').hidden=false
      $('empty').hidden=true
      return
    }
    render(data)
    displayed=query
  }catch{
    if(pending!==request)return
    recent.delete(query)
    text('updated','Offline')
    $('empty').hidden=true
    text('error','Couldn’t refresh activity. Check the game server and try again.')
    $('error').hidden=false
  }finally{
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
  else load()
})
load()
