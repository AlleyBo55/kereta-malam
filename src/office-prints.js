import { cupPrint, kapal } from './office-coffee.js'
import { paint } from './office-surfaces.js'

// Everything pinned, taped or drawn on in the office shares one sheet.
// x, y, width, height in sheet pixels.
const W=2048, H=1600
export const prints={
  kapal:[1096,1260,236,336], takeaway:[0,1454,692,142],
  whiteboard:[0,0,1160,650], okr:[1164,0,436,620], poster:[1604,0,440,620],
  line:[0,654,436,620], cork:[440,654,896,600],
  marquee:[1340,654,376,92], mineral:[1340,750,376,112], sosro:[1340,866,376,120],
  pucuk:[1340,990,376,156], cola:[1340,1150,376,120], temp:[1340,1274,144,60],
  galon:[1340,1340,376,228], carton:[700,1280,392,238],
  swallow:[700,1522,390,72],
  wifi:[1720,654,324,220], label:[1720,878,324,190], pizza:[1720,1072,324,324],
  photo:[1720,1400,190,150], badge:[1914,1400,120,180],
  note0:[0,1280,170,170], note1:[174,1280,170,170], note2:[348,1280,170,170], note3:[522,1280,170,170]
}
export const printUV=(name,a,b)=>{
  const [x,y,w,h]=prints[name]
  return [(x+1+a*(w-2))/W,1-(y+1+(1-b)*(h-2))/H]
}

