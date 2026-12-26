"""Writes the seat moquette and the sticker/advert atlas as SVG (all adverts are invented, no real brands)."""
import random, sys, json, math
OUT=sys.argv[1]; r=random.Random(11); N=1024
# ---- moquette: bright red, dark blocks, triple bars, little rings
o=[]
def wrap(f,x,y,m=90):
    for dx in(-N,0,N):
        for dy in(-N,0,N):
            if -m<x+dx<N+m and -m<y+dy<N+m: o.append(f(x+dx,y+dy))
for i in range(12):
    for j in range(12):
        x=(i+.5)*N/12+r.uniform(-22,22); y=(j+.5)*N/12+r.uniform(-22,22); w,h=r.choice([(74,24),(26,82),(58,40),(34,34),(96,20)]); c=r.choice(["#6d0a12","#8a0d17","#a30f1a","#5a0910"]); wrap(lambda a,b:f'<rect x="{a-w/2:.0f}" y="{b-h/2:.0f}" width="{w}" height="{h}" fill="{c}"/>',x,y)
for i in range(7):
    for j in range(7):
        x=(i+.5+(j%2)*.5)*N/7+r.uniform(-16,16); y=(j+.5)*N/7+r.uniform(-14,14); k=(i*3+j*2)%5; c=[["#f2d422","#e9e04a","#f2d422"],["#2f6fd0","#59a7ea","#2f6fd0"],["#f2d422","#ef8d2c","#e9e04a"],["#e06a9c","#b05bc0","#5a78d8"],["#f2d422","#e9e04a","#7cc24a"]][k]
        def bars(a,b): return "".join(f'<rect x="{a-26+q*4:.0f}" y="{b-15+q*12:.0f}" width="44" height="7.5" rx="2" fill="{c[q]}"/>' for q in range(3))
        wrap(bars,x,y)
        for q in range(3):
            a=x+r.uniform(-72,72); b=y+r.choice([-1,1])*r.uniform(38,72); R=r.uniform(6,11); c2=r.choice(["#e9b52c","#e9b52c","#17060a","#f0a04a"]); wrap((lambda R,c2:lambda a,b:f'<circle cx="{a:.0f}" cy="{b:.0f}" r="{R:.1f}" fill="none" stroke="{c2}" stroke-width="3"/>')(R,c2),a,b)
        a=x+r.uniform(-60,60); b=y+r.uniform(-60,60); c3=r.choice(["#2f6fd0","#17060a","#3fa7b5"]); wrap(lambda a,b:f'<circle cx="{a:.0f}" cy="{b:.0f}" r="6.5" fill="{c3}"/>',a,b)
