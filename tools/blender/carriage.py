"""Models one KRL Commuter Line carriage (ex-Japan stock, night run) -> carriage.blend + textures.
Object names carry the web material: <material>__<part>. World: x across, y along, z up, metres."""
import bpy, bmesh, math, os, sys, random, time
import numpy as np
from mathutils import Vector, Matrix
OUT=sys.argv[sys.argv.index("--")+1]; TEX=OUT+"/tex"; os.makedirs(TEX,exist_ok=True); T0=time.time(); rnd=random.Random(7); rs=np.random.RandomState(7)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; col=sc.collection
W=1.40; L=9.75; H=2.28; DOORS=[-7.23,-2.41,2.41,7.23]; DW=.65; BENCH=[(-4.82,3.40),(0,3.40),(4.82,3.40),(-8.76,1.62),(8.76,1.62)]; SEAT=.43
# ---------- textures
def noise(n,cells,oct=4,pers=.5):
    out=np.zeros((n,n)); amp=1; tot=0
    for o in range(oct):
        c=cells*2**o; g=rs.rand(c,c); y,x=np.mgrid[0:n,0:n]*c/n; x0=x.astype(int); y0=y.astype(int); fx=x-x0; fy=y-y0; fx=fx*fx*(3-2*fx); fy=fy*fy*(3-2*fy); x1=(x0+1)%c; y1=(y0+1)%c
        out+=amp*((g[y0,x0]*(1-fx)+g[y0,x1]*fx)*(1-fy)+(g[y1,x0]*(1-fx)+g[y1,x1]*fx)*fy); tot+=amp; amp*=pers
        if c*2>n: break
    return out/tot
def save(name,rgb,alpha=None):
    n,m=rgb.shape[:2]; a=np.ones((n,m,4),'f'); a[...,:3]=np.clip(rgb,0,1)
    if alpha is not None: a[...,3]=alpha
    im=bpy.data.images.new(name,m,n,alpha=alpha is not None); im.pixels.foreach_set(a[::-1].ravel().astype('f')); im.filepath_raw=f"{TEX}/{name}.png"; im.file_format='PNG'; im.save(); return im
def scr(n,k,ln,wd=0.6,ang=None):   # scuffs
    m=np.zeros((n,n))
    for _ in range(k):
        x,y=rs.rand(2)*n; a=rs.rand()*math.pi if ang is None else ang+rs.randn()*.25; l=ln*(0.3+rs.rand()); s=.25+.75*rs.rand(); c=rs.randn()*.012
        for t in np.arange(0,l,.5): xi=int(x)%n; yi=int(y)%n; m[yi,xi]=max(m[yi,xi],s); x+=math.cos(a); y+=math.sin(a); a+=c*.1
    return m
n=1024; base=np.array([.60,.465,.375]); f=noise(n,5,6); g=noise(n,90,3); sp=rs.rand(n,n); d=noise(n,3,5)
fl=base*(.86+.20*f+.08*g)[...,None]; fl-= (sp>.985)[...,None]*np.array([.10,.09,.08]); fl+= (sp<.012)[...,None]*.07; dirt=np.clip((d-.52)*2.6,0,1)*.11; fl*=(1-dirt)[...,None]; fl-= scr(n,130,90)[...,None]*.13; fl+= scr(n,90,60)[...,None]*.06
for _ in range(7): cx,cy=rs.randint(0,n,2); r=rs.randint(3,9); yy,xx=np.ogrid[:n,:n]; fl[(xx-cx)**2+(yy-cy)**2<r*r]*=.62    # old gum
save("floor",fl); save("floor_r",np.repeat(np.clip(.30+.30*f+.35*dirt/.11*.35+scr(n,160,70)*.25,0,1)[...,None],3,2))
n=512; w=np.array([.88,.86,.79]); f=noise(n,4,5); save("wall",w*(.93+.08*f)[...,None]-scr(n,16,50)[...,None]*.07-np.clip((noise(n,6,4)-.62)*2,0,1)[...,None]*.16)
save("ceil",np.array([.83,.83,.80])*(.94+.07*noise(n,3,5))[...,None]-scr(n,5,60)[...,None]*.05)
import subprocess, json
subprocess.run([sys.executable if False else "/usr/bin/python3",os.path.join(os.path.dirname(os.path.abspath(__file__)),"prints.py"),TEX],check=True); [subprocess.run(["rsvg-convert",f"{TEX}/{q}.svg","-o",f"{TEX}/{q}.png"],check=True,env={"PATH":"/opt/homebrew/bin:/usr/bin:/bin"}) for q in("moquette","prints")]
PR=json.load(open(TEX+"/prints.json"))
def load(q): im=bpy.data.images.load(f"{TEX}/{q}.png"); im.name=q; return im
im=load("moquette"); a=np.empty(1024*1024*4,'f'); im.pixels.foreach_get(a); a=a.reshape(1024,1024,4); fib=rs.rand(1024,1024); fib=(fib+np.roll(fib,1,0)+np.roll(fib,2,0))/3; wear=np.clip((noise(1024,3,4)-.5)*2,0,1)*.16
save("moquette",(a[::-1,:,:3]*(.70+.55*fib)[...,None])*(1-wear)[...,None]+np.array([.42,.24,.22])*wear[...,None]); load("prints")
n=512; y,x=np.mgrid[0:n,0:n]/n
br=rs.rand(n,1)*.6+.4*rs.rand(n,n); br=(br+np.roll(br,1,1)+np.roll(br,2,1)+np.roll(br,3,1))/4; save("steel",np.array([.86,.86,.85])*(.84+.18*br)[...,None]*(.90+.13*noise(n,3,4))[...,None]-scr(n,30,60)[...,None]*.12); save("steel_r",np.repeat((.24+.20*br+.16*noise(n,4,4))[...,None],3,2))
save("grey",np.array([.40,.41,.41])*(.88+.16*noise(n,5,5))[...,None]-scr(n,50,40)[...,None]*.10)
k=64; y,x=np.mgrid[0:k,0:k]/k; u=np.minimum(np.abs(((x+y)%1)-.5),np.abs(((x-y)%1)-.5)); al=(u>.5-.085).astype('f'); save("mesh",np.ones((k,k,3))*.62,al)
n=512; x=np.mgrid[0:n,0:n][1]/n; save("tan",np.array([.74,.60,.42])*(.92+.10*noise(n,4,5))[...,None]-scr(n,40,50)[...,None]*.12)
print("KRL tex",round(time.time()-T0,1),flush=True)
# ---------- mesh helpers: everything goes in per-material buckets
BK={}
def add(mat,part,vs,fs,uv=None,smooth=False):
    b=BK.setdefault((mat,part),dict(v=[],f=[],uv=[],s=[])); o=len(b["v"]); b["v"]+= [tuple(v) for v in vs]
    for i,f in enumerate(fs):
        b["f"].append(tuple(o+j for j in f)); b["s"].append(smooth)
        if uv is None:   # box mapping, 1 uv unit = 1 m
            p=[Vector(vs[j]) for j in f]; nn=(p[1]-p[0]).cross(p[2]-p[0]); a=max(range(3),key=lambda q:abs(nn[q])); q={0:(1,2),1:(0,2),2:(0,1)}[a]; b["uv"]+=[(c[q[0]],c[q[1]]) for c in p]
        else: b["uv"]+=[uv[j] for j in f]
