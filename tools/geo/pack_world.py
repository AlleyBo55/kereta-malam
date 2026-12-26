"""OpenStreetMap corridor (ODbL) -> small track-relative chunks. python3 -I pack_world.py geoDir outDir"""
import json,math,sys,glob,random,os,collections
G,OUT=sys.argv[1:3]; K=math.pi/180*6371008.8; la0,lo0=-6.27,106.53; c0=math.cos(la0*math.pi/180); xy=lambda p:((p["lon"]-lo0)*K*c0,(p["lat"]-la0)*K); D=math.dist
line=[tuple(p) for p in json.load(open(G+"/line.json"))]; line=line[::-1] if line[0][0]>line[-1][0] else line; P=[line[0]]; st=5.0; carry=0
for a,b in zip(line,line[1:]):
    L=D(a,b); t=st-carry
    while t<=L: P.append((a[0]+(b[0]-a[0])*t/L,a[1]+(b[1]-a[1])*t/L)); t+=st
    carry=(L-(t-st)) if L else carry
def smooth(P,k):
    n=len(P); cx=[0];cy=[0]
    for x,y in P: cx.append(cx[-1]+x); cy.append(cy[-1]+y)
    r=[]
    for i in range(n): h=min(k,i,n-1-i); r.append(((cx[i+h+1]-cx[i-h])/(2*h+1),(cy[i+h+1]-cy[i-h])/(2*h+1)))
    return r
