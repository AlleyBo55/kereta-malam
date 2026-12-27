import * as THREE from 'three';
import { airGLSL } from './platform-material.js';

// All the printed, painted and illuminated surfaces share a single 1K sheet per stop.
// Labels facing the other track have the two neighbour arrows reversed.
const route = ['Tanah Abang', 'Palmerah', 'Kebayoran', 'Pondok Ranji', 'Jurangmangu', 'Sudimara', 'Rawa Buntu'];
const exits = ['Jl. Tentara Pelajar', 'Kebayoran Lama', 'Pondok Ranji', 'Bintaro Xchange', 'Jl. Jombang Raya'];
const paper = '#edece4', ink = '#0b2460', green = '#69b329', red = '#bd2514', amber = '#ffd649';
const size = 1024;

const sheets=new Map();
function atlas(i, led) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = canvas.getContext('2d'), areas = {}, name = route[i + 1];
  const outbound = i === 3 ? '2' : '1';
  let seed = 31415 + i;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h) };
  const text = (s, x, y, px, color, width, align = 'left', font = 'Arial, sans-serif') => {
    g.font = 'bold ' + px + 'px ' + font; g.textBaseline = 'middle'; g.textAlign = align;
    g.fillStyle = color; g.fillText(s, x, y, width);
  };
  function tile(id, x, y, w, h, color, print) {
    areas[id] = [(x + 1) / size, 1 - (y + h - 1) / size, (x + w - 1) / size, 1 - (y + 1) / size];
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    fill(color, 0, 0, w, h); print(w, h);
    const shade = g.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, '#130f1460'); shade.addColorStop(.11, '#22171004');
    shade.addColorStop(.78, '#100e1511'); shade.addColorStop(1, '#170f1733');
    fill(shade, 0, 0, w, h);
    for (let j = 0; j < w * h / 290; j++) fill('#31200c0e', random() * w, random() * h, 1 + random() * 3, 2 + random() * 14);
    g.restore();
  }
  for (const reverse of [0, 1]) {
    tile('kai' + reverse, 8, 8 + reverse * 230, 1008, 218, paper, (w, h) => {
      const left = route[i + reverse * 2], right = route[i + 2 - reverse * 2];
      fill(ink, 0, 159, w, 59);
      for (let j = 0; j < 2; j++) {
        g.fillStyle = ink; g.beginPath(); g.moveTo(w - 190 + j * 80, 161);
        g.lineTo(w, 90 + j * 29); g.lineTo(w, 107 + j * 53); g.lineTo(w - 142 + j * 80, 161); g.fill();
      }
      fill(ink, 28, 38, 81, 81); fill(paper, 47, 53, 43, 30);
      fill(paper, 51, 90, 8, 8); fill(paper, 79, 90, 8, 8); fill(paper, 47, 102, 43, 4);
      g.beginPath(); g.strokeStyle = green; g.lineWidth = 10; g.arc(165, 78, 38, 0, 2 * Math.PI); g.stroke();
      text('R0' + (i + 2), 165, 80, 30, ink, 57, 'center');
      text(name, 236, 84, 100, ink, 708);
      text('←  ' + left, 26, 190, 34, paper, 450);
      text(right + '  →', w - 26, 190, 34, paper, 450, 'right');
      for (const x of [11, w - 11]) for (const y of [12, h - 12]) { fill('#888777', x, y, 5, 5); fill('#15181d', x, y + 2, 5, 2) }
    });
  }
  tile('led', 8, 468, 680, 118, '#060406', (w, h) => {
    text(led[0] + '   PERON ' + outbound, 18, 33, 44, '#ff521e', w - 36, 'left', 'monospace');
    text(led[1].replace('.', ':'), 18, 87, 44, '#ff521e', w - 36, 'left', 'monospace');
    for (let x = 0; x < w; x += 5) fill('#0a0205', x, 0, 1.3, h);
    for (let y = 0; y < h; y += 5) fill('#0a0205', 0, y, w, 1.3);
  });
  tile('peron', 700, 468, 316, 118, '#0b1e52', () => {
    text(outbound, 34, 49, 64, amber, 46, 'center'); text('Peron', 34, 85, 15, amber, 54, 'center'); text('Platform',34,102,11,amber,57,'center');
    g.beginPath(); g.strokeStyle = green; g.lineWidth = 5; g.arc(85, 56, 19, 0, 2 * Math.PI); g.stroke();
    text('R', 85, 57, 23, paper, 22, 'center');
    ['Serpong, Parung Panjang', 'Maja, Rangkasbitung'].forEach((s, j) => text(s, 116, 40 + 37 * j, 24, amber, 191));
  });
  tile('post', 8, 597, 92, 418, i===2?'#008bca':ink, (w, h) => {
    if(i===2){
      for(const [word,x,y] of [['PONDOK',27,29],['RANJI',68,153]])
        Array.from(word).forEach((c,k)=>text(c,x,y+k*47,42,paper,36,'center'));
      return;
    }
    [...name].forEach((s, j) => text(s.toUpperCase(), w / 2, 34 + j * 311 / (name.length - 1), 36, paper, 70, 'center'));
    fill(green, 8, h - 44, w - 16, 4); text('R0' + (i + 2), w / 2, h - 21, 23, paper, 69, 'center');
  });
  tile('exit', 112, 597, 398, 105, '#ffca20', () => {
    text('→', 18, 50, 68, '#10131e', 66); text('Exit', 104, 35, 47, '#10131e', 175);
    text(exits[i], 105, 80, 25, '#302c27', 275);
  });
  tile('notice', 112, 714, 385, 119, i===0?'#0c2141':'#c62722', () => {
    if(i===0){
      text('2',40,45,66,amber,60,'center'); text('Peron',40,91,18,amber,64,'center');
      text('R',104,56,34,green,44,'center');
      text('Tanah Abang',147,60,39,amber,216);
      return;
    }
    if(i===1){
      fill(ink,0,0,385,119);
      text('2',40,45,66,amber,60,'center'); text('Peron',40,91,18,amber,64,'center');
      text('R',104,56,34,green,44,'center');
      text('Palmerah',147,34,32,amber,215);
      text('Tanah Abang',147,82,32,amber,215);
      return;
    }
    text('No smoking', 106, 60, 45, paper, 259);
    g.strokeStyle = paper; g.lineWidth = 6; g.beginPath(); g.arc(55, 58, 36, 0, 7); g.moveTo(30, 32); g.lineTo(80, 83); g.stroke();
    fill(paper, 32, 59, 38, 7); fill(paper, 74, 59, 4, 7);
  });
  if (i === 2) {
    tile('lift', 112, 845, 384, 95, ink, () => {
      text('↑↓', 30, 45, 48, amber, 74);
      fill(paper, 117, 21, 5, 54);
      text('Lift', 145, 46, 49, paper, 190);
    });
  }
  if (i >= 3) {
    // Reuse a spare strip for the undergrowth beyond the open platforms.
    // This only supplies the shadowed core. Branches near the mesh have depth.
    tile('leaves', 112, 968, 384, 47, '#0b140f', (w, h) => {
      const tones = ['#203222', '#16241d', '#213621', '#344827', '#273827', '#415331'];
      for (let k = 0; k < 320; k++) {
        const x = random()*w, y = random()*h, l = 3+random()*6;
        g.fillStyle = tones[Math.floor(random()*tones.length)];
        for (let j = 0; j < 9; j++) {
          g.beginPath();
          g.ellipse(x + random()*20-10, y + random()*16-8, l, .35*l, random()*3, 0, Math.PI*2);
          g.fill();
        }
      }
    });
  }
  if(i===0){
    tile('way',112,845,92,169,ink,()=>{
      fill('#ffc025',0,0,92,79);
      text('↑',11,19,32,'#1b2025',40);
      text('Keluar',9,44,22,'#1b2025',81);
      text('Exit',9,65,14,'#1b2025',68);
      text('↑  Toilet',7,103,17,paper,77);
      text('↑  Musala',7,136,17,paper,77);
    });
    for(const [j,bank] of ['BNI','ATM','ATM'].entries()){
      tile('cash'+j,210+98*j,845,93,162,['#de3a11','#b81124','#df6a12'][j],()=>{
        fill(paper,0,0,93,43); text(bank,47,24,28,j===1?'#cc1436':'#086878',76,'center');
        text('tarikan tunai',47,55,12,paper,81,'center');
        fill('#252832',13,67,67,95); fill('#807b75',18,72,57,59);
        fill('#103850',23,77,47,43); fill('#61a9af',26,82,40,20);
        fill('#ececd9',29,86,32,3);fill('#c2d2de',27,108,15,3);
        fill('#59f9b2',59,136,12,2); fill('#13161b',21,149,43,4);
      });
    }
  }
  if (i===1 || i===4) {
    for(const n of [2,3]) tile('line'+n,112+97*(n-2),845,90,118,ink,()=>{
      text(String(n),45,54,84,amber,75,'center');
      text('Platform',45,101,13,paper,72,'center');
    });
  }
  tile('office', 523, 597, 296, 75, ink, () => text('Staff only', 148, 38, 36, paper, 274, 'center'));
  tile('fire', 840, 597, 176, 75, red, () => text('APAR', 88, 38, 44, paper, 145, 'center'));
  tile('poster', 523, 684, 223, 328, '#dfebee', () => {
    fill(ink, 0, 0, 223, 100); text('Watch your', 12, 35, 31, paper, 200);
    text('belongings', 12, 72, 31, paper, 200); fill(amber, 0, 101, 223, 8);
    fill(ink, 81, 151, 61, 38); fill('#dfebee', 90, 160, 43, 29); fill(ink, 51, 180, 121, 72);
    fill('#dfebee', 77, 181, 7, 71); fill('#dfebee', 141, 181, 7, 71);
    text('Beware of pickpockets', 111, 287, 17, ink, 208, 'center'); fill(red, 0, 314, 223, 14);
  });
  tile('map', 758, 684, 258, 328, paper, () => {
    fill('#078852', 0, 0, 258, 41); text('Rangkasbitung Line', 13, 23, 23, paper, 225);
    fill('#078852', 30, 61, 6, 241);
    [...route, 'Serpong', 'Rangkasbitung'].forEach((s, j) => {
      const y = 63 + j * 30;
      if (j === 8) { fill(paper, 26, y - 19, 16, 8); fill('#078852', 31, y - 17, 4, 4) }
      fill(j === i + 1 ? red : '#078852', 24, y - 9, 18, 18); fill(paper, 29, y - 4, 8, 8);
      text(s, 51, y, 19, j === i + 1 ? red : ink, 189);
    });
  });
  fill('#fff', 499, 972, 22, 45);
  areas.solid = [510 / size, .026, 510 / size, .026];
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return { map, areas };
}