def quad(m,p,a,b,c,d,uv=None): add(m,p,[a,b,c,d],[(0,1,2,3)],uv)
def boxm(m,p,x0,x1,y0,y1,z0,z1,bev=0):
    x0,x1=sorted((x0,x1)); y0,y1=sorted((y0,y1)); z0,z1=sorted((z0,z1))
    if not bev: add(m,p,[(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]); return
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); 
    for v in bm.verts: v.co=Vector(((x0+x1)/2+v.co.x*(x1-x0),(y0+y1)/2+v.co.y*(y1-y0),(z0+z1)/2+v.co.z*(z1-z0)))
    bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=2,affect='EDGES',profile=.5); bm.verts.index_update(); add(m,p,[v.co for v in bm.verts],[[v.index for v in f.verts] for f in bm.faces],smooth=True); bm.free()
def pipe(m,p,pts,r=.016,seg=10,bend=.06):
    P=[Vector(q) for q in pts]; Q=[P[0]]
    for i in range(1,len(P)-1):
        a=(P[i-1]-P[i]); b=(P[i+1]-P[i]); bb=min(bend,a.length*.49,b.length*.49); a=P[i]+a.normalized()*bb; b=P[i]+b.normalized()*bb; Q+=[a.lerp(P[i],t).lerp(P[i].lerp(b,t),t) for t in(0,.25,.5,.75,1)]
    Q.append(P[-1]); vs=[]; fs=[]; up=None
    for i,q in enumerate(Q):
        t=((Q[min(i+1,len(Q)-1)]-Q[max(i-1,0)])).normalized(); up=t.orthogonal().normalized() if up is None else (up-t*up.dot(t)).normalized(); s=t.cross(up); vs+=[q+(up*math.cos(k*2*math.pi/seg)+s*math.sin(k*2*math.pi/seg))*r for k in range(seg)]
    for i in range(len(Q)-1): fs+=[(i*seg+k,i*seg+(k+1)%seg,(i+1)*seg+(k+1)%seg,(i+1)*seg+k) for k in range(seg)]
    fs+=[tuple(reversed(range(seg))),tuple(range(len(vs)-seg,len(vs)))]; add(m,p,vs,fs,smooth=True)