P=smooth(smooth(P,5),5)[::2]; S=[0]
for a,b in zip(P,P[1:]): S.append(S[-1]+D(a,b))
CL=250.0; NC=int(S[-1]//CL)+1; grid=collections.defaultdict(list)
for i,p in enumerate(P): grid[int(p[0]//150),int(p[1]//150)].append(i)
def near(q):
    gx,gy=int(q[0]//150),int(q[1]//150); b=(1e18,0)
    for r in(1,3):
        for i in range(gx-r,gx+r+1):
            for j in range(gy-r,gy+r+1):
                for k in grid.get((i,j),()): d=(P[k][0]-q[0])**2+(P[k][1]-q[1])**2; b=min(b,(d,k))
        if b[0]<1e17: break
    if b[0]>1e17: return None
    k=b[1]; a,c=P[max(0,k-1)],P[min(len(P)-1,k+1)]; L=D(a,c) or 1; tx,ty=(c[0]-a[0])/L,(c[1]-a[1])/L; dx,dy=q[0]-P[k][0],q[1]-P[k][1]; return S[k]+dx*tx+dy*ty,-dx*ty+dy*tx   # along, lateral (+ = left)
def at(s): 
    s=max(0,min(S[-1]-.01,s)); i=min(len(S)-2,int(s/ (S[-1]/(len(S)-1)))); 
    while S[i]>s: i-=1
    while S[i+1]<s: i+=1
    t=(s-S[i])/(S[i+1]-S[i]); a,b=P[i],P[i+1]; L=D(a,b); return (a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t),((b[0]-a[0])/L,(b[1]-a[1])/L)
def off(s,l): p,t=at(s); return p[0]-t[1]*l,p[1]+t[0]*l
org=[tuple(round(v) for v in at(i*CL+CL/2)[0]) for i in range(NC)]
C=[dict(b=[],g=[],r=[],t=[],w=[],k=[]) for _ in range(NC)]; seen=set(); occ=set(); cell=lambda x,y:(int(x//2),int(y//2))
def simp(p,e):
    if len(p)<3: return p
    a,b=p[0],p[-1]; L=D(a,b); m=(0,0)
    for i in range(1,len(p)-1): d=abs((b[0]-a[0])*(a[1]-p[i][1])-(a[0]-p[i][0])*(b[1]-a[1]))/L if L>1e-6 else D(a,p[i]); m=max(m,(d,i))
    return [a,b] if m[0]<e else simp(p[:m[1]+1],e)[:-1]+simp(p[m[1]:],e)
def fill(p,mark,v):
    x0,x1=min(q[0] for q in p),max(q[0] for q in p); y0,y1=min(q[1] for q in p),max(q[1] for q in p)
    if (x1-x0)*(y1-y0)>4e5: return
    for j in range(int(y0//2),int(y1//2)+1):
        y=j*2+1; X=[]
        for a,b in zip(p,p[1:]+p[:1]):
            if (a[1]>y)!=(b[1]>y): X.append(a[0]+(y-a[1])/(b[1]-a[1])*(b[0]-a[0]))
        X.sort()
        for u,w in zip(X[::2],X[1::2]):
            for i in range(int(u//2),int(w//2)+1): mark[(i,j)]=v
bmark={}; els=[]; ST={}
for f in sorted(glob.glob(G+"/raw/b*.json")): els+=json.load(open(f))["elements"]
nb=0; rail=[]; plats=[]
def ints(p,o): return [v for q in p for v in(round((q[0]-o[0])*10),round((q[1]-o[1])*10))]
for e in els:
    if e["id"] in seen or len(e.get("geometry",[]))<4: continue
    seen.add(e["id"]); t=e["tags"]; p=[xy(q) for q in e["geometry"]][:-1]; k0=max(range(len(p)),key=lambda i:D(p[0],p[i])); p=simp(p[:k0+1],.5)[:-1]+simp(p[k0:]+[p[0]],.5)[:-1]
    if len(p)<3: continue
    A=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(p,p[1:]+p[:1]))/2
    if A<0: p=p[::-1]; A=-A
    c=(sum(q[0] for q in p)/len(p),sum(q[1] for q in p)/len(p)); nr=near(c)
    if not nr or A<9: continue
    s,l=nr; lat=min(abs((near(q) or (0,999))[1]) for q in p) if abs(l)<60 else abs(l)-A**.5/2
    if lat<3.6 or (A<70 and abs(l)>110) or (abs(l)>220 and A<140): continue
    B=t["building"]; am=t.get("amenity",""); fl=None
    try: fl=float(t["building:levels"].split(";")[0])
    except Exception: pass
    try: fl=float(t["height"].replace("m",""))/3.3
    except Exception: pass
    h=(e["id"]*2654435761>>7)%1000/1000; jk=s>62000; sub=s>38000
    kind=4 if B=="mosque" or am=="place_of_worship" else 5 if B in("school","kindergarten","government_office","public","hospital","clinic","university") else 6 if B in("roof","train_station") else 3 if B in("industrial","warehouse","factory","hangar") or(A>900 and not jk and h<.75) else 2 if B in("apartments","office","hotel") or(fl and fl>=5) or(jk and A>800) else 1 if B in("commercial","retail","marketplace","shop") or(sub and 60<A<260 and h<.22) else 0
    if fl is None: fl={0:1 if h<(.45 if jk else .7 if sub else .93) else 2 if h<.97 else 3,1:1 if h<.1 else 2 if h<.17 else 3,2:4+int(h*(9 if jk else 4)),3:2,4:2,5:1 if h<.5 else 2,6:1}[kind]
    ci=min(NC-1,max(0,int(s//CL))); o=org[ci]; C[ci]["b"]+=[kind,max(1,min(70,round(fl))),len(p),e["id"]%9973]+ints(p,o); nb+=1; fill(p,bmark,1)
LC={"farmland":1,"farm":1,"paddy":1,"meadow":5,"grass":5,"forest":8,"wood":8,"orchard":8,"scrub":5,"grassland":5,"water":2,"basin":2,"reservoir":2,"park":5,"garden":5,"pitch":5,"cemetery":5,"residential":6,"commercial":9,"retail":9,"industrial":9,"construction":7,"brownfield":7,"greenfield":5,"golf_course":5,"village_green":5,"recreation_ground":5}
RW={"motorway":15,"trunk":14,"primary":12,"secondary":9,"tertiary":7,"residential":4.5,"living_street":3,"service":4,"unclassified":5,"busway":7,"footway":1.8,"path":1.5,"pedestrian":3}
oth=[]; seen=set(); rmark={}; gmark={}
for f in sorted(glob.glob(G+"/raw/o*.json")): oth+=json.load(open(f))["elements"]
def frame(i): (a,_),(b,_)=at(i*CL),at((i+1)*CL); L=D(a,b); return a,((b[0]-a[0])/L,(b[1]-a[1])/L),L
FR=[frame(i) for i in range(NC)]
def clip(p,ax,ay,c):
    r=[]; f=lambda q:q[0]*ax+q[1]*ay-c
    for a,b in zip(p,p[1:]+p[:1]):
        fa,fb=f(a),f(b)
        if fa>=0: r.append(a)
        if (fa>=0)!=(fb>=0): t=fa/(fa-fb); r.append((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t))
    return r
wat=[]
for e in oth:
    if e["id"] in seen or "geometry" not in e: continue
    seen.add(e["id"]); t=e["tags"]; p=[xy(q) for q in e["geometry"]]; hw=t.get("highway"); rw=t.get("railway")
    if rw=="platform" or t.get("public_transport")=="platform": plats.append(p); continue
    if rw=="rail" or t.get("waterway") or (hw and hw!="steps" and t.get("tunnel")!="yes"):
        w=1.4 if rw else {"river":22,"canal":8,"stream":4}.get(t.get("waterway"),3) if t.get("waterway") else RW.get(hw.replace("_link",""),4); cl=4 if rw else 2 if t.get("waterway") else 3; br=1 if t.get("bridge")=="yes" and hw else 0
        q=[p[0]]
        for a,b in zip(p,p[1:]):
            n=max(1,int(D(a,b)//40)); q+=[(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n) for i in range(1,n+1)]
        cur=None; run=[]
        def flush():
            if cur is not None and len(run)>1: C[cur]["r"].append([cl,round(w*10),br]+ints(simp(run,.15 if rw else .4),org[cur]))
        for a,b in zip(q,q[1:]):
            m=((a[0]+b[0])/2,(a[1]+b[1])/2); nr=near(m)
            if not nr or abs(nr[1])>(60 if rw else 260): flush(); cur=None; run=[]; continue
            ci=min(NC-1,max(0,int(nr[0]//CL)))
            if ci!=cur: flush(); cur=ci; run=[a]
            run.append(b)
            if rw: rail.append((nr[0],nr[1]))
            L=D(a,b)
            for i in range(int(L//2)+1):
                u=i*2/L if L else 0; x,y=a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u; h=w/2+(2.6 if rw else .6)
                for dx in range(-int(h//2)-1,int(h//2)+2):
                    for dy in range(-int(h//2)-1,int(h//2)+2): rmark[cell(x+dx*2,y+dy*2)]=cl
        flush(); continue
    v=LC.get(t.get("landuse")) or LC.get(t.get("natural")) or LC.get(t.get("leisure"))
    if v and len(p)>3:
        p=p[:-1]; fill(p,gmark,v); x0,x1=min(q[0] for q in p),max(q[0] for q in p); y0,y1=min(q[1] for q in p),max(q[1] for q in p)
        for ci,(a,d,L) in enumerate(FR):
            if x1<a[0]-800 or x0>a[0]+800 or y1<a[1]-800 or y0>a[1]+800: continue
            n=(-d[1],d[0]); A0=a[0]*d[0]+a[1]*d[1]; N0=a[0]*n[0]+a[1]*n[1]; q=p
            for ax,ay,c in((d[0],d[1],A0),(-d[0],-d[1],-A0-L),(n[0],n[1],N0-450),(-n[0],-n[1],-N0-450)):
                q=clip(q,ax,ay,c) if q else q
            if len(q)>2: q=simp(q+[q[0]],1.2)[:-1]
            if len(q)>2: C[ci]["g"].append([v]+ints(q,org[ci]))
# stations: true position on the line, and which side the platform is on
NM={"Parungpanjang":"Parung Panjang","Jurangmangu":"Jurang Mangu"}; OK="Rangkasbitung Citeras Maja Cikoya Tigaraksa Tenjo Daru Cilejit Parungpanjang Jatake Cicayur Cisauk Serpong,Rawa Buntu,Sudimara Jurangmangu Pondok Ranji Kebayoran Palmerah Tanah Abang"; sts=[]
for e in json.load(open(G+"/q2.json"))["elements"]:
    n=e["tags"].get("name","")
    if n in OK and n and near(xy(e)) and abs(near(xy(e))[1])<120: sts.append([NM.get(n,n),round(near(xy(e))[0])])
sts.sort(key=lambda q:q[1]); sts[0][1]=max(sts[0][1],150); sts[-1][1]=min(sts[-1][1],int(S[-1])-140)
for q in sts:
    side={1:[],-1:[]}
    for p in plats:
        for v in p:
            nr=near(v)
            if nr and abs(nr[0]-q[1])<160 and 1<abs(nr[1])<16: side[1 if nr[1]>0 else -1].append(abs(nr[1]))
    r=[]
    for k in(1,-1):
        if side[k] and min(side[k])<4.6: r.append([k,round(max(3.6,min(9,max(side[k])))*10)/10])
    q.append(r or [[1,5.0]]); 
psec=[(q[1],[a for a,b in q[2]]) for q in sts]
# trackside: walls, fences, hedges, and trees only where the map leaves room
rl=collections.defaultdict(list); [rl[int(s//20)].append(l) for s,l in rail]; R=random.Random(4); dens=[len([1 for _ in range(1)]) for _ in range(NC)]; cnt=[0]*NC
for i,c in enumerate(C):
    j=0
    while j<len(c["b"]): cnt[i]+=1; j+=4+c["b"][j+2]*2
for i in range(NC):
    c=C[i]; o=org[i]; de=sum(cnt[max(0,i-1):i+2])/3; c["u"]=round(min(1,de/170),2)
    for sd in(1,-1):
        typ=None
        for q in range(25):
            s=i*CL+q*10; L=[sd*l for k in(-1,0,1) for l in rl.get(int(s//20)+k,())]; e=max([l for l in L if l<30]+[0])+3.4
            if q%9==0: typ=R.choices([0,1,2,3],[de*.9,de*.35,14+max(0,60-de),10])[0]
            if any(abs(s-a)<150 and sd in k for a,k in psec): continue
            x,y=off(s+5,sd*e)
            if any(rmark.get(cell(x+a,y+b))==3 or cell(x+a,y+b) in bmark for a in(-2,0,2) for b in(-2,0,2)): continue
            c["w"]+=[sd,q,round(e*10),typ]
    n=0
    for _ in range(900):
        l=R.choice((1,-1))*(6+abs(R.gauss(0,1))*62); s=i*CL+R.uniform(0,CL)
        if abs(l)>230 or n>=95: continue
        x,y=off(s,l); ce=cell(x,y); g=gmark.get(ce)
        if ce in bmark or ce in rmark or g==2 or any((ce[0]+a,ce[1]+b) in rmark for a,b in((2,0),(-2,0),(0,2),(0,-2))): continue
        if any(abs(s-a)<160 for a,k in psec) and abs(l)<14: continue
        pr={1:.05,8:.95,5:.22,6:.5,9:.16,7:.05}.get(g,.42 if de>25 else .30)
        if g is None and de<25 and math.sin(s*.013+1)+math.sin(l*.05)>.55: pr=.05
        if R.random()>pr: continue
        k=R.choices(range(8),[5,3 if de>90 else 2,4,1.5 if de>90 else 4,4,2.2 if de<120 else .5,4,3.5])[0]; c["t"]+=[k,round((x-o[0])*10),round((y-o[1])*10),R.randrange(70,135)]; n+=1
    if de<45: c["f"]=1
SEG=16; os.makedirs(OUT,exist_ok=True); tot=0
for k in range(0,NC,SEG): s=json.dumps(C[k:k+SEG],separators=(",",":")); open(f"{OUT}/w{k//SEG}.json","w").write(s); tot+=len(s)
json.dump(dict(len=round(S[-1],1),chunk=CL,seg=SEG,n=NC,track=[round(v*10) for p in P for v in p],step=S[-1]/(len(P)-1),org=org,stations=sts),open(f"{OUT}/route.json","w"),separators=(",",":"))
print("km",round(S[-1]/1000,2),"chunks",NC,"buildings",nb,"MB",round(tot/1e6,2)); print(sts); import statistics; two=[l for a,l in rail if 2.8<abs(l)<6]; print("second track: left",sum(l>0 for l in two),"right",sum(l<0 for l in two)); print("density",cnt[::12])