// Train times on the indicators, stop by stop.
const due=['23.36','23.42','23.50','23.53','23.57'];
// Heights of the underside of each roof, for the drop rods.
const roof=[3.94,3.28,3.03,3.28,3.10];

/** Signs, posters and indicators of one section, placed by depth from the
 *  platform edge and distance along it. Plates keep a casing and shadow gap. */
export function platformFittings(i, section) {
  let sheet=sheets.get(i);
  if(!sheet || sheet.gone) {
    sheet=atlas(i,['KA 1804','RANGKASBITUNG  '+due[i]]);
    sheet.map.addEventListener('dispose',()=>{sheet.gone=true});
    sheets.set(i,sheet);
  }
  const { map, areas } = sheet;
  const P=[],C=[],U=[],N=[],I=[];
  const metal=[.09,.106,.12],dark=[.012,.016,.022],grey=[.23,.25,.26];
  function quad(id,x,y,z,a,b,light,glow=0) {
    const [u,v,u1,v1]=areas[id],n=P.length/3;
    const k=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],l=Math.hypot(...k)||1;
    for(const [du,dv] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      P.push(x+(a[0]*du+b[0]*dv)/2,y+(a[1]*du+b[1]*dv)/2,z+(a[2]*du+b[2]*dv)/2);
      U.push(du>0?u1:u,dv>0?v1:v);
      N.push(k[0]/l,k[1]/l,k[2]/l);
      C.push(...(typeof light==='number'?[light,light,light]:light),glow);
    }
    I.push(n,n+1,n+2,n,n+2,n+3);
  }
  function box(x,y,z,w,h,d,color=metal) {
    for(const s of [-1,1]) {
      quad('solid',x+s*w/2,y,z,[0,0,-s*d],[0,h,0],color);
      quad('solid',x,y,z+s*d/2,[s*w,0,0],[0,h,0],color);
      quad('solid',x,y+s*h/2,z,[w,0,0],[0,0,-s*d],color);
    }
  }
  const at=(s,depth)=>(s>0?1.62:-5.62)+s*depth;
  /** a plate that faces the track */
  function plate(s,id,depth,along,y,w,h,glow=0) {
    const x=at(s,depth),face=-s,label=id==='kai'?'kai'+ +(face<0):id;
    box(x-face*.022,y,-along,.04,h+.03,w+.03,dark);
    quad(label,x,y,-along,[0,0,-face*w],[0,h,0],1,glow);
  }
  /** a two-sided board across the platform, on rods from the roof */
  function hang(s,id,depth,along,y,w,h,glow=0,top=roof[i]) {
    const x=at(s,depth),z=-along;
    box(x,y,z,w+.045,h+.045,.085,dark);
    for(const q of [-1,1]) {
      quad(id==='kai'?'kai'+ +(q<0):id,x,y,z+q*.0445,[q*w,0,0],[0,h,0],1,glow);
      box(x+q*w*.37,(y+h/2+top)/2,z,.018,top-y-h/2,.018,grey);
    }
  }
  /** the station name lengthwise overhead, legible from inside a train */
  function name(s,depth,along,y,w=2.6,h=.56,glow=.16,top=roof[i]) {
    plate(s,'kai',depth,along,y,w,h,glow);
    const x=at(s,depth)+s*.022;
    for(const q of [-1,1]) box(x,(y+h/2+top)/2,-along+q*w*.38,.02,top-y-h/2,.02,grey);
  }
  const hall=section==='hall';
  if(i===0) {
    if(section==='open') for(const s of [1,-1]) {
      plate(s,'kai',7.93,10,1.62,2.6,.56,.03);
      plate(s,'post',5.70,5,1.75,.25,1.13);
    } else if(hall) {
      // The foot of the two escalators is at 15 m, and they rise towards 3 m.
      hang(1,'exit',4.80,16.15,3.06,1.47,.389,.22,4.36);
      plate(1,'kai',7.99,17.1,3.02,2.7,.58,.10);
      plate(1,'way',2.075,18.7,1.78,.47,.85,.12);
      for(const a of [2.5,7.5]) plate(1,'post',2.075,a,1.75,.25,1.13,.03);
      hang(1,'led',1.42,9.4,3.02,1.5,.26,3.2,4.36);
      hang(1,'peron',1.45,5.0,2.98,1.68,.60,.18,4.36);
      plate(1,'map',7.99,19.95,1.55,.70,.89);
      name(-1,1.95,15,3.02,2.8,.6,.16,4.0);
      hang(-1,'notice',1.45,10.1,3.0,1.97,.595,.18,4.36);
      for(const a of [7.5,17.5]) plate(-1,'post',2.075,a,1.75,.25,1.13,.03);
      plate(-1,'way',2.075,12.5,1.78,.47,.85,.12);
      plate(-1,'poster',7.99,5,1.55,.62,.91);plate(-1,'map',7.99,10,1.55,.70,.89);
    } else for(const s of [1,-1]) {
      name(s,1.95,10,3.02,2.8,.6,.16,4.0);
      for(const a of [2.5,12.5]) plate(s,'post',2.075,a,1.75,.25,1.13,.03);
      plate(s,'poster',7.99,5,1.55,.62,.91);
    }
  } else if(i===1) {
    const right=hall?6:14;
    plate(1,'post',3.955,right,1.62,.20,1.05);
    plate(1,'kai',5.74,hall?5.0:4,2.28,2.42,.53,.10);
    hang(1,'kai',2.35,hall?12:8,2.70,2.0,.44,.10);
    if(hall) {
      hang(1,'led',1.55,8,2.72,1.5,.26,3.2);
      hang(1,'exit',5.05,9.55,2.42,1.47,.389,.2,3.0);
      plate(1,'fire',5.74,3.0,1.55,.276,.118);
      hang(1,'peron',2.2,1.2,2.68,1.68,.56,.12);
    }
    for(const [id,d] of [['line2',1.15],['line3',5.45]]) hang(-1,id,d,7.8,2.62,.42,.54,.10,3.5);
    name(-1,3.02,8,2.62,2.0,.44,.08,3.2);
    if(hall) {hang(-1,'notice',2.1,12.2,2.62,1.7,.52,.12,3.3);plate(-1,'map',2.90,4,1.62,.62,.79)}
    // The wall across the third track
    for(const a of [5,15]) plate(-1,'kai',13.03,a,2.52,2.2,.48,.05);
  } else if(i===2) {
    if(hall) {
      plate(1,'kai',5.955,5.3,2.88,2.7,.58,.12);
      plate(1,'map',5.955,9.2,1.42,.70,.89);plate(1,'poster',5.955,10.4,1.42,.62,.91);
      plate(1,'office',5.945,12.75,1.62,.66,.167);plate(1,'fire',5.955,11.6,1.52,.276,.118);
      hang(1,'exit',4.55,8.15,2.52,1.47,.389,.2);
      hang(1,'led',1.35,9.4,2.62,1.5,.26,3.2);
      hang(1,'peron',1.55,14.2,2.56,1.68,.56,.14);
      plate(1,'kai',5.955,15.4,1.62,2.4,.52,.03);
    } else plate(1,'kai',5.955,10,1.62,2.4,.52,.03);
    for(const s of [1,-1]) for(const a of [2.5,12.5]) plate(s,'post',2.385,a,1.66,.21,.98,.04);
    plate(-1,'kai',5.955,6.2,1.62,2.4,.52,.03);plate(-1,'poster',5.955,12.1,1.42,.62,.91);plate(-1,'map',5.955,2.2,1.42,.70,.89);
    hang(-1,'kai',1.8,9.4,2.6,2.1,.46,.10);
    if(!hall) hang(1,'kai',1.8,9.4,2.6,2.1,.46,.10);
  } else if(i===3) {
    hang(1,'kai',1.75,9.4,2.76,2.1,.46,.10);hang(-1,'kai',1.75,9.4,2.76,2.1,.46,.10);
    if(hall) {
      hang(1,'peron',2.0,14.4,2.70,2.0,.62,.14);hang(1,'led',1.55,2.3,2.78,1.5,.26,3.2);
      hang(1,'exit',4.75,18.1,2.56,1.47,.389,.2,3.1);
    }
    plate(1,'kai',5.58,4.4,1.52,2.4,.52);plate(1,'kai',5.58,14.4,1.52,2.4,.52);
    plate(-1,'poster',5.57,6.9,1.45,.62,.91);plate(-1,'map',5.57,8.2,1.45,.70,.89);plate(-1,'kai',5.57,9.9,2.62,2.4,.52,.06);
    for(const s of [1,-1]) plate(s,'post',3.045,11.8,1.62,.21,1.05);
  } else {
    hang(1,'kai',1.75,9.9,2.62,2.1,.46,.08);
    plate(1,'post',2.775,6,1.68,.21,1.05,.02);plate(1,'post',2.775,14,1.68,.21,1.05,.02);
    // At the two playable exits the line of sight to a 6.3 m sign ran
    // straight through a column. Keep the boards between uprights.
    plate(1,'kai',5.42,hall?4.72:12,1.52,2.3,.5);
    if(hall) {
      plate(1,'kai',5.42,18.95,1.52,2.05,.45);
      hang(1,'led',1.45,1.9,2.66,1.5,.26,3.2);
      hang(1,'exit',4.45,13.6,2.6,1.47,.389,.14,3.2);
      plate(1,'map',5.42,10.4,1.42,.70,.89);plate(1,'notice',5.42,15.3,1.5,.96,.30);
      // The butterfly roof drains at the posts. A matching pair of
      // slotted castings takes surface water from behind the tactile band.
      // The dark bed is 1 mm over the baked slab, blades another 3 mm up.
      function drain(x,z) {
        const top=(u,v,w,d,h,c)=>quad('solid',x+u,h,z+v,[w,0,0],[0,0,-d],c);
        const iron=[.224,.226,.212],rim=[.51,.51,.48];
        top(0,0,.194,.522,-.029,[.011,.014,.013]);
        for(const s of [-1,1]) {
          top(.082*s,0,.015,.50,-.026,iron);
          top(0,.243*s,.16,.017,-.026,iron);
          top(.076*s,0,.003,.496,-.025,rim);
          for(const t of [-1,1]) top(.071*s,.243*t,.008,.008,-.024,rim);
        }
        for(let j=-9;j<=9;j++){
          const v=j*.024;
          top(0,v,.148,.012,-.026,j%5===0?[.18,.153,.111]:iron);
          quad('solid',x,-.027,z+v+.007,[.148,0,0],[0,.002,-.003],rim,.034);
        }
        top(0,0,.009,.474,-.025,iron);
      }
      for(const along of [2,6,10,14,18])drain(4.54,-along-.415);
      for(const along of [4.5,9.5,14.5,19.5])drain(2.91,-along);
      // Run a clipped steel conduit from the lamp circuit into the
      // weatherproof box. Mount to the real 220 mm wide painted post.
      for(const along of [6,14,18]){
        const z=-along+.06;
        box(4.397,1.565,z,.022,2.87,.022,metal);
        for(const y of [.54,1.05,2.29,2.80])box(4.39,y,z,.039,.016,.052,grey);
        box(4.375,.80,z,.076,.214,.14,metal);
        box(4.33,.80,z,.014,.203,.135,grey);
        box(4.33,.913,z,.101,.013,.166,metal);
        for(const t of [-1,1])for(const h of [-1,1])
          quad('solid',4.321,.80+h*.081,z+t*.047,[0,0,.011],[0,.011,0],dark);
      }
    }
    for(const [id,d] of [['line2',1.05],['line3',5.5]]) hang(-1,id,d,5.8,2.62,.42,.54,.08,3.35);
    for(const a of [2,10,18]) plate(-1,'post',3.075,a,1.68,.21,1.05,.02);
    name(-1,3.0,12,2.55,2.1,.46,.06);
    if(hall) plate(-1,'poster',3.075,14,1.55,.44,.65);
    for(const a of [5,15]) plate(-1,'kai',13.03,a,2.42,2.2,.48,.03);
  }
  const geo=new THREE.BufferGeometry();
  for(const [name,data,n] of [['position',P,3],['uv',U,2],['normal',N,3],['ink',C,4]]) geo.setAttribute(name,new THREE.Float32BufferAttribute(data,n));
  geo.setIndex(I);
  return { geo, map };
}