def rrect(w,h,r,seg=5): return [(sx*(w/2-r)+r*math.cos(a0+a*math.pi/2/seg),sy*(h/2-r)+r*math.sin(a0+a*math.pi/2/seg)) for sx,sy,a0 in((1,1,0),(-1,1,math.pi/2),(-1,-1,math.pi),(1,-1,1.5*math.pi)) for a in range(seg+1)]
def wall_panel(m,part,side,x,y0,y1,z0,z1,holes,depth=.035,frame="alu",glass=True):
    """vertical wall at x with rounded window holes [(yc,zc,w,h,r)], frames and glass"""
    bm=bmesh.new(); 
    def loop(p): vs=[bm.verts.new((0,a,b)) for a,b in p]; return [bm.edges.new((vs[i],vs[(i+1)%len(vs)])) for i in range(len(vs))]
    e=loop([(y0,z0),(y1,z0),(y1,z1),(y0,z1)])
    for yc,zc,w,h,r in holes: e+=loop([(yc+a,zc+b) for a,b in rrect(w,h,r)])
    bmesh.ops.triangle_fill(bm,use_beauty=True,use_dissolve=False,edges=e); inside=lambda c:any(abs(c.y-q[0])<q[2]/2-.004 and abs(c.z-q[1])<q[3]/2-.004 for q in holes)
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if inside(f.calc_center_median())],context='FACES_ONLY'); bm.verts.index_update(); bm.normal_update()
    fs=[]; 
    for f in bm.faces: ix=[v.index for v in f.verts]; fs.append(ix if (f.normal.x*-side)>0 else ix[::-1])
    add(m,part,[(x,v.co.y,v.co.z) for v in bm.verts],fs); bm.free()
    for yc,zc,w,h,r in holes:
        fw=.028; A=rrect(w,h,r); B=rrect(w-fw*2,h-fw*2,max(.01,r-fw)); nA=len(A); X=[x-side*.010,x-side*.010,x+side*depth,x+side*.0]
        rings=[[(x,yc+a,zc+b) for a,b in rrect(w+.012,h+.012,r)],[(X[0],yc+a,zc+b) for a,b in A],[(X[1],yc+a,zc+b) for a,b in B],[(X[2],yc+a,zc+b) for a,b in B]]; vs=sum(rings,[]); fs=[]
        for k in range(3): fs+=[((k*nA+i),(k*nA+(i+1)%nA),((k+1)*nA+(i+1)%nA),((k+1)*nA+i))[::1 if side<0 else -1] for i in range(nA)]
        add(frame,"frames",vs,fs)
        if glass: g=[(x+side*(depth-.006),yc+a,zc+b) for a,b in B]; add("glass","windows",g,[tuple(range(nA))[::1 if side<0 else -1]],[(p[1],p[2]) for p in g])
def ang(v): return v
def flat(name,c,u,v,w,h):
    c,u,v=map(Vector,(c,u,v)); q=PR.get(name,[0,0,1,1]); add(name if name in("led","screen") else "print",name,[c-u*w/2-v*h/2,c+u*w/2-v*h/2,c+u*w/2+v*h/2,c-u*w/2+v*h/2],[(0,1,2,3)],[(q[0],q[1]),(q[2],q[1]),(q[2],q[3]),(q[0],q[3])])
