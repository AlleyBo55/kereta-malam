import { CanvasTexture, SRGBColorSpace } from 'three'

// Six fictional workspaces, in the apps as they looked in 2019, drawn once, in reading order, two per row.
// CanvasTexture flips Y on upload, so the first row is at the top of the UVs.
export const SCREEN_ROWS = 3
export function createOfficeScreens(small=false) {
  const canvas = document.createElement('canvas')
  const scale = small ? 2/3 : 1
  canvas.width = 1920 * scale
  canvas.height = 600 * SCREEN_ROWS * scale
  const c = canvas.getContext('2d', {alpha:false})
  const white = '#ffffff', gray = '#a3a5ac', ink = '#192b4c', steel = '#53627b', blue = '#1968e9'
  const sans = 'Arial, sans-serif', mono = 'Menlo, Consolas, monospace'
  const box = (x,y,w,h,color,r=0) => {
    c.fillStyle=color
    if (!r) return c.fillRect(x,y,w,h)
    c.beginPath()
    c.roundRect(x,y,w,h,r)
    c.fill()
  }
  const text = (str,x,y,size,color,weight=500,width=960,align='left',font=sans) => {
    c.fillStyle=color
    c.font=weight+' '+size+'px '+font
    c.textAlign=align
    c.fillText(str,x,y,width)
  }
  const dot = (x,y,r,color) => {
    c.beginPath()
    c.arc(x,y,r,0,Math.PI*2)
    c.fillStyle=color
    c.fill()
  }
  const line = (x,y,u,v,color,w=1) => {
    c.strokeStyle=color
    c.lineWidth=w
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(u,v)
    c.stroke()
  }
  const path = (x,y,d,color) => {
    c.save()
    c.translate(x,y)
    c.fillStyle=color
    c.fill(new Path2D(d))
    c.restore()
  }
  const lens = (x,y,color) => {
    c.strokeStyle=color
    c.lineWidth=2.5
    c.beginPath()
    c.arc(x,y,6.5,0,Math.PI*2)
    c.stroke()
    line(x+4,y+4,x+11,y+11,color,2.5)
  }
  const avatar = (x,y,r,initial,color) => {
    dot(x,y,r+1,white)
    dot(x,y,r,color)
    text(initial,x,y+r*.37,r*1.05,white,700,r*1.8,'center')
  }
  function figma() {
    const sky='#139ffc', paper='#ecedf2', dark='#262628', fig='#18181a'
    box(0,0,960,600,dark)
    box(0,0,960,56,fig)
    // Five lobes, left stem, square corners on the inner edge.
    box(17,9,13,13,'#f24e1e',[7,0,0,7])
    box(30,9,13,13,'#ff7262',[0,7,7,0])
    box(17,22,13,13,'#a259ff',[7,0,0,7])
    dot(36.5,28.5,6.5,'#1abcfe')
    box(17,35,13,13,'#0acf83',[7,0,7,7])
    text('Figma',53,36,24,white,700)
    box(144,0,50,56,sky)
    const cursor='M0 0 L6 24 L10 15 L21 12Z'
    path(158,17,cursor,white)
    ;['#','','','T',''].forEach((k,i)=>text(k,220+i*40,36,23,'#e5e5ec',500,26,'center'))
    c.strokeStyle='#e5e5ec'
    c.lineWidth=2.2
    c.strokeRect(252,20,16,16)
    c.beginPath(); c.arc(380,28,9,0,Math.PI*2); c.stroke()
    // Pen nib, tilted towards the canvas.
    c.beginPath(); c.moveTo(291,37); c.lineTo(294,24); c.lineTo(302,18); c.lineTo(310,26); c.lineTo(304,34); c.closePath(); c.stroke()
    line(291,37,300,28,'#e5e5ec',2)
    text('Pulang  /  E-ticket',439,34,17,white,600)
    avatar(714,28,15,'K','#9f55df')
    avatar(739,28,15,'K','#e74787')
    box(768,10,77,36,sky,7)
    text('Share',806,34,16,white,700,63,'center')
    text('▷    75%',868,35,17,white)
    text('Layers',15,90,15,white,700)
    text('Assets',84,90,15,gray)
    text('Page 2',15,133,16,white,600)
    line(0,105,175,105,'#414145')
    line(0,153,175,153,'#414145')
    ;['#   Your trip','     ◇   Header','     ◇   Map','     T   Destination','     ◇   Ticket','#   Boarding pass','     ▢   Frame 07','     T   Departure','     T   Arrival','     ◇   Code','     ◇   Button'].forEach((label,i)=>{
      if(i===5)box(0,164+34*i,175,32,'#134568')
      text(label,15,185+34*i,14,i===0||i===5?white:'#c3c4cb',i===0||i===5?700:500,151)
    })
    box(175,56,605,544,'#b9bcd0')
    // UI prototype A, with a diagram of the train line.
    const left=232, right=496, top=118
    text('Your trip',left,108,14,'#3c405c',600)
    text('Boarding pass',right,108,14,'#2649b6',600)
    box(left,top,228,430,'#151739',15)
    text('23:36',left+15,145,12,paper,600)
    text('▮▮▮  ▰',left+165,145,12,paper)
    text('Your trip',left+17,186,29,white,700)
    text('RANGKASBITUNG LINE',left+18,212,12,'#a6abde',700)
    const stops=['Palmerah','Kebayoran','Pondok Ranji','Jurangmangu','Sudimara']
    line(left+34,252,left+34,418,'#7064ef',5)
    stops.forEach((s,i)=>{
      const y=252+i*42
      dot(left+34,y,9,'#8f81ff')
      dot(left+34,y,4,i===4?'#78f6cb':'#201b48')
      text(s,left+58,y+6,18,white,i===4?700:500)
    })
    box(left+17,475,194,48,'#7663ff',11)
    text('View ticket  →',left+114,505,18,white,700,155,'center')
    // UI prototype B. The ticket is issued to Kai twice.
    box(right,top,228,430,'#6f57ec',15)
    text('←    My tickets',right+17,159,20,white,700)
    box(right+15,181,198,282,white,11)
    text('KRL     /     1804',right+30,212,13,'#6653b8',700)
    text('Sudimara',right+30,250,32,'#211a41',700)
    text('Palmerah     →     23:57',right+31,277,15,'#675f7d')
    for(let i=0;i<19;i++)box(right+23+10*i,301,5,2,'#c1bcd9')
    dot(right+15,302,8,'#6f57ec')
    dot(right+213,302,8,'#6f57ec')
    text('PASSENGERS',right+31,334,12,'#887ea2',700)
    text('Kai, Kai',right+31,365,25,'#211a41',700)
    let bx=right+32
    for(let j=0;bx<right+196;j++){
      const width=1+(j*7%5)
      box(bx,389,width,48,'#151531')
      bx+=width+1+j%3
    }
    text('Car 07     /     Seat 01',right+114,510,15,white,600,187,'center')
    c.strokeStyle=sky
    c.lineWidth=3
    c.strokeRect(right-3,top-3,234,436)
    for(const x of [right-3,right+231])for(const y of [top-3,top+433]){
      box(x-5,y-5,10,10,sky)
      box(x-3,y-3,6,6,white)
    }
    box(570,562,80,23,sky,3)
    text('390 × 736',610,578,14,white,600,72,'center')
    path(415,282,cursor,'#dd2874')
    box(426,300,54,25,'#dd2874',5)
    text('Kai',453,318,15,white,600,40,'center')
    text('Design',794,89,15,white,700)
    text('Prototype',848,89,14,gray)
    text('Code',919,89,14,gray)
    ;['Frame','Layout Grid','Fill','Stroke','Effects','Export'].forEach((key,i)=>{
      const y=117+78*i
      line(780,y,960,y,'#414145')
      text(key,794,y+25,15,white,600)
      text('+',932,y+26,19,gray)
      if(i===2){
        box(795,y+41,19,19,'#6f57ec',3)
        text('6F57EC   100%',826,y+56,14,paper)
      }else text(['W  390      H  736','Columns (12)','','Inside          2','Drop shadow','1x          PNG'][i],795,y+56,14,gray)
    })
  }
  function vscode() {
    const bg='#1e1e1e', pale='#d9dbe0', muted='#93979f', yellow='#f8db53'
    box(0,0,960,600,bg)
    box(0,0,960,43,'#343436')
    box(0,43,49,530,'#303032')
    box(49,43,181,530,'#242426')
    // Ribbon icon and command centre.
    path(13,6,'M0 24L5 27L26 9V1Z','#1479bf')
    path(13,6,'M0 8L5 5L26 23V31Z','#139bea')
    path(39,7,'M0 0L7 3L7 27L0 30Z','#48b6fa')
    text('VS Code',58,28,18,white,600)
    text('pulang.js — pulang — Visual Studio Code',480,27,16,pale,500,425,'center')
    ;['#f56b61','#f8c459','#51c368'].forEach((s,i)=>dot(888+i*22,21,6,s))
    // Activity bar: files, search, branches, run and extensions.
    c.lineJoin='round'
    c.lineWidth=2.3
    c.strokeStyle=white
    c.strokeRect(14,64,14,18)
    c.strokeRect(20,58,14,18)
    lens(22,128,muted)
    c.strokeStyle=muted
    c.lineWidth=2.3
    for(const [x,y] of [[17,178],[17,198],[32,184]]){c.beginPath();c.arc(x,y,3.5,0,Math.PI*2);c.stroke()}
    line(17,182,17,194,muted,2.3)
    line(30,187,19,195,muted,2.3)
    c.beginPath(); c.moveTo(17,236); c.lineTo(34,246); c.lineTo(17,256); c.closePath(); c.stroke()
    for(const [x,y] of [[14,306],[14,295],[25,306]]) c.strokeRect(x,y,9,9)
    c.strokeRect(27,292,9,9)
    box(0,51,3,46,white)
    text('⚙',25,550,29,pale,500,34,'center')
    text('EXPLORER',63,71,14,pale,600)
    text('⌄  PULANG',62,104,15,white,600)
    ;['›   public','⌄   src','    #   main.css','    JS   pulang.js','    JS   office.js','    JS   seats.js','›   test','{}   package.json'].forEach((f,i)=>{
      const y=137+29*i
      if(i===3)box(49,y-20,181,29,'#3b3b3d')
      text(f,75,y,15,i===3?yellow:pale,500,146)
    })
    box(230,43,730,39,'#151516')
    box(230,43,168,39,bg)
    box(230,43,168,2,'#45a8ff')
    text('JS',247,68,15,yellow,700)
    text('pulang.js     ×',274,69,17,white)
    text('JS    office.js',417,69,16,muted)
    text('src   ›   pulang.js   ›   people',252,105,14,muted)
    const sources=[
      '// Last train to Sudimara',
      'const seats = await scan(car)',
      'const people = seats.filter(Boolean)',
      '',
      'function clockOut(name) {',
      '  if (people.includes(name)) {',
      '    return "Already on board"',
      '  }',
      '}',
      '',
      'console.log(people)'
    ]
    box(231,390,663,27,'#292d33')
    line(302,250,302,324,'#47474b')
    sources.forEach((s,i)=>{
      const y=144+26*i
      text(String(i+1),276,y,16,muted,400,28,'right',mono)
      let x=298
      for(const chunk of s.split(/(\/\/.*|"[^"]*"|\b(?:const|await|function|if|return|scan|filter|clockOut|includes|console|log|Boolean)\b)/g)){
        if(!chunk)continue
        const color=chunk.startsWith('//')?'#7fb474':chunk.startsWith('"')?'#e5a68b':
          /^(const|function)$/.test(chunk)?'#65a9e2':/^(await|if|return)$/.test(chunk)?'#d38bdf':
          /^(scan|filter|includes|log|clockOut)$/.test(chunk)?'#e4dea0':'#a5dbff'
        text(chunk,x,y,21,color,500,600,'left',mono)
        x+=c.measureText(chunk).width
      }
      if(i===10) box(x+2,y-19,2,24,white)
    })
    for(let i=0;i<74;i++) {
      if(i%13===2)continue
      const w=7+(i*137)%38
      box(893+(i%5)*2,116+i*3,w,1.5,['#76a4ca','#ad7da5','#769161','#a5a29b'][i%4])
    }
    line(230,434,960,434,'#4f5054')
    text('PROBLEMS',253,464,15,muted,600)
    text('OUTPUT',362,464,15,muted,600)
    text('TERMINAL',449,464,15,white,600)
    box(449,472,78,2,'#52a8ea')
    text('$ node pulang.js',257,503,20,pale,500,500,'left',mono)
    text('[ "Kai", "Kai" ]',257,541,25,'#ff9675',600,530,'left',mono)
    text('▮',514,539,25,'#9da5ab')
    box(0,573,960,27,'#007acc')
    text('⑂   main*       ⓧ  0     △  0',16,592,14,white)
    text('Ln 11, Col 20        Spaces: 2        UTF-8        { }  JavaScript',934,592,14,white,500,552,'right')
  }
  function stack() {
    const orange='#f48024', fg='#25292c', muted='#59646d', border='#c6cdd2', link='#1670b9'
    box(0,0,960,600,'#fdfdfd')
    box(0,0,960,5,orange)
    box(0,5,960,60,'#f3f4f5')
    line(0,65,960,65,border)
    // Bracket and radiating stack.
    path(16,37,'M0 0H4V13H33V0H37V17H0Z','#8d969f')
    path(23,43,'M0 0H23V4H0Z M1 -8L24 -4V-1L0 -4Z M4 -16L25 -8L24 -5L3 -13Z M9 -24L28 -12L26 -9L7 -21Z M17 -31L32 -15L29 -13L14 -29Z',orange)
    text('stack',69,44,28,fg)
    text('overflow',134,44,28,fg,700)
    text('Products',275,42,16,muted,600)
    box(366,14,407,39,border,6)
    box(367,15,405,37,white,5)
    lens(385,32,muted)
    text('Search…',405,40,16,muted)
    avatar(826,33,15,'K','#ac5d3b')
    text('1,804   ● 7',853,40,16,muted,700)
    line(154,65,154,600,border)
    ;['Home','Stack Overflow','Tags','Users','Jobs'].forEach((t,i)=>{
      const y=116+i*40
      if(i===1){
        box(7,y-26,147,39,'#e1e5e8',4)
        box(150,y-26,4,39,orange)
      }
      text(['⌂','●','#','◉','▤'][i],27,y,20,muted,700,23,'center')
      text(t,46,y,i===1?14:16,i===1?fg:muted,i===1?700:500,104)
    })
    text('TEAMS',19,330,13,muted,700)
    text('Q&A for work',19,356,15,fg,600)
    box(19,372,96,28,'#e1ecf4',4)
    text('Learn More',67,391,14,'#39739d',500,84,'center')
    text('Why does my code run twice?',181,122,34,fg,600,570)
    box(779,88,155,46,link,7)
    text('Ask Question',857,118,17,white,600,137,'center')
    text('Asked   tomorrow       Active   23:36       Viewed   2 times',183,158,15,muted)
    line(181,179,938,179,border)
    function votes(y,n) {
      for(const d of [-1,1]){
        dot(207,y+37*d,18,border)
        dot(207,y+37*d,17,white)
        path(197,y+37*d,d<0?'M0 4L10 -6L20 4Z':'M0 -4L10 6L20 -4Z',muted)
      }
      text(n,207,y+7,22,fg,700,40,'center')
    }
    votes(252,'7')
    text('I scanned my ticket once. Why are there two of me?',249,222,20,fg,500,655)
    box(248,243,677,76,'#edf0f2',6)
    text('console.log(passengers)',266,274,18,'#21437b',600,634,'left',mono)
    text('// [ "Kai", "Kai" ]',266,302,18,'#587059',500,634,'left',mono)
    ;['javascript','arrays','duplicates'].forEach((t,i)=>{
      const x=249+108*i
      box(x,342,101,30,'#e0eef8',5)
      text(t,x+50,362,15,'#336991',600,92,'center')
    })
    box(720,333,205,69,'#dbedfa',5)
    text('asked tomorrow at 06:00',732,354,14,muted)
    avatar(746,379,14,'K','#ad5f43')
    text('Kai',771,385,17,link,600)
    text('1,804',854,385,15,muted)
    text('1 Answer',181,434,23,fg,600)
    line(181,450,938,450,border)
    votes(519,'1')
    text('You didn’t get off the first time.',249,505,26,fg,700,665)
    path(249,536,'M0 10L5 5L13 13L31 -5L36 0L13 23Z','#289164')
    text('Accepted',296,553,16,'#287253',600)
    avatar(832,550,15,'K','#ad5f43')
    text('Kai',856,557,17,link,600)
  }
  function jira() {
    // The two sidebars Jira Cloud had until 2020: a blue one for the product
    // and a grey one for the project.
    const nav='#0747a6', pale='#f4f5f7', lineColor='#dfe1e6'
    box(0,0,960,600,white)
    box(0,0,50,600,nav)
    for(let i=0;i<3;i++)path(29-i*5,14+i*6,'M0 0H15V15C10 15 8 12 8 8V6H6Q0 6 0 0', ['#ffffff','#b9d3ff','#7fb0ff'][i])
    text('☆',25,80,22,white,500,24,'center')
    lens(23,112,white)
    text('+',25,160,28,white,500,24,'center')
    text('?',25,541,20,white,700,24,'center')
    avatar(25,572,14,'K','#a44ca7')
    box(50,0,140,600,pale)
    line(190,0,190,600,lineColor)
    box(62,22,34,34,'#5b58d3',5)
    text('P',79,47,23,white,700,28,'center')
    text('Pulang',103,37,17,ink,700)
    text('Software project',103,53,11,steel,500,84)
    ;['KRL board  ▾','Backlog','Active sprints','Reports','Releases','Issues and filters','Pages','Components','Project settings'].forEach((s,i)=>{
      const y=98+i*41
      if(i===2)box(54,y-25,132,37,'#e4e8ef',4)
      text(['▥','☰','▦','◔','⚑','▤','❐','✣','⚙'][i],70,y,17,i===2?blue:steel,600,22,'center')
      text(s,86,y,15,i===2?blue:ink,i===2?700:500,101)
    })
    c.save()
    c.translate(0,-50)
    text('Projects    /    Pulang    /    KRL board',202,95,16,steel)
    text('Jira',936,96,20,'#2684ff',700,60,'right')
    text('Last train sprint',201,144,34,ink,700)
    box(731,109,167,39,'#e9eef6',4)
    text('Complete sprint',813,135,16,steel,700,151,'center')
    text('•••',926,135,20,steel,600,28,'center')
    box(202,169,144,37,lineColor,4)
    box(204,171,140,33,white,3)
    lens(220,186,steel)
    for(let i=0;i<4;i++) avatar(379+i*26,188,16,'ARNK'[i],['#008479','#d16630','#4b75be','#a44ca7'][i])
    text('Only My Issues      Recently Updated',519,194,15,steel,600)
    const tasks=[
      ['Fix duplicate','passengers','BUG',237,'R'],
      ['Make exit signs','visible at night','DESIGN',239,'N'],
      ['Wake Kai up','at Sudimara','CRITICAL',241,'K'],
      ['Remove second','reflection','BUG',242,'A'],
      ['Close all doors','','RELEASE',208,'A'],
      ['Clock Kai in','tomorrow at 06:00','RELEASE',217,'K']
    ]
    const tones={BUG:'#c33927',CRITICAL:'#ad2519',DESIGN:'#6554c0',RELEASE:'#186e56'}
    for(let i=0;i<3;i++){
      const x=201+i*249
      box(x,230,240,420,'#ebeff5',5)
      text(['TO DO     2','IN PROGRESS     2','DONE     2   ✓'][i],x+15,260,15,i===2?'#177b61':steel,700)
      for(let j=0;j<2;j++){
        const [first,last,tag,id,assignee]=tasks[i*2+j]
        const y=277+j*151
        box(x+8,y+2,224,141,'#d0d9e6',6)
        box(x+8,y,224,141,white,6)
        text(first,x+21,y+28,20,ink,600,202)
        text(last,x+21,y+52,20,ink,600,202)
        const w=tag.length*9+18, color=tones[tag]
        box(x+21,y+66,w,22,color+'24',4)
        text(tag,x+21+w/2,y+82,13,color,700,w-10,'center')
        box(x+21,y+106,17,17,i===2?'#23a776':tag==='BUG'?'#e04d3b':blue,3)
        text(i===2?'✓':'!',x+29,y+120,14,white,700,14,'center')
        text('KRL-'+id,x+47,y+120,15,steel,600)
        avatar(x+202,y+113,14,assignee,{K:'#a44ca7',R:'#d16630',N:'#4b75be',A:'#008479'}[assignee])
      }
    }
    c.restore()
  }
  function slack() {
    // One aubergine sidebar, search at the right of the channel header.
    const side='#3f0e40', fg='#1d1c1d', muted='#696769', soft='#cdb8cc'
    box(0,0,960,600,white)
    box(0,0,262,600,side)
    // Four rounded strokes crossing around an open centre.
    for(const [x,y,w,h,color] of [[31,14,7,15,'#36c5f0'],[40,22,15,7,'#2eb67d'],[33,31,7,15,'#ecb22e'],[16,31,15,7,'#e01e5a'],
      [22,22,7,7,'#36c5f0'],[40,14,7,7,'#2eb67d'],[42,31,7,7,'#ecb22e'],[24,40,7,7,'#e01e5a']]) box(x,y,w,h,color,3.5)
    text('Pulang',66,31,22,white,700)
    path(140,21,'M0 0L6 6L12 0Z',white)
    dot(72,46,5,'#2bac76')
    text('Kai',83,52,16,soft)
    text('Slack',246,31,16,soft,700,60,'right')
    text('≡   All Threads',20,96,17,soft)
    text('Channels',20,132,16,soft,600)
    text('⊕',240,132,17,soft,500,22,'center')
    ;['general','design','engineering','incident-2336','random'].forEach((t,i)=>{
      const y=162+i*33, bold=i===0||i===3
      if(i===0) box(0,y-23,262,32,'#1164a3')
      text('#',22,y,18,bold?white:soft,500)
      text(t,42,y,18,bold?white:soft,bold?700:500,170)
      if(i===3){box(220,y-17,27,21,'#e01e5a',10);text('2',233.5,y-1,15,white,700,20,'center')}
    })
    text('Direct Messages',20,350,16,soft,600)
    text('⊕',240,350,17,soft,500,22,'center')
    ;['Nadia','Dimas','Bayu','Kai','Kai'].forEach((t,i)=>{
      const y=381+i*33
      dot(27,y-6,6,i>2?'#2bac76':soft)
      if(i<3) dot(27,y-6,3.6,side)
      text(t,42,y,18,i>2?white:soft,i>2?700:500)
      if(i===4) text('(you)',74,y,15,soft)
    })
    text('Apps',20,566,16,soft,600)
    text('#general',284,34,22,fg,700)
    text('☆   |   7   |   1   |   Add a topic',285,56,14,muted)
    box(706,18,166,34,'#c9c8c9',5)
    box(707,19,164,32,white,4)
    lens(722,34,muted)
    text('Search',742,41,16,muted)
    text('@   ☆   ⋮',948,41,18,muted,600,72,'right')
    line(262,72,960,72,'#dddddd')
    line(292,112,940,112,'#dddddd')
    box(577,99,78,26,'#d5d5d5',13)
    box(578,100,76,24,white,12)
    text('Today',616,117,15,fg,700,60,'center')
    const colors={Nadia:'#4b75be',Dimas:'#d16630',Kai:'#a44ca7'}
    ;[['Nadia','20:58','Yang terakhir pulang, tolong matiin lampu ya'],
      ['Dimas','21:04','Duluan ya. Kai masih di meja tuh'],
      ['Kai','23:36','Oke, ini udah di kereta'],
      ['Kai','23:36','Lima menit lagi, masih di kantor']].forEach(([who,when,msg],i)=>{
      const y=150+i*83
      box(292,y,48,48,colors[who],8)
      text(who[0],316,y+34,29,white,700,40,'center')
      text(who,354,y+18,21,fg,700)
      const after=354+c.measureText(who).width+10
      text(when,after,y+18,16,muted)
      text(msg,354,y+46,23,fg,500,586)
    })
    box(292,484,648,82,'#b9b8b9',9)
    box(293,485,646,80,white,8)
    text('Message #general',310,515,19,'#8b898b')
    ;['B','I','S'].forEach((t,i)=>{
      text(t,318+i*30,551,17,'#868486',700,20,'center')
      if(i===2) line(371,545,385,545,'#868486',2)
    })
    box(892,527,36,29,'#007a5a',5)
    path(903,534,'M0 0L15 7.5L0 15L3 7.5Z',white)
    text('Kai',294,587,15,muted,700)
    text('is typing…',321,587,15,muted)
  }
  function dashboard() {
    const bg='#11161c', card='#1b232b', pale='#dbe5ea', muted='#93a2ac', mint='#53d3a7', warm='#fe9061'
    box(0,0,960,600,bg)
    // The company mark from the wall behind reception.
    c.strokeStyle=warm
    c.lineWidth=5
    for(const r of [17,9]) {c.beginPath();c.arc(46,45,r,Math.PI,0);c.stroke()}
    text('Pulang',76,49,31,white,700)
    text('Live',192,49,31,muted)
    dot(764,38,7,mint)
    text('All systems normal',932,45,18,pale,500,170,'right')
    ;[['ON BOARD','2',warm],['TICKETS TODAY','1,804',pale],['CRASH FREE','99.7%',mint],['OPEN PRs','7',pale]].forEach(([label,value,color],i)=>{
      const x=28+i*229.67
      box(x,72,215,126,card,8)
      box(x,82,4,106,color,2)
      text(label,x+20,104,16,muted,700)
      text(value,x+19,174,60,color,700,180)
    })
    box(28,212,588,360,card,8)
    text('PASSENGERS',48,246,17,muted,700)
    text('last train',176,246,17,muted)
    // Evening peak, then a tail that never quite reaches empty.
    const left=88, step=11.1, floor=524
    for(let i=0;i<4;i++) {
      const y=floor-i*78
      line(left,y,596,y,'#2b3640')
      text(String(i*200),76,y+5,15,muted,500,40,'right')
    }
    const value=i=>30+520*Math.exp(-(((i-14)/9)**2))+[14,-9,22,3,-16][i%5]*(i<32?1:.35)
    const plot=()=>{
      c.beginPath()
      for(let i=0;i<=45;i++) c.lineTo(left+i*step,floor-(i>43?6:value(i)*.39))
    }
    plot()
    c.lineTo(left+45*step,floor); c.lineTo(left,floor); c.closePath()
    const fade=c.createLinearGradient(0,300,0,floor)
    fade.addColorStop(0,'#53d3a770'); fade.addColorStop(1,'#53d3a708')
    c.fillStyle=fade; c.fill()
    plot()
    c.lineJoin='round'; c.strokeStyle=mint; c.lineWidth=4; c.stroke()
    line(left+45*step,436,left+45*step,floor,warm,2)
    dot(left+45*step,floor-6,7,warm)
    box(532,410,64,30,warm,6)
    text('2 left',564,431,17,'#2b1710',700,56,'center')
    ;['18:00','19:30','21:00','22:30','23:57'].forEach((t,i)=>text(t,left+i*127,553,16,i===4?warm:muted,i===4?700:500,60,i===4?'right':i?'center':'left'))
    box(630,212,302,360,card,8)
    text('BY CAR',650,246,17,muted,700)
    for(let i=0;i<7;i++) {
      const y=282+i*43, hot=i===6
      text('Car '+(i+1),650,y+6,19,hot?warm:pale,hot?700:500)
      box(714,y-10,164,20,'#2b3640',4)
      if(hot) box(714,y-10,164,20,warm,4)
      text(hot?'2':'0',912,y+7,20,hot?warm:muted,700,24,'right')
    }
  }
  ;[figma,vscode,stack,jira,slack,dashboard].forEach((draw,i)=>{
    c.save()
    c.scale(scale,scale)
    c.translate(i%2*960,Math.floor(i/2)*600)
    c.beginPath()
    c.rect(0,0,960,600)
    c.clip()
    draw()
    c.restore()
  })
  const texture = new CanvasTexture(canvas)
  texture.name = 'Kai’s workspaces'
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = small ? 2 : 4
  return texture
}