const hand='"Marker Felt","Bradley Hand","Segoe Print","Comic Sans MS",cursive'
export function officePrints(small){
  const s=small?.5:1
  return paint(W*s,H*s,c=>{
    c.scale(s,s)
    // Neutral gutters keep distant mip levels from darkening the paper edges.
    c.fillStyle='#b9b5aa';c.fillRect(0,0,W,H)
    const box=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
    const text=(t,x,y,size,color,font='Arial',align='left',weight='bold',max)=>{
      c.font=weight+' '+size+'px '+font;c.fillStyle=color;c.textAlign=align
      c.fillText(t,x,y,max)
    }
    const stroke=(points,color,w=4)=>{
      c.strokeStyle=color;c.lineWidth=w;c.lineCap=c.lineJoin='round'
      c.beginPath();points.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.stroke()
    }
    const arrow=(x,y,u,v,color)=>{
      const a=Math.atan2(v-y,u-x)
      stroke([[x,y],[(x+u)/2+3,(y+v)/2-3],[u,v]],color)
      stroke([[u-17*Math.cos(a-.5),v-17*Math.sin(a-.5)],[u,v],[u-17*Math.cos(a+.5),v-17*Math.sin(a+.5)]],color)
    }
    const on=(name,draw)=>{
      const [x,y,w,h]=prints[name]
      c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.translate(x,y);draw(w,h);c.restore()
    }
    const bubble=(x,y,w,h,t,color)=>{
      stroke([[x+3,y],[x+w,y+3],[x+w-2,y+h],[x,y+h-3],[x+2,y-2]],color)
      text(t,x+w/2,y+h/2+10,29,color,hand,'center','500',w-14)
    }
    on('kapal',(w,h)=>kapal(c,w,h))
    on('takeaway',(w,h)=>cupPrint(c,w,h))
    on('whiteboard',(w,h)=>{
      box(0,0,w,h,'#e9ede9')
      // Half-wiped notes from last week under tonight's flow.
      c.globalAlpha=.055
      for(let i=0;i<13;i++){
        const x=60+(i*317)%1010,y=90+(i*211)%500
        stroke([[x-70,y+24],[x-20,y-16],[x+30,y+20],[x+85,y-12]],i%3?'#35516a':'#7a3a35',34)
      }
      c.globalAlpha=1
      const ink='#26343c',blue='#235bab',red='#c5362c',green='#22784d'
      text('Ticket flow  v7',42,62,42,ink,hand,'left','500')
      stroke([[42,77],[178,73],[312,78]],ink)
      bubble(44,122,168,72,'Buy',blue)
      arrow(218,158,270,158,ink)
      bubble(278,122,176,72,'Scan QR',blue)
      arrow(460,158,520,158,ink)
      stroke([[622,92],[728,160],[622,228],[524,160],[622,92]],blue)
      text('on board?',624,168,27,blue,hand,'center','500')
      arrow(732,158,806,158,ink);text('no',752,143,24,ink,hand,'left','500')
      bubble(814,122,196,72,'Sit down',green)
      arrow(622,232,622,306,ink);text('yes',638,276,24,ink,hand,'left','500')
      bubble(522,314,212,72,'then who is it?',red)
      stroke([[518,352],[430,380],[366,300],[366,206]],red)
      stroke([[353,223],[366,204],[381,222]],red)
      // Phone wireframes.
      for(let i=0;i<3;i++){
        const x=52+i*138
        stroke([[x,414],[x+108,412],[x+110,604],[x+1,606],[x,414]],ink)
        stroke([[x+14,438],[x+70,437]],ink)
        if(i===0)for(let j=0;j<4;j++)stroke([[x+15,466+j*28],[x+92-j*9,465+j*28]],blue,3)
        if(i===1)for(let j=0;j<11;j++)stroke([[x+17+j*7,470],[x+17+j*7,540]],ink,1+j%3*2)
        if(i===2){stroke([[x+16,462],[x+92,540]],ink,2);stroke([[x+92,462],[x+16,540]],ink,2)}
        stroke([[x+16,575],[x+92,575]],green,13)
      }
      text('TO DO',796,300,34,ink,hand,'left','500')
      ;['demo  10:00','fix double scan','ask Kai','ask the other Kai'].forEach((t,i)=>{
        const y=348+i*54
        stroke([[800,y-20],[822,y-20],[822,y+2],[800,y+2],[800,y-20]],ink,3)
        if(i<1)stroke([[803,y-12],[811,y-2],[831,y-28]],green,5)
        text(t,842,y,31,i===3?red:ink,hand,'left','500')
      })
      text('DO NOT ERASE !!',780,600,36,red,hand,'left','500')
      stroke([[774,614],[1042,609]],red)
    })
    on('okr',(w,h)=>{
      box(0,0,w,h,'#f3efe3');box(0,0,w,96,'#1f3a3d')
      text('Q4  /  OKR',28,64,42,'#fff1d6')
      ;[['Everyone gets home',.94],['Late trains < 5 min',.71],['1 passenger, 1 ticket',.5],['Lights off by 21:00',.07]].forEach(([t,v],i)=>{
        const y=150+i*112
        text(t,28,y,29,'#26353a','Arial','left','bold',380)
        box(28,y+20,380,22,'#d8d3c3');box(28,y+20,380*v,22,['#2b8a75','#e09a45','#e09a45','#cf4f38'][i])
        text(Math.round(v*100)+'%',408,y+72,24,'#6c726c','Arial','right')
      })
    })
    on('poster',(w,h)=>{
      box(0,0,w,h,'#e8683f')
      c.lineWidth=36;c.strokeStyle='#ffe4c1'
      for(let i=0;i<3;i++){c.beginPath();c.arc(w/2,302,178-59*i,Math.PI,0);c.stroke()}
      text('SHIP IT.',w/2,430,89,'#fff4df','Arial','center')
      text('THEN GO HOME.',w/2,498,47,'#40231c','Arial','center')
      text('pulang  /  product + engineering',w/2,579,21,'#40231c','Arial','center')
    })
    on('line',(w,h)=>{
      box(0,0,w,h,'#eef1ed');text('Rangkasbitung Line',28,56,34,'#213a34','Arial','left','bold',380)
      box(28,76,380,5,'#43a047')
      stroke([[72,128],[72,560]],'#43a047',12)
      ;['Tanah Abang','Palmerah','Kebayoran','Pondok Ranji','Jurangmangu','Sudimara','Rawa Buntu','Serpong'].forEach((t,i)=>{
        const y=128+i*61.7
        c.beginPath();c.arc(72,y,14,0,7);c.fillStyle=i===5?'#e8683f':'#fff';c.fill();c.lineWidth=5;c.strokeStyle='#28563b';c.stroke()
        text(t,108,y+10,28,'#263b36','Arial','left',i===5?'bold':'500')
      })
    })
    on('cork',(w,h)=>{
      box(0,0,w,h,'#b98c5a')
      for(let i=0;i<5200;i++)box((i*127.3)%w,(i*71.9+i*i*.013)%h,3,2,i%2?'#97693d':'#cda370')
      // Snapshots from outings. Everybody is a silhouette at this distance.
      const pic=(x,y,a,n,caption,sky)=>{
        c.save();c.translate(x,y);c.rotate(a)
        box(5,7,214,220,'#0003');box(0,0,214,220,'#f5f1e6');box(13,13,188,151,sky)
        for(let i=0;i<n;i++){
          const u=13+188*(i+.5)/n,z=108+9*(i%2)
          c.fillStyle=['#c68b67','#a86d4c','#d7a27c'][i%3];c.beginPath();c.arc(u,z,13,0,7);c.fill()
          c.fillStyle='#231c1c';c.beginPath();c.arc(u,z-4,14,Math.PI,0);c.fill()
          box(u-17,z+14,34,164-z-14,['#e8683f','#386f70','#e1b04b','#44547c'][i%4])
        }
        text(caption,107,199,24,'#34302c',hand,'center','500')
        c.fillStyle='#c9392e';c.beginPath();c.arc(107,6,8,0,7);c.fill()
        c.restore()
      }
      pic(38,32,-.05,5,'Puncak 2023','#7fb0bb')
      pic(306,54,.04,4,'launch day!','#4c5a80')
      pic(590,28,-.03,6,'bukber','#d6924f')
      pic(64,318,.05,3,'lembur club','#263752')
      pic(334,336,-.05,5,'last day','#9a8f80')
      c.save();c.translate(612,300);c.rotate(.03)
      box(0,0,236,250,'#f2e9c6');text('KAS PANTRY',20,42,28,'#27363c')
      ;['Dimas   20k','Nadia   20k','Bayu    -','Kai      20k','Kai      20k'].forEach((t,i)=>text(t,22,86+i*33,25,i>2?'#bd3a30':'#384449',hand,'left','500'))
      c.restore()
    })
    // Labels adapted from Jaga Minimarket's lapak.ts and stock.ts. The
    // chiller reuses these strips across the curved fronts of its bottles.
    const oval=(x,y,rx,ry,color,angle=0)=>{
      c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);c.fill()
    }
    const script='"Snell Roundhand","Brush Script MT",Georgia,serif'
    const tea=(w,h)=>{
      const shade=c.createLinearGradient(0,0,w,h)
      shade.addColorStop(0,'#8e190b');shade.addColorStop(.49,'#ef4212');shade.addColorStop(1,'#a41307')
      box(0,0,w,h,shade)
      stroke([[0,h*.87],[w*.33,h*.96],[w*.71,h*.93],[w,h*.79]],'#ffca56',7)
      for(const [x,y,a] of [[42,h*.42,.58],[w-40,h*.49,-.71]]) {
        oval(x,y,36,14,'#248635',a); oval(x,y+18,30,10,'#7fc443',-a*.7)
      }
      c.translate(w/2,h*.5);c.rotate(-.065)
      c.shadowColor='#7a210c';c.shadowOffsetY=3
      text('Teh Pucuk',0,0,h*.46,'#fffdea','Georgia','center','italic bold',254)
      text('Harum',5,h*.34,h*.36,'#fff5cc','Georgia','center','italic bold',186)
    }
    on('marquee',tea)
    on('pucuk',tea)
    on('sosro',(w,h)=>{
      box(0,0,w,h,'#652209')
      c.translate(w/2,h*.5);c.rotate(-.1)
      text('Tehbotol',0,2,70,'#fff9ee',script,'center','italic bold',285)
      stroke([[-110,10],[30,8],[110,13]],'#fff9ee',3)
      oval(0,34,68,20,'#fff9ee');oval(0,34,65,17,'#c82410')
      text('SOSRO',0,43,26,'#fff9ee','Arial','center')
    })
    on('cola',(w,h)=>{
      box(0,0,w,h,'#d91611')
      text('Coca-Cola',w/2,76,78,'#fff',script,'center','italic bold',275)
      text('ORIGINAL TASTE',w/2,104,16,'#fff','Arial','center')
      stroke([[0,85],[34,105],[89,115],[199,124],[315,101],[376,92]],'#fff',6)
    })
    for(const id of ['galon','mineral']) on(id,(w,h)=>{
      box(0,0,w,h,'#2f7fbe')
      box(0,h*.17,w,h*.55,'#f4feff')
      stroke([[0,h*.32],[67,h*.12],[96,h*.19],[149,h*.05],[201,h*.16],[251,h*.09],[306,h*.25],[364,h*.11]],'#97ddfa',h*.08)
      text('AQUA',w/2,h*.628,h*.50,'#1356a4','Georgia','center','bold',w*.82)
      text(id==='galon'?'19 LITER':'AIR MINERAL    600 mL',w/2,h*.932,h*.17,'#fff','Arial','center','bold',w*.72)
    })
    on('temp',(w,h)=>{
      box(0,0,w,h,'#0a1419')
      text('4°C',w/2,48,48,'#89ffbc','monospace','center')
    })
    on('carton',(w,h)=>{
      box(0,0,w,h,'#b88d56')
      box(0,43,w,97,'#185083')
      text('AQUA',w/2,119,87,'#fff9e0','Georgia','center','italic bold')
      text('AIR MINERAL',w/2,178,30,'#1b4576','Arial','center')
      text('24 × 600 mL',22,218,21,'#462e18')
      text('↑ ↑',w-58,220,38,'#462e18')
      box(w/2-22,0,44,73,'#ffe6a954')
      box(24,13,79,43,'#eee6d8')
      for(let i=0;i<24;i++)box(30+i*2.8,18,1+i%2,30,'#3c3732')
    })
    on('swallow',(w,h)=>{
      box(0,0,w,h,'#155bb2')
      for(const x of [7,24,w-45,w-28])
        stroke([[x,11],[x+17,h/2],[x,61]],'#659ddd',7)
      text('Swallow',w/2+2,59,64,'#103d90','Arial','center','italic 900',270)
      text('Swallow',w/2,56,64,'#a6d3fc','Arial','center','italic 900',270)
    })
    on('wifi',(w,h)=>{
      box(0,0,w,h,'#fbf8ee');text('WiFi',24,56,45,'#e8683f');text('pulang-guest',24,108,33,'#26353a')
      text('pass:  limamenitlagi',24,154,28,'#26353a','Arial','left','500',280);text('cuci gelas sendiri ya :)',24,200,26,'#6d6a60',hand,'left','500',280)
    })
    on('label',(w,h)=>{
      box(0,0,w,h,'#eee9dc');box(16,16,130,11,'#30363a');box(16,38,190,8,'#8a8b87');box(16,54,160,8,'#8a8b87')
      for(let i=0;i<44;i++)box(17+i*6.6,88,1+i*7%5,66,'#23282b')
      text('PULANG  /  LT. 7',17,179,21,'#23282b')
    })
    on('pizza',(w,h)=>{
      box(0,0,w,h,'#d5b182');c.fillStyle='#b63b2a';c.beginPath();c.arc(w/2,h/2,116,0,7);c.fill()
      text('PIZZA',w/2,h/2+3,62,'#f7e5c4','Arial','center');text('MALAM',w/2,h/2+43,34,'#f7e5c4','Arial','center')
      c.fillStyle='#8f6f4a55';c.beginPath();c.arc(250,268,38,0,7);c.fill()
    })
    on('photo',(w,h)=>{
      box(0,0,w,h,'#efe8d8');box(9,9,w-18,h-18,'#c4966a')
      for(const [x,y,r,shirt] of [[67,62,18,'#386f70'],[121,76,15,'#e8683f']]){
        box(x-r*1.3,y+r,r*2.6,h-y-r-9,shirt);c.fillStyle='#c68b67';c.beginPath();c.arc(x,y,r,0,7);c.fill()
        c.fillStyle='#231c1c';c.beginPath();c.arc(x,y-4,r+1,Math.PI,0);c.fill()
      }
    })
    on('badge',(w,h)=>{
      box(0,0,w,h,'#f7f1e4');box(0,0,w,46,'#e8683f');text('pulang',60,32,26,'#fff','Arial','center')
      box(36,58,48,54,'#9db0b0');c.fillStyle='#c68b67';c.beginPath();c.arc(60,81,12,0,7);c.fill();c.fillStyle='#231c1c';c.beginPath();c.arc(60,78,13,Math.PI,0);c.fill();box(43,95,34,17,'#26353a')
      text('KAI',60,145,30,'#26353a','Arial','center');text('Design',60,167,17,'#6d6a60','Arial','center')
    })
    ;[['#f3cf55',['jangan','lupa','pulang']],['#ef9fa8',['demo','10:00','!!']],['#97cfc2',['5 menit','lagi']],['#f3cf55',['call','Kakak']]].forEach(([color,lines],i)=>on('note'+i,(w,h)=>{
      box(0,0,w,h,color);box(0,0,w,24,'#0000000d')
      lines.forEach((t,j)=>text(t,w/2,(lines.length===3?54:72)+j*43,38,'#38342c',hand,'center','500',154))
    }))
  })
}