# ---------- shell
quad("floor","floor",(-W,-L,0),(W,-L,0),(W,L,0),(-W,L,0),[(-W/2.4,-L/2.4),(W/2.4,-L/2.4),(W/2.4,L/2.4),(-W/2.4,L/2.4)])
prof=[(1.40,1.98),(1.385,2.03),(1.34,2.085),(1.24,2.13),(1.05,2.165),(.80,2.19),(.62,2.205),(.32,2.215),(.30,H),(0,H)]; pr=[(x,z) for x,z in prof]+[(-x,z) for x,z in prof[::-1][1:]]
ys=np.linspace(-L,L,17); vs=[(x,y,z) for y in ys for x,z in pr]; nn=len(pr); add("ceil","ceiling",vs,[(i*nn+j,(i+1)*nn+j,(i+1)*nn+j+1,i*nn+j+1)[::-1] for i in range(len(ys)-1) for j in range(nn-1)],smooth=False)
for y in np.arange(-L+1.2,L,2.41): boxm("alu","seams",-1.24,1.24,y-.006,y+.006,2.125,2.128) if False else None
for s in(-1,1):
    x=s*W
    for yc,ln in BENCH:
        y0,y1=yc-ln/2-.06,yc+ln/2+.06
        if ln>2: hs=[(yc,1.355,2.04,.87,.05)]
        else: hs=[(yc,1.355,.98,.87,.05)]
        y0=max(y0,-L); y1=min(y1,L); wall_panel("wall","walls",s,x,y0,y1,.0,2.0,hs)
        boxm("alu","trim",x,x-s*.012,y0,y1,1.955,1.975)
        # sliding upper sash line and handles
        for h in hs:
            zt=h[1]+h[3]/2-.03
            if ln>2: boxm("alu","frames",x-s*.008,x+s*.03,h[0]-.022,h[0]+.022,h[1]-h[3]/2+.02,zt+.01,.004)
            for pn,(p0,p1) in enumerate(((h[0]-h[2]/2+.035,h[0]-.03),(h[0]+.03,h[0]+h[2]/2-.035)) if ln>2 else ((h[0]-h[2]/2+.035,h[0]+h[2]/2-.035),)):
                dr_=rnd.choice([.035,.035,.035,.24,.035,.78,.035,.035]); boxm("blind","blinds",x+s*.004,x+s*.007,p0,p1,zt-dr_,zt); pipe("alu","blinds",[(x+s*.002,p0,zt-dr_),(x+s*.002,p1,zt-dr_)],.008,8)     # roller blind, pulled to different heights
                if dr_<.05: flat("notice",(x+s*.025,(p0+p1)/2,zt-.115),(0,-s,0),(0,0,1),min(.70,p1-p0-.06),.70*.21 if ln>2 else .15)
        for q_,yy in enumerate((yc-1.34,yc+1.34) if ln>2 else ()):   # framed notice panels between window and door
            boxm("ceil","panels",x-s*.002,x-s*.008,yy-.20,yy+.20,1.12,1.66)
            for y_0,y_1,z_0,z_1 in((yy-.215,yy-.20,1.105,1.675),(yy+.20,yy+.215,1.105,1.675),(yy-.2,yy+.2,1.105,1.12),(yy-.2,yy+.2,1.66,1.675)): boxm("alu","panels",x,x-s*.014,y_0,y_1,z_0,z_1)
            if (q_+int(yc>0)+(s>0))%2: flat("small",(x-s*.009,yy,1.40),(0,-s,0),(0,0,1),.30,.346)
            flat("small",(x-s*.004,yy+(.02 if q_ else -.02),1.80),(0,-s,0),(0,0,1),.13,.15)
        # seat: cushion profile extruded with a dip per person
        nseat=7 if ln>2 else 3; sw=.46; a0=yc-nseat*sw/2; N=nseat*6; Y=np.linspace(a0,a0+nseat*sw,N+1); pf=[(.70,.30),(.695,.375),(.715,.415),(.78,.432),(.95,.425),(1.12,.408),(1.24,.405)]; bk=[(1.225,.40),(1.225,.47),(1.245,.62),(1.275,.80),(1.30,.875),(1.335,.89),(1.39,.89)]
        for pp,nm in((pf,"seat"),(bk,"back")):
            vs=[];uv=[]
            for y in Y:
                t=((y-a0)/sw)%1; dip=math.sin(t*math.pi)**.7; edge=min(1,(y-a0)/.03,(a0+nseat*sw-y)/.03); acc=0; pv=None
                for q,(px,pz) in enumerate(pp):
                    if pv: acc+=math.dist(pv,(px,pz))
                    pv=(px,pz); dz=-.012*(1-0)*dip*(1 if nm=="seat" and 2<=q<=5 else 0)+.004*(1-dip); dx=.010*dip*(1 if nm=="back" and 1<=q<=4 else 0); vs.append((s*(px+dx),y,pz+dz-(1-edge)*.012)); uv.append((y*1.4,acc*1.4))
            m_=len(pp); fs=[(i*m_+j,i*m_+j+1,(i+1)*m_+j+1,(i+1)*m_+j) for i in range(N) for j in range(m_-1)]; add("moquette","seats",vs,[f if s<0 else f[::-1] for f in fs],uv,True)
            for e_,yy in((0,Y[0]),(1,Y[-1])): add("moquette","seats",[(s*px,yy,pz-.012) for px,pz in pp]+[(s*1.39,yy,pp[0][1])],[tuple(range(m_+1))[::(1 if (e_==0)==(s>0) else -1)]])
        # kick panel under the seat, slightly raked, with vents
        b0,b1=a0+.02,a0+nseat*sw-.02; quad("alu","kick",*[(s*.90,b0,.0),(s*.90,b1,.0),(s*.70,b1,.31),(s*.70,b0,.31)][::s])
        for q in range(nseat*2):
            yy=b0+(q+.5)*(b1-b0)/(nseat*2)
            for z in(.10,.125,.15,.175): boxm("black","vents",s*(.90-.20*z/.31)-s*.002,s*(.90-.20*z/.31)+s*.012,yy-.085,yy+.085,z,z+.009)
        # end partitions: plate + bent pipe up to the rack
        ends=[(a0-.03,-1),(a0+nseat*sw+.03,1)]; 
        for yy,dr in ends:
            if abs(yy)>L-.12: continue
            pr_=[(.665,.27),(.655,.60),(.665,.655),(.70,.685),(.75,.69),(1.395,.69),(1.395,.27)]; m_=len(pr_)
            for sd in(-1,1): add("board","partition",[(s*a_,yy+sd*.013,b_) for a_,b_ in pr_],[tuple(range(m_))[::(1 if (sd*s)>0 else -1)]])
            pipe("alu","partition",[(s*.66,yy,.27),(s*.655,yy,.69),(s*1.39,yy,.695)],.0165,8,.05); pipe("alu","partition",[(s*.66,yy,.27),(s*1.39,yy,.27)],.010,8)
            add("grey","kick",[(s*.70,yy-dr*.02,.27),(s*1.39,yy-dr*.02,.27),(s*1.39,yy-dr*.02,0),(s*.86,yy-dr*.02,0)],[(0,1,2,3) if (dr*s)<0 else (3,2,1,0)])
            flat("sitfloor",(s*.99,yy+dr*.0145,.56),(-dr,0,0),(0,0,1),.36,.1336)
            for sd in(-1,1): add("acrylic","shield",[(s*.745,yy+sd*.003,.715),(s*1.385,yy+sd*.003,.715),(s*1.385,yy+sd*.003,1.30),(s*.86,yy+sd*.003,1.30),(s*.745,yy+sd*.003,1.18)],[tuple(range(5))[::(1 if (sd*s)<0 else -1)]])
            pipe("alu","shield",[(s*.735,yy,1.18),(s*.86,yy,1.305),(s*1.385,yy,1.305)],.006,6,.02)
            pipe("chrome","pipes",[(s*.735,yy,.69),(s*.735,yy,1.74),(s*1.02,yy,1.80),(s*1.39,yy,1.80)],.0165)
        # luggage rack
        ry0,ry1=ends[0][0],ends[1][0]; ry0=max(ry0,-L+.03); ry1=min(ry1,L-.03); pipe("chrome","pipes",[(s*1.00,ry0,1.785),(s*1.00,ry1,1.785)],.014); pipe("chrome","pipes",[(s*1.37,ry0,1.745),(s*1.37,ry1,1.745)],.010); pipe("chrome","pipes",[(s*1.18,ry0,1.752),(s*1.18,ry1,1.752)],.007)
        quad("mesh","rack",*[(s*1.005,ry0,1.772),(s*1.375,ry0,1.742),(s*1.375,ry1,1.742),(s*1.005,ry1,1.772)][::s],uv=[(0,ry0*28),(.37*28,ry0*28),(.37*28,ry1*28),(0,ry1*28)] if s>0 else [(0,ry1*28),(.37*28,ry1*28),(.37*28,ry0*28),(0,ry0*28)])
        for q in np.linspace(ry0,ry1,4 if ln>2 else 2)[(1 if ln>2 else 0):(-1 if ln>2 else None)]: pipe("chrome","pipes",[(s*1.0,q,1.782),(s*1.2,q,1.72),(s*1.395,q,1.66)],.009)
        # strap bar with drop brackets
        bx=s*.70; pipe("chrome","pipes",[(bx,ry0-.02,1.90),(bx,ry1+.02,1.90)],.014)
        for q in np.linspace(ry0+.15,ry1-.15,3 if ln>2 else 2): pipe("chrome","pipes",[(bx,q,1.90),(bx,q,2.20)],.009)
    for yd in DOORS:   # stainless door leaves, header, pillars
        hx=x+s*.045
        for lf in(-1,1): wall_panel("steel","doors",s,hx,yd if lf>0 else yd-DW,yd+DW if lf>0 else yd,.015,1.90,[(yd+lf*DW/2,1.27,.36,.88,.15)],.02,"rubber")
        boxm("rubber","doors",hx-s*.004,hx+s*.01,yd-.007,yd+.007,.015,1.90)
        for lf in(-1,1):
            yy=yd+lf*DW; boxm("alu","pillars",x-s*.022,x+s*.05,yy,yy+lf*.10,0,1.98,.006); boxm("rubber","doors",x+s*.02,x+s*.05,yy-lf*.012,yy,0,1.9); boxm("black","doors",hx-s*.016,hx,yd+lf*.09-.045,yd+lf*.09+.045,.90,.93,.004); pipe("chrome","pipes",[(x-s*.022,yy+lf*.05,.80),(x-s*.075,yy+lf*.05,.84),(x-s*.075,yy+lf*.05,1.56),(x-s*.022,yy+lf*.05,1.60)],.0125)
        boxm("wall","header",x-s*.035,x+s*.06,yd-DW-.09,yd+DW+.09,1.90,2.02,.006); quad("alu","sill",*[(x-s*.10,yd-DW,.004),(x+s*.06,yd-DW,.004),(x+s*.06,yd+DW,.004),(x-s*.10,yd+DW,.004)][::s])
        for q in range(9): boxm("rubber","sill",x-s*(.095-q*.0)+s*.0,x-s*.005,yd-DW+.07+q*.145,yd-DW+.078+q*.145,.004,.0065) if q%1==0 else None
        for lf in(-1,1): quad("yellow","sill",*[(x-s*.115,yd-DW,.003),(x-s*.10,yd-DW,.003),(x-s*.10,yd+DW,.003),(x-s*.115,yd+DW,.003)][::s]) if lf>0 else None
