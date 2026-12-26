"""Draws the KRL guard's vest front, vest back and cap front as flat cloth art (1 unit = 1 mm). python3 art.py"""
import math,os,subprocess
D=os.path.dirname(os.path.abspath(__file__)); LIME="#bcd42c"; ORG="#ec5718"; F="font-family='Arial' font-weight='bold'"
defs=f"""<defs>
<pattern id='ml' width='4' height='6.9' patternUnits='userSpaceOnUse'><rect width='4' height='6.9' fill='{LIME}'/><g fill='#8da01c'><circle cx='1' cy='1.7' r='.95'/><circle cx='3' cy='5.15' r='.95'/></g></pattern>
<pattern id='mo' width='4' height='6.9' patternUnits='userSpaceOnUse'><rect width='4' height='6.9' fill='{ORG}'/><g fill='#b93d0c'><circle cx='1' cy='1.7' r='.95'/><circle cx='3' cy='5.15' r='.95'/></g></pattern>
<pattern id='mb' width='2.4' height='4.2' patternUnits='userSpaceOnUse'><rect width='2.4' height='4.2' fill='#2a211d'/><g fill='#120d0b'><circle cx='.6' cy='1' r='.62'/><circle cx='1.8' cy='3.1' r='.62'/></g></pattern>
<pattern id='tw' width='2' height='2' patternUnits='userSpaceOnUse' patternTransform='rotate(45)'><rect width='2' height='2' fill='#17181b'/><rect width='1' height='2' fill='#222428'/></pattern>
<pattern id='zt' width='14' height='3' patternUnits='userSpaceOnUse'><rect width='14' height='3' fill='#c9450f'/><rect x='4' width='6' height='3' fill='#8e2c06'/><rect x='4.4' y='.4' width='3.4' height='1.2' fill='#ff8747'/><rect x='6.2' y='1.9' width='3.4' height='1.1' fill='#f06a2a'/></pattern>
<linearGradient id='tape' x1='0' x2='1' y1='0' y2='.25'><stop offset='0' stop-color='#f4641f'/><stop offset='.16' stop-color='#ff9a68'/><stop offset='.24' stop-color='#f0601c'/><stop offset='.5' stop-color='#f56a28'/><stop offset='.66' stop-color='#ffb18a'/><stop offset='.74' stop-color='#ee5a18'/><stop offset='1' stop-color='#f87a3c'/></linearGradient></defs>"""
def leaf(cx,cy,s,c):   # upright sprig with paired leaves
    g=f"<path d='M{cx} {cy+s} V{cy-s*.8}' stroke='{c}' stroke-width='{s*.09}'/>"
    for k in range(4):
        y=cy+s*.55-k*s*.36
        for q in(-1,1): g+=f"<path d='M{cx} {y} q{q*s*.42} {-s*.02} {q*s*.40} {-s*.40} q{-q*s*.36} {s*.06} {-q*s*.40} {s*.40}z' fill='{c}'/>"
    return g+f"<ellipse cx='{cx}' cy='{cy-s*.86}' rx='{s*.12}' ry='{s*.24}' fill='{c}'/>"
def shield(cx,cy,w,c,bg):
    p=lambda k:f"M{cx-w*k} {cy-w*.78*k} q{w*.5*k} {w*.10*k} {w*k} {-w*.26*k} q{w*.5*k} {w*.36*k} {w*k} {w*.26*k} q{w*.10*k} {w*1.28*k} {-w*k} {w*1.86*k} q{-w*1.10*k} {-w*.58*k} {-w*k} {-w*1.86*k}z"
    return f"<path d='{p(1)}' fill='{c}'/><path d='{p(.90)}' fill='{bg}'/><path d='{p(.83)}' fill='none' stroke='{c}' stroke-width='{w*.045}'/>"+leaf(cx,cy+w*.02,w*.55,c)
