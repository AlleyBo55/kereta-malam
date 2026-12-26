import * as T from 'three'

// Painted in linear scene units after sRGB decoding. No dependency on fonts,
// artwork or live web pages from the apps in Kai's office.
export function paint(w,h,draw){
  const c=document.createElement('canvas')
  c.width=w; c.height=h
  draw(c.getContext('2d'),w,h)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

export function plane(root,x,y,z,w,h,material,ry=0,rx=0){
  const obj=new T.Mesh(new T.PlaneGeometry(w,h),material)
  obj.position.set(x,y,z)
  obj.rotation.set(rx,ry,0,'YXZ')
  root.add(obj)
  return obj
}

export function wordmark(){
  return paint(1024,256,c=>{
    c.fillStyle='#fe9061'
    for(let i=0;i<3;i++){
      c.beginPath()
      c.arc(127,135,106-32*i,Math.PI,0)
      c.lineTo(233-32*i,208)
      c.lineWidth=21
      c.strokeStyle=c.fillStyle
      c.stroke()
    }
    c.fillStyle='#fff1d6'
    c.font='bold 204px Arial'
    c.fillText('pulang',273,175)
  })
}

export function sprintBoard(rnd) {
  return paint(1024,512,c=>{
    c.fillStyle='#818884'; c.fillRect(0,0,1024,512)
    c.fillStyle='#203034';c.font='bold 38px Arial'
    c.fillText('Pulang   /   Sprint 07',40,62)
    for(let i=0;i<4;i++){
      const x=40+i*246
      c.fillStyle='#203034'; c.font='24px Arial'
      c.fillText(['BACKLOG','IN PROGRESS','REVIEW','SHIPPED'][i],x,124)
      c.fillRect(x,140,203,2)
      for(let j=0;j<[6,4,3,1][i];j++){
        c.save(); c.translate(x+(j%2)*108,159+Math.floor(j/2)*108)
        c.rotate((rnd()-.5)*.21)
        c.fillStyle=['#d3a853','#c5837e','#679b94'][Math.floor(3*rnd())]; c.fillRect(0,0,89,87)
        c.fillStyle='#443d34'
        for(let b=0;b<4;b++)c.fillRect(9,14+9*b,25+38*rnd(),2)
        c.restore()
      }
    }
  })
}