# cross bars at the doors
for yd in DOORS:
    for dy in(-.42,.42): pipe("chrome","pipes",[(-.70,yd+dy,1.90),(.70,yd+dy,1.90)],.014); [pipe("chrome","pipes",[(q,yd+dy,1.90),(q,yd+dy,2.205)],.009) for q in(-.45,.45)]
    for s in(-1,1): pipe("chrome","pipes",[(s*.70,yd-.75,1.90),(s*.70,yd+.75,1.90)],.014)
# ceiling: AC grilles, fans, tubes
FANS=[]
for k_ in range(8):   # long AC slot down the middle
    y=-8.45+k_*2.414; boxm("ceil","ac",-.29,.29,y-1.19,y+1.19,H-.04,H,.006); boxm("black","ac",-.15,.15,y-1.12,y+1.12,H-.0412,H-.0405)
    for q in range(28): yy=y-1.09+q*.0807; boxm("alu","ac",-.15,.15,yy-.012,yy+.012,H-.049,H-.0405)
SCREENS=[-5.4,1.2,6.1]
for yd in SCREENS:   # double-sided passenger information screens hung across the aisle
    boxm("white","screen",-.665,.665,yd-.075,yd+.075,1.835,2.215,.022); boxm("white","screen",-.69,.69,yd-.03,yd+.03,1.845,1.90,.008)
    for e in(-1,1):
        c=yd+e*.0765; boxm("black","screen",-.575,.575,c-.001,c,1.880,2.190) if e>0 else boxm("black","screen",-.575,.575,c,c+.001,1.880,2.190)
        flat("screen",(0,yd+e*.0785,2.035),(-e,0,0),(0,0,1),1.10,.2965)