def sew(x,y,w,h,c): return f"<rect x='{x+1.6}' y='{y+1.6}' width='{w-3.2}' height='{h-3.2}' fill='none' stroke='{c}' stroke-width='.7' stroke-dasharray='2.2 1.1'/>"
def patch(x,y,w,h,bg,edge): return f"<rect x='{x-1.5}' y='{y-.5}' width='{w+3}' height='{h+3}' fill='#000' opacity='.28'/><rect x='{x}' y='{y}' width='{w}' height='{h}' rx='1.5' fill='{edge}'/><rect x='{x+2.4}' y='{y+2.4}' width='{w-4.8}' height='{h-4.8}' fill='{bg}'/>"+sew(x+1.6,y+1.6,w-3.2,h-3.2,"#0007")
def out(n,vb,w,body):
    x,y,W,H=vb; open(f"{D}/{n}.svg","w").write(f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='{x} {y} {W} {H}'>{defs}{body}</svg>"); subprocess.run(["rsvg-convert","-w",str(w),"-o",f"{D}/{n}.png",f"{D}/{n}.svg"],check=True)
VB=(-280,0,560,800)   # y = 1540 - height above floor in mm
base="<rect x='-280' width='560' height='800' fill='url(#ml)'/>"
side="".join(f"<path d='M{q*280} 200 H{q*150} C{q*138} 300 {q*158} 420 {q*156} 800 H{q*280}z' fill='url(#mo)'/><path d='M{q*150} 205 C{q*138} 300 {q*158} 420 {q*156} 800' fill='none' stroke='#a8380a' stroke-width='1.2'/>" for q in(-1,1))
hem="<rect x='-280' y='764' width='560' height='36' fill='#dd4e12'/><path d='M-280 768H280' stroke='#ffa070' stroke-width='.8' stroke-dasharray='2.4 1.2'/>"
fr=base+side+f"<path d='M-280 0H280V214Q150 212 0 196Q-150 212 -280 214z' fill='url(#mo)'/><path d='M-280 214Q-150 212 0 196Q150 212 280 214V262Q150 256 0 238Q-150 256 -280 262z' fill='url(#tape)'/>"
fr+="".join(f"<path d='{p}' fill='none' stroke='#fff3' stroke-width='.9' stroke-dasharray='2.4 1.2'/>" for p in("M-280 217Q-150 215 0 199Q150 215 280 217","M-280 259Q-150 253 0 235Q150 253 280 259"))
fr+="".join(f"<rect x='{x}' y='172' width='46' height='7' rx='2' fill='#141210' transform='rotate({r} {x+23} 175)'/>" for x,r in((-150,-7),(104,7)))
fr+="<rect x='-9' y='150' width='18' height='620' fill='#d54c13'/><rect x='-7' y='150' width='14' height='620' fill='url(#zt)'/><rect x='-4' y='222' width='8' height='13' rx='2' fill='#e8854e'/><rect x='-2.5' y='234' width='5' height='17' rx='2' fill='#b8420f'/>"
fr+=patch(-126,270,84,82,"#a51d1f","#c9b9a8")+"<g fill='none' stroke='#ecd9cd'><circle cx='-84' cy='311' r='30' stroke-width='2.2'/><circle cx='-84' cy='311' r='20' stroke-width='1.3'/><circle cx='-84' cy='311' r='25.2' stroke-width='5' stroke-dasharray='2.6 2.2'/></g>"+"".join(f"<path d='M-98 {303+k*8}h28' stroke='#ecd9cd' stroke-width='3.2'/>" for k in range(3))
fr+=patch(42,270,84,82,"url(#tw)","#0c0c0e")+shield(84,303,31,"#c6c9cc","#17181b")+f"<rect x='62' y='300' width='44' height='10' fill='#17181b'/><text x='84' y='308.4' {F} font-size='9.5' text-anchor='middle' fill='#c6c9cc'>SATPAM</text>"
fr+="".join(patch(x,360,96,25,"url(#tw)","#b9bcc0")+f"<text x='{x+48}' y='378.6' {F} font-size='{s}' text-anchor='middle' fill='#d3d6d8' letter-spacing='1'>{t}</text>" for x,t,s in((-132,"PETUGAS",15.5),(36,"SATPAM",17.5)))
out("vest_front",VB,2800,fr+hem)
bk=base+"<path d='M-280 0H280V290Q150 272 0 270Q-150 272 -280 290z' fill='url(#mo)'/><path d='M-280 290Q-150 272 0 270Q150 272 280 290' fill='none' stroke='#a8380a' stroke-width='1.4'/>"
bk+="".join(f"<path d='M{q*280} 262 H{q*178} C{q*168} 400 {q*176} 520 {q*174} 800 H{q*280}z' fill='url(#mo)'/>"+"".join(""+f"<path d='M{q*88} {y+26} L{q*280} {y-14}' stroke='url(#tape)' stroke-width='15'/><path d='M{q*88} {y+26} L{q*280} {y-14}' stroke='#f2611f' stroke-width='13'/><path d='M{q*88} {y+23} L{q*280} {y-17}' stroke='#ffa274' stroke-width='3'/>" for y in(400,428)) for q in(-1,1))
bk+=patch(-118,166,236,86,"#1a4796","#e9edf2")+"<rect x='-111' y='173' width='222' height='72' fill='none' stroke='#e9edf2' stroke-width='2.2'/>"+f"<text x='0' y='227' {F} font-size='51' text-anchor='middle' fill='#f3f5f7' textLength='182' lengthAdjust='spacingAndGlyphs'>SATPAM</text>"
out("vest_back",VB,2800,bk+hem)
cp="<rect x='-100' y='-110' width='200' height='120' fill='url(#mb)'/><path d='M0 -110V0' stroke='#0d0907' stroke-width='1.2'/><rect x='-100' y='-8.5' width='200' height='4.2' fill='#eceae4'/>"+shield(0,-45,27,"#e9e9e6","#1b1512")
out("cap_front",(-100,-110,200,120),1600,cp)
