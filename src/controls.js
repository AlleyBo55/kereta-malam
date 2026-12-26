// iPads can report a fine pointer while a trackpad is connected.
export function touchDevice(){
  return !!(globalThis.matchMedia?.('(pointer:coarse)').matches || globalThis.navigator?.maxTouchPoints>0)
}

// Rotate the combined keyboard and stick input into the camera's horizontal
// frame before restricting the office to its single aisle. Reuse out per step.
export function walkDirection(out,yaw,forward,right,aisleOnly) {
  const length=Math.hypot(forward,right)
  const scale=1/Math.max(1,length)
  const c=Math.cos(yaw), s=Math.sin(yaw)
  out.x=aisleOnly ? 0 : (right*c-forward*s)*scale
  out.z=(-right*s-forward*c)*scale
  // Suppress drift and sprint fatigue while looking directly at a desk.
  if(aisleOnly && Math.abs(out.z)<=.05) out.z=0
  out.moving=aisleOnly ? out.z!==0 : length>.05
}

// Movement, look and sprint own independent pointer IDs. Starting a drag
// on Run also lets the right thumb steer without needing a third finger.
export function bindControls({canvas,camera,me,locked,canRun,activateTouch,adjustZoom}){
  const el=id=>document.getElementById(id)
  const pad=el('touchPad'), stick=el('stick'), thumb=stick.querySelector('i')
  const run=el('runFast'), zoom=el('touchZoom'), tip=el('lookTip'), turn=el('turn')
  const axis={x:0,y:0}
  let move=null,look=null,sprint=null,active=false,visible=false,aimed=false

  function enable(){
    if(active)return
    active=true
    document.body.classList.add('touch-ui')
    pad.append(stick,turn)
    activateTouch()
  }

  function releaseRun(){
    if(!sprint)return
    sprint=null
    run.setAttribute('aria-pressed','false')
  }
  function stopMove(){
    if(!move)return
    move=null
    axis.x=axis.y=0
    thumb.style.transform=''
    stick.classList.remove('moving')
    if(!active)stick.style.display='none'
  }
  function reset(){
    releaseRun()
    stopMove()
    look=null
  }
  function end(e){
    if(move?.id===e.pointerId)stopMove()
    if(look?.id===e.pointerId)look=null
    if(sprint?.id===e.pointerId)releaseRun()
  }
  function capture(target,e){
    target.setPointerCapture(e.pointerId)
    return {id:e.pointerId,x:e.clientX,y:e.clientY}
  }
  function steer(e){
    const dx=e.clientX-move.x,dy=e.clientY-move.y
    const d=Math.hypot(dx,dy)||1
    const power=Math.max(0,Math.min(1,(d-4)/(move.range-4)))
    axis.x=power*dx/d
    axis.y=power*dy/d
    thumb.style.transform='translate('+axis.x*move.range+'px,'+axis.y*move.range+'px)'
  }
  function pan(e,p){
    const dx=e.clientX-p.x,dy=e.clientY-p.y
    const rate=(e.pointerType==='mouse'?.0034:.0052)*camera.fov/62
    me.ty+=dx*rate
    me.tp=Math.max(-1.556,Math.min(1.2,me.tp+dy*rate))
    p.x=e.clientX;p.y=e.clientY
    if(!aimed&&active&&Math.abs(dx)+Math.abs(dy)>1){
      aimed=true
      tip.hidden=true
    }
  }
  canvas.addEventListener('pointerdown',e=>{
    if(locked())return
    if(e.pointerType!=='mouse'&&e.clientX<innerWidth*.42){
      if(move)return
      move=capture(canvas,e)
      move.range=44
      if(active){
        // A press on a chevron moves immediately. A swipe anywhere else on
        // the left starts relative to the thumb, including on larger tablets.
        const r=stick.getBoundingClientRect()
        move.range=r.width*.334
        const x=r.x+r.width/2,y=r.y+r.height/2
        if(Math.hypot(x-move.x,y-move.y)<=r.width/2){
          move.x=x;move.y=y
          steer(e)
        }
      }else{
        stick.style.cssText='display:block;left:'+move.x+'px;top:'+move.y+'px'
      }
      stick.classList.add('moving')
    }else if(!look)look=capture(canvas,e)
  })
  canvas.addEventListener('pointermove',e=>{
    if(locked())return
    if(move?.id===e.pointerId)steer(e)
    else if(look?.id===e.pointerId)pan(e,look)
  })
  run.addEventListener('pointerdown',e=>{
    if(locked()||sprint||!canRun())return
    e.preventDefault()
    sprint=capture(run,e)
    run.setAttribute('aria-pressed','true')
  })
  run.addEventListener('pointermove',e=>{
    if(sprint?.id===e.pointerId&&!locked()&&!look)pan(e,sprint)
  })
  for(const target of [canvas,run]){
    for(const name of ['pointerup','pointercancel','lostpointercapture'])target.addEventListener(name,end)
  }
  zoom.onclick=()=>{
    if(!locked())adjustZoom(zoom.getAttribute('aria-pressed')==='true'?1:.65)
  }
  function zoomState(value){
    if(!active)return
    const close=value<.99
    zoom.setAttribute('aria-pressed',String(close))
    zoom.setAttribute('aria-label',close?'Reset zoom':'Zoom in')
    zoom.querySelector('span').textContent=close?'1×':'Zoom'
  }
  if(activateTouch){
    if(touchDevice())enable()
    else {
      const onFirstTouch=e=>{
        if(e.pointerType==='mouse')return
        enable()
        window.removeEventListener('pointerdown',onFirstTouch,true)
      }
      window.addEventListener('pointerdown',onFirstTouch,true)
    }
  }
  return {
    axis,reset,zoomState,
    get running(){return !!sprint},
    sync(n,blocked,down){
      if(!active)return
      const show=!blocked&&!n.wait
      if(visible!==show){
        pad.hidden=!show
        visible=show
        if(!show){
          reset()
          if(zoom.getAttribute('aria-pressed')==='true')adjustZoom(1)
        }
      }
      if(!show)return
      if(n.home||down)releaseRun()
      if(n.home&&!turn.hidden)turn.hidden=true
      if(run.hidden!==(!!n.home||down))run.hidden=!!n.home||down
      if(zoom.hidden!==!!n.home)zoom.hidden=!!n.home
      const hideTip=aimed||!!n.home||n.age>6.5||n.round>0
      if(tip.hidden!==hideTip)tip.hidden=hideTip
      if(down)reset()
    }
  }
}