for s in(-1,1):   # curved adverts above the racks
    for k_ in range(12):
        y0=-8.95+k_*1.52; q=PR["cove%d"%((k_+(s>0))%3)]; pf_=[(1.375,2.018),(1.33,2.075),(1.23,2.119),(1.05,2.154),(.93,2.168)]; n_=len(pf_); vs=[(s*a_,yy,b_) for a_,b_ in pf_ for yy in(y0,y0+1.34)]; t_=[0,.13,.36,.75,1]
        uv=[(q[0]+(q[2]-q[0])*(e if s<0 else 1-e),q[1]+(q[3]-q[1])*t_[i]) for i in range(n_) for e in(0,1)]; pass   # adverts taken down: only the empty frames stay
        for yy in(y0-.02,y0+1.36): pipe("alu","cove",[(s*a_*.997,yy,b_-.004) for a_,b_ in pf_],.006,6,.01)
    for yy in np.arange(-L+.3,L,.02) if False else (): pass
    pipe("rubber","seams",[(s*.72,-L,.0005),(s*.735,-3,.0005),(s*.72,2,.0005),(s*.73,L,.0005)],.0035,6,.01)
TUBES=[]
for s in(-1,1):
    for y in np.arange(-9.0,9.1,1.38):
        boxm("ceil","lamp",s*.50,s*.64,y-.64,y+.64,2.168,2.215,.006); pipe("tube","tubes",[(s*.57,y-.60,2.148),(s*.57,y+.60,2.148)],.0145,10); TUBES.append((s*.57,y))
        for e in(-1,1): boxm("white","lamp",s*.545,s*.595,y+e*.60,y+e*.625,2.13,2.17,.003)
# end walls with gangway door
for e in(-1,1):
    y=e*L
    def P(x,z): return (x,y,z)
    dw,dh=.42,1.92
    for a,b,c,d in((-W,-dw,0,2.28),(dw,W,0,2.28),(-dw,dw,dh,2.28)): quad("wall","ends",*[P(a,c),P(b,c),P(b,d),P(a,d)][::-e])
    bm_y=y+e*.03; g=[(.0,1.32,.50,.90,.06)]
    A=rrect(.50,.90,.06); 
    for a,b,c,d in((-dw,-.25,0,dh),(.25,dw,0,dh),(-.25,.25,0,.87),(-.25,.25,1.77,dh)): quad("steel","ends",*[(a,bm_y,c),(b,bm_y,c),(b,bm_y,d),(a,bm_y,d)][::-e])
    quad("glass","endglass",*[(-.25,bm_y+e*.01,.87),(.25,bm_y+e*.01,.87),(.25,bm_y+e*.01,1.77),(-.25,bm_y+e*.01,1.77)][::-e])
    for sx in(-1,1): boxm("alu","ends",sx*dw,sx*(dw+.035),y-e*.012,y+e*.03,0,dh+.035); boxm("rubber","ends",sx*.25,sx*.262,bm_y-e*.006,bm_y+e*.01,.86,1.78)
    boxm("alu","ends",-dw,dw,y-e*.012,y+e*.03,dh,dh+.035); boxm("rubber","ends",-.262,.262,bm_y-e*.006,bm_y+e*.01,.858,.87); boxm("rubber","ends",-.262,.262,bm_y-e*.006,bm_y+e*.01,1.77,1.782); boxm("chrome","ends",.30,.33,bm_y-e*.05,bm_y-e*.0,.92,1.12,.006)
    boxm("red","ends",.86,.99,y-e*.11,y-e*.02,.52,.92,.045) if e>0 else None   # extinguisher
# posters / stickers: flat quads with 0..1 uv, textured in the browser
for s in(-1,1):
    U=(0,-s*-1,0) if False else (0,-s,0)
    for i,yd in enumerate(DOORS):
        flat("map",(s*(W-.0365),yd,1.962),U,(0,0,1),1.12,.096)
        for lf in(-1,1): (flat("strip",(s*(W+.0405),yd+lf*.062,1.30),U,(0,0,1),.10,.48),flat("doortop",(s*(W+.0405),yd+lf*DW/2,1.80),U,(0,0,1),.36,.108),flat("sitfloor",(s*(W+.0405),yd+lf*DW/2,.24),U,(0,0,1),.38,.141) if lf*s>0 else None)
    for yc,ln in BENCH:
        for q,sg in enumerate((-1,1)):
            yy=yc+sg*(ln/2-.0) if ln>2 else None
    for i,(yc,ln) in enumerate(BENCH):
        nseat=7 if ln>2 else 3
        for dr in(-1,1):
            yy=yc+dr*(nseat*.46/2+.03+.0135)
            if abs(yy)<L-.12: flat("emg",(s*1.10,yc+dr*(nseat*.46/2+.0115),.135),(-dr,0,0),(0,0,1),.20,.155)
        if ln<2: flat("prio",(s*(W-.004),yc-math.copysign(.68,yc) if False else yc,1.86),U,(0,0,1),.42,.10)