/** Printed matter in the traced light. Back-lit panels add their own glow. */
export function printMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,side:THREE.DoubleSide,
    vertexShader:`
      attribute vec4 ink;
      varying vec2 L;varying vec3 P,W,N;varying vec4 K;
      void main(){
        L=uv;P=position;N=normal;K=ink;
        vec4 w=instanceMatrix*vec4(position,1.);
        W=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      varying vec2 L;varying vec3 P,W,N;varying vec4 K;
      uniform sampler2D map,surround;
      ${airGLSL}
      void main(){
        vec3 mean,lean,V=cameraPosition-W,n=normalize(N);
        float D=length(V);V/=D;
        airLight(P,mean,lean);
        vec3 c=texture2D(map,L).rgb*K.rgb;
        vec3 light=mean*max(.06,1.+dot(lean,n));
        vec3 r=reflect(-V,n);
        vec3 q=textureLod(surround,vec2(.5+atan(r.x,-r.z)*.1591549,.5+asin(clamp(r.y,-1.,1.))*.3183099),3.4).rgb;
        float f=.035+.965*pow(1.-clamp(dot(n,V),0.,1.),5.);
        vec3 o=(c*.82*light*mains(W.z+uTravel)+q*q*4.*f*.5)*uB+c*K.a;
        gl_FragColor=vec4(mix(uHaze,o,clear(D)),1.);
      }`
  });
}