open(OUT+"/moquette.svg","w").write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{N}" height="{N}" viewBox="0 0 {N} {N}"><rect width="{N}" height="{N}" fill="#c8101f"/>{"".join(o)}</svg>')
# ---- atlas
W=2048; A=[]; R={}
T=lambda x,y,s,t,c="#fff",w="bold",a="start",f="Arial":f'<text x="{x}" y="{y}" font-family="{f}" font-size="{s}" font-weight="{w}" fill="{c}" text-anchor="{a}">{t}</text>'
B=lambda x,y,w,h,c,rx=0,e="":f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{c}" rx="{rx}" {e}/>'
def put(n,x,y,w,h,s): R[n]=[x,y,w,h]; A.append(f'<svg x="{x}" y="{y}" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{s}</svg>')
def hills(w,h,c1,c2,sky): return B(0,0,w,h,sky)+f'<path d="M0 {h*.62} Q{w*.2} {h*.3} {w*.42} {h*.58} T{w} {h*.45} V{h} H0Z" fill="{c1}"/><path d="M0 {h*.8} Q{w*.3} {h*.55} {w*.6} {h*.78} T{w} {h*.7} V{h} H0Z" fill="{c2}"/>'
fl=lambda w,h,n,cs:"".join(f'<circle cx="{r.uniform(0,w*.32):.0f}" cy="{r.uniform(h*.45,h):.0f}" r="{r.uniform(h*.04,h*.10):.0f}" fill="{r.choice(cs)}"/>' for _ in range(n))
qr=lambda x,y,s:B(x,y,s,s,"#fff")+"".join(B(x+s*.08+i*s*.084,y+s*.08+j*s*.084,s*.084,s*.084,"#111") for i in range(10) for j in range(10) if r.random()<.5 or (i<3 and j<3) or (i>6 and j<3) or (i<3 and j>6))
bot=lambda x,y,s,c:B(x,y,s*.5,s,c,s*.09)+B(x+s*.13,y-s*.14,s*.24,s*.16,"#fff",3)+B(x+s*.05,y+s*.35,s*.4,s*.35,"#ffffffdd",4)
put("banner0",0,0,1024,300,hills(1024,300,"#5fb04b","#2f8f3e","#8fd3f2")+fl(1024,300,40,["#f58ab8","#f9b9d3","#e8558f"])+bot(210,95,170,"#7a5cc0")+bot(310,110,150,"#e8558f")+T(440,80,40,"Pelembut Pakaian","#1b4f9c")+T(440,140,54,"Lembut &amp; Wangi","#d61f6a")+T(440,196,48,"Segar Seharian","#1b4f9c")+qr(890,170,100))
put("screen",1024,0,1024,276,B(0,0,1024,276,"#05060a")+B(0,0,276,276,"#7a3fd0")+B(0,140,276,136,"#3b57d8")+B(10,10,92,26,"#ffffff44",6)+T(20,30,20,"9:47")+'<path d="M138 52 L222 138 L138 224 L54 138Z" fill="#2b7de0" stroke="#bfe0ff" stroke-width="3"/>'+T(138,128,17,"Jaga barang",a="middle")+T(138,152,17,"bawaan Anda",a="middle")+B(284,24,452,228,"#20303a")+'<path d="M284 190 Q400 120 520 178 T736 150 V252 H284Z" fill="#2f7d4a"/><circle cx="640" cy="80" r="26" fill="#ffd98a"/>'+T(306,62,24,"Lintas Rangkasbitung")+B(748,0,276,276,"#7a3fd0")+B(748,150,276,126,"#e0559a")+B(760,22,220,30,"#ffb23e")+T(770,44,19,"Info Perjalanan","#222")+B(760,60,252,170,"#1a1038",6)+T(886,104,19,"Dahulukan penumpang",a="middle")+T(886,134,19,"yang turun, terima",a="middle")+T(886,164,19,"kasih.",a="middle"))
for i,(c,d,t1,t2) in enumerate((("#8fd3f2","#e8558f","Lembut Wangi","Segar Seharian"),("#0f6fb8","#ffd23f","Belajar Online","Mulai Hari Ini"),("#19885a","#ffffff","Nabung Harian","Tanpa Ribet"))): put(f"cove{i}",i*683,310,672,280,B(0,0,672,280,c)+fl(672,280,24,[d,"#ffffffaa"])+T(230,120,52,t1,"#fff" if i else "#1b4f9c")+T(230,185,42,t2,"#fff" if i else "#d61f6a"))
sts=["Rangkasbitung","Citeras","Maja","Cikoya","Tigaraksa","Tenjo","Daru","Cilejit","Parung Panjang","Jatake","Cicayur","Cisauk","Serpong","Rawa Buntu","Sudimara","Jurangmangu","Pondok Ranji","Kebayoran","Palmerah","Tanah Abang"]
put("map",0,600,2048,176,B(0,0,2048,176,"#f7f7f4")+B(0,0,2048,34,"#2a8a43")+T(20,26,24,"Lintas Rangkasbitung - Tanah Abang")+B(60,118,1860,12,"#2a8a43")+"".join(f'<circle cx="{70+i*97}" cy="124" r="11" fill="#fff" stroke="#2a8a43" stroke-width="5"/><text transform="translate({66+i*97} 104) rotate(-24)" font-family="Arial" font-size="19" font-weight="bold" fill="#222">{s}</text>' for i,s in enumerate(sts)))
no=lambda x,y,s,g:B(x,y,s,s,"#fff",4)+f'<circle cx="{x+s/2}" cy="{y+s/2}" r="{s*.42}" fill="none" stroke="#d3171e" stroke-width="{s*.09}"/>{g}<path d="M{x+s*.2} {y+s*.2} L{x+s*.8} {y+s*.8}" stroke="#d3171e" stroke-width="{s*.08}"/>'
man=lambda x,y,s:f'<circle cx="{x}" cy="{y-s*.3}" r="{s*.12}" fill="#111"/><path d="M{x-s*.1} {y-s*.15} h{s*.2} v{s*.3} h{s*.16} v{s*.1} h-{s*.36}z" fill="#111"/>'
gl=[lambda x,y:B(x+34,y+50,44,12,"#111"),lambda x,y:B(x+42,y+30,26,50,"#111",6),lambda x,y:f'<path d="M{x+30} {y+76} q24 -52 50 0z" fill="#111"/>',lambda x,y:man(x+55,y+62,80),lambda x,y:f'<circle cx="{x+55}" cy="{y+56}" r="20" fill="#111"/>']
put("strip",0,790,150,720,B(0,0,150,720,"#151515",6)+"".join(B(14,12+i*142,122,130,"#c4161c",6)+no(20,18+i*142,110,gl[i](20,18+i*142)) for i in range(5)))
put("sitfloor",170,790,620,230,B(0,0,620,230,"#111")+"".join(f'<path d="M{i*40-20} 0 h20 l-18 18 h-20z M{i*40-20} 230 h20 l18 -18 h-20z" fill="#f2c417"/>' for i in range(18))+T(34,100,58,"Dilarang duduk")+T(34,164,58,"di lantai")+T(34,196,20,"No sitting on the floor","#ddd","normal")+B(470,40,130,150,"#d3171e",6)+no(480,55,110,man(535,115,86)))
put("doortop",810,790,500,150,B(0,0,500,150,"#f3d01c")+T(20,44,27,"Hati-hati melangkah","#111")+T(20,78,22,"Perhatikan celah peron","#111","normal")+T(20,112,22,"Jangan bersandar di pintu","#111","normal")+no(370,20,110,man(425,80,84)))
put("emg",810,950,360,280,B(0,0,360,280,"#c4161c",8)+B(12,12,336,256,"#f5b21a",4)+B(12,12,336,54,"#c4161c")+T(180,50,31,"KERAN PINTU DARURAT","#fff","bold","middle","Arial Narrow")+'<path d="M80 74 H280 L180 160Z" fill="#c4161c"/>'+T(180,192,20,"Buka tutup, putar keran","#7a0d10","bold","middle")+T(180,218,20,"hanya saat keadaan darurat","#7a0d10","bold","middle")+T(180,244,20,"Penyalahgunaan dikenai sanksi","#7a0d10","bold","middle"))
put("notice",1190,950,840,176,B(0,0,840,176,"#1d3f94")+B(0,0,120,176,"#d3171e")+no(14,42,92,"")+T(140,56,31,"Mohon mendahulukan tempat duduk")+T(140,98,28,"untuk lansia, ibu hamil, penyandang",w="normal")+T(140,136,28,"disabilitas, dan ibu membawa balita",w="normal"))
put("prio",170,1040,620,150,B(0,0,620,150,"#c4161c",6)+T(310,62,46,"KURSI PRIORITAS",a="middle")+T(310,110,26,"Lansia  -  Ibu hamil  -  Disabilitas  -  Balita",w="normal",a="middle"))
put("small",170,1210,260,300,B(0,0,260,300,"#f4f1ea",4)+B(0,0,260,96,"#c4161c",4)+T(130,42,27,"Dilarang",a="middle")+T(130,76,27,"makan &amp; minum",a="middle")+no(16,112,108,gl[1](16,112))+no(136,112,108,gl[2](136,112))+T(130,262,20,"Terima kasih","#333","normal","middle"))
put("poster0",450,1240,500,720,B(0,0,500,720,"#11689c")+f'<circle cx="250" cy="380" r="170" fill="#ffd23f"/>'+T(250,110,64,"Ayo Naik",a="middle")+T(250,180,64,"Kereta!",a="middle")+B(130,300,240,170,"#e8e8e8",26)+B(150,325,200,60,"#223",8)+B(130,410,240,18,"#d3171e")+T(250,640,34,"Kurangi macet, kurangi polusi",a="middle"))
put("poster1",970,1240,500,720,B(0,0,500,720,"#f6efe2")+B(0,0,500,150,"#2a8a43")+T(250,70,44,"Jaga Barang",a="middle")+T(250,122,44,"Bawaan Anda",a="middle")+B(170,240,160,220,"#c4161c",30)+B(205,205,90,60,"none",20,'stroke="#c4161c" stroke-width="16"')+T(250,560,32,"Letakkan tas di depan","#222",a="middle")+T(250,606,32,"saat kereta padat","#222",a="middle")+T(250,672,26,"Hubungi petugas bila perlu","#555","normal","middle"))
put("satpam",1490,1240,400,110,B(0,0,400,110,"#0d0d10",6)+T(200,80,76,"SATPAM","#f3d01c",a="middle"))
open(OUT+"/prints.svg","w").write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{W}" viewBox="0 0 {W} {W}"><rect width="{W}" height="{W}" fill="#ccc"/>{"".join(A)}</svg>')
json.dump({k:[v[0]/W,1-(v[1]+v[3])/W,(v[0]+v[2])/W,1-v[1]/W] for k,v in R.items()},open(OUT+"/prints.json","w"))