for e in(-1,1):
    for sx in(-1,1): flat("poster%d"%((sx+1)//2),(sx*.90,e*(L-.004),1.45),(-e*-1 if False else (1 if e>0 else -1),0,0),(0,0,1),.52,.74)
    flat("led",(0,e*(L-.006),2.08),((1 if e>0 else -1),0,0),(0,0,1),.72,.11)
# a few bags up on the racks
def bag(mat,c,sz,rot):
    bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object; o.scale=sz; bpy.ops.object.transform_apply(scale=True); b=o.modifiers.new("b",'BEVEL'); b.width=min(sz)*.32; b.segments=4; su=o.modifiers.new("s",'SUBSURF'); su.levels=1; d=o.modifiers.new("d",'DISPLACE'); t=bpy.data.textures.new("t",'CLOUDS'); t.noise_scale=.13; d.texture=t; d.strength=.05; o.rotation_euler=(0,0,rot); o.location=c; dg=bpy.context.evaluated_depsgraph_get(); m=o.evaluated_get(dg).to_mesh(); add(mat,"bags",[o.matrix_world@v.co for v in m.vertices] if False else [Matrix.Translation(c)@Matrix.Rotation(rot,4,'Z')@v.co for v in m.vertices],[list(p.vertices) for p in m.polygons],smooth=True); bpy.data.objects.remove(o)
for m_,s,y,sz in(("bagblack",1,-5.55,(.30,.52,.24)),("bagblue",1,-4.95,(.26,.34,.16)),("bagblack",-1,-3.75,(.28,.40,.26)),("bagbrown",-1,.9,(.30,.44,.26)),("bagblack",1,1.2,(.28,.42,.22)),("bagred",1,4.6,(.28,.36,.24)),("bagblack",-1,5.2,(.30,.46,.24))): bag(m_,Vector((s*1.19,y,1.765+sz[2]/2)),sz,rnd.uniform(-.15,.15))
# ---------- materials (Cycles side; the browser rebuilds the same set)
def M(name,c,r=.5,metal=0,tex=None,rt=None,uvs=1,emit=0,alpha=False,glass=False,clear=0,texemit=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value=(*c,1); b.inputs["Roughness"].default_value=r; b.inputs["Metallic"].default_value=metal
    if tex:
        u=nt.nodes.new("ShaderNodeUVMap"); u.uv_map="UVMap"; mp=nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value=(uvs,uvs,1); nt.links.new(u.outputs[0],mp.inputs[0]); t=nt.nodes.new("ShaderNodeTexImage"); t.image=bpy.data.images[tex]; nt.links.new(mp.outputs[0],t.inputs[0]); nt.links.new(t.outputs[0],b.inputs["Base Color"])
        if texemit: nt.links.new(t.outputs[0],b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value=texemit
        if alpha: nt.links.new(t.outputs[1],b.inputs["Alpha"])
        if rt: t2=nt.nodes.new("ShaderNodeTexImage"); t2.image=bpy.data.images[rt]; t2.image.colorspace_settings.name='Non-Color'; nt.links.new(mp.outputs[0],t2.inputs[0]); nt.links.new(t2.outputs[0],b.inputs["Roughness"])
    if emit: b.inputs["Emission Color"].default_value=(*c,1); b.inputs["Emission Strength"].default_value=emit
    if clear:   # thin clear sheet: see-through with a mirror-like sheen that grows at grazing angles
        o_=nt.nodes["Material Output"]; tr=nt.nodes.new("ShaderNodeBsdfTransparent"); tr.inputs[0].default_value=(*c,1); g_=nt.nodes.new("ShaderNodeBsdfGlossy"); g_.inputs["Roughness"].default_value=.02; f_=nt.nodes.new("ShaderNodeLayerWeight"); f_.inputs[0].default_value=.18; a_=nt.nodes.new("ShaderNodeMath"); a_.operation='ADD'; a_.use_clamp=True; a_.inputs[1].default_value=clear; nt.links.new(f_.outputs["Fresnel"],a_.inputs[0]); mx=nt.nodes.new("ShaderNodeMixShader"); nt.links.new(a_.outputs[0],mx.inputs[0]); nt.links.new(tr.outputs[0],mx.inputs[1]); nt.links.new(g_.outputs[0],mx.inputs[2]); nt.links.new(mx.outputs[0],o_.inputs[0])
    if glass: b.inputs["Base Color"].default_value=(.004,.005,.007,1); b.inputs["Roughness"].default_value=.03
    return m
MT=dict(floor=M("floor",(1,1,1),.4,tex="floor",rt="floor_r"),wall=M("wall",(1,1,1),.42,tex="wall"),ceil=M("ceil",(1,1,1),.35,tex="ceil"),moquette=M("moquette",(1,1,1),.95,tex="moquette"),tan=M("tan",(1,1,1),.45,tex="tan"),board=M("board",(1,1,1),.42,tex="tan"),acrylic=M("acrylic",(.90,.95,.95),clear=.03),screen=M("screen",(1,1,1),.2,tex="prints",texemit=1.6),led=M("led",(.02,.02,.02),.3),blind=M("blind",(.50,.40,.27),.8),steel=M("steel",(1,1,1),.3,1,tex="steel",rt="steel_r"),grey=M("grey",(1,1,1),.45,.3,tex="grey"),alu=M("alu",(.62,.62,.61),.34,1),chrome=M("chrome",(.78,.78,.77),.16,1),black=M("black",(.012,.012,.012),.6),rubber=M("rubber",(.022,.022,.022),.7),white=M("white",(.7,.7,.68),.4),glass=M("glass",(.9,.95,.95),clear=.05),mesh=M("mesh",(1,1,1),.35,.9,tex="mesh",alpha=True),fan=M("fan",(.55,.55,.52),.4,.5),blade=M("blade",(.42,.44,.42),.45),tube=M("tube",(1.0,.985,.90),emit=34),yellow=M("yellow",(.65,.42,.02),.6),red=M("red",(.5,.015,.012),.3),print=M("print",(1,1,1),.4,tex="prints"),strap=M("strap",(.10,.095,.085),.6),ring=M("ring",(.80,.79,.74),.3),bagblack=M("bagblack",(.014,.014,.016),.8),bagblue=M("bagblue",(.02,.06,.25),.8),bagbrown=M("bagbrown",(.16,.09,.04),.7),bagred=M("bagred",(.25,.02,.02),.8))
for (m,p),b in BK.items():
    me=bpy.data.meshes.new(f"{m}__{p}"); me.from_pydata(b["v"],[],b["f"]); u=me.uv_layers.new(name="UVMap"); u.data.foreach_set("uv",np.array(b["uv"],'f').ravel()); me.polygons.foreach_set("use_smooth",b["s"]); me.materials.append(MT[m]); me.update(); o=bpy.data.objects.new(f"{m}__{p}",me); col.objects.link(o)
    if p.startswith("blades"): o.location=(0,float(p.split("_")[1]),H-.02)
# straps: one prototype, instanced here and in the browser
def proto():
    BK.clear(); z0=0; vs=[(sx*.013,sy,z) for z,sy in((0.012,-.0165),(-.03,-.006),(-.155,-.004))  for sx in(-1,1)]+[(sx*.013,-sy,z) for z,sy in((0.012,-.0165),(-.03,-.006),(-.155,-.004)) for sx in(-1,1)]
    add("strap","p",vs,[(0,1,3,2),(2,3,5,4),(7,6,8,9),(9,8,10,11),(1,0,6,7)]); boxm("strap","p",-.017,.017,-.010,.010,-.185,-.145,.004); R=.052; N=20; K=7; vs=[((R+.0085*math.cos(b))*math.sin(a),.0085*math.sin(b),-.185-R*1.06-(R+.0085*math.cos(b))*-math.cos(a)*1.08) for a in np.linspace(0,2*math.pi,N,endpoint=False) for b in np.linspace(0,2*math.pi,K,endpoint=False)]
    add("ring","p",vs,[(i*K+j,((i+1)%N)*K+j,((i+1)%N)*K+(j+1)%K,i*K+(j+1)%K) for i in range(N) for j in range(K)],smooth=True); r=[]
    for (m,p),b in BK.items(): me=bpy.data.meshes.new("proto_"+m); me.from_pydata(b["v"],[],b["f"]); me.polygons.foreach_set("use_smooth",b["s"]); me.materials.append(MT[m]); me.update(); r.append(me)
    return r
pro=proto(); import json; people=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"cast.json"))); held=[]
for p in people:
    if "grip" in p: a=math.radians(p["rot"]); g=p["grip"]; held.append((p["pos"][0]+g[0]*math.cos(a)-g[1]*math.sin(a),p["pos"][1]+g[0]*math.sin(a)+g[1]*math.cos(a)))
ST=[]
for s in(-1,1):
    for yc,ln in BENCH:
        c=int(ln/.30); 
        for i in range(c): ST.append([s*.70,yc+(i-(c-1)/2)*.30,0])
for yd in DOORS:
    for dy in(-.42,.42): ST+= [[x,yd+dy,1] for x in(-.42,-.14,.14,.42)]
for hx,hy in held: q=min((a for a in ST if a[2]==0),key=lambda a:(a[0]-hx)**2+(a[1]-hy)**2); q[1]=hy; q.append(1)
json.dump({"straps":[[round(a[0],3),round(a[1],3),a[2],int(len(a)>3)] for a in ST],"fans":FANS,"tubes":TUBES,"held":held},open(OUT+"/layout.json","w"))
for i,a in enumerate(ST):
    for me in pro: o=bpy.data.objects.new(f"inst_strap_{i}",me); o.location=(a[0],a[1],1.90); o.rotation_euler=(0,0,math.pi/2 if a[2]==0 else 0); col.objects.link(o)
w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True; nt=w.node_tree; tc=nt.nodes.new("ShaderNodeTexCoord"); sx=nt.nodes.new("ShaderNodeSeparateXYZ"); cr=nt.nodes.new("ShaderNodeValToRGB"); mr=nt.nodes.new("ShaderNodeMapRange"); mr.inputs[1].default_value=-1; nt.links.new(tc.outputs["Generated"],sx.inputs[0]); nt.links.new(sx.outputs[2],mr.inputs[0]); nt.links.new(mr.outputs[0],cr.inputs[0]); nt.links.new(cr.outputs[0],nt.nodes["Background"].inputs[0]); nt.nodes["Background"].inputs[1].default_value=8
el=cr.color_ramp.elements; el[0].position=.40; el[0].color=(.13,.13,.09,1); el[1].position=1; el[1].color=(.42,.60,.95,1)
for p_,c_ in((.49,(.12,.17,.06,1)),(.53,(.10,.16,.06,1)),(.56,(.85,.90,.95,1)),(.70,(.68,.80,1.0,1))): e_=el.new(p_); e_.color=c_
sl=bpy.data.lights.new('sun','SUN'); sl.energy=7; sl.angle=.012; sl.color=(1,.90,.74); so_=bpy.data.objects.new('sun',sl); so_.rotation_euler=Vector((-.62,.22,-.62)).to_track_quat('-Z','Y').to_euler(); col.objects.link(so_)
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=OUT+"/carriage.blend",compress=True)
print("KRL carriage",round(time.time()-T0,1),"tris",sum(len(o.data.loop_triangles) or sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.data.objects if o.type=="MESH" and not o.name.startswith("inst")),"straps",len(ST),"held",[(round(a,2),round(b,2)) for a,b in held],flush=True)
