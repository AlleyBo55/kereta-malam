"""Shapes, materials and side-aware helpers for the night platforms.
x runs across the tracks, y along them, z up. The game sees (x, z, -y)."""
import bpy, bmesh, math, random, numpy as np
from mathutils import Vector as V
L=20.; E,F=1.62,-5.62; T=-.03; R0=-1.12
# name: colour, roughness, metalness, surface pattern, emission. The order is the id the shader reads.
PAT=dict(plain=0,concrete=1,asphalt=2,granite=3,paint=4,render=5,ballast=6,dots=7,brushed=8,panel=9,mosaic=10,sheet=11,tread=12,wet=13,lamp=14,rubber=15,rust=16,bars=17,moss=18)
MATS=[
 ('granite',(.30,.30,.292),.30,0,'granite',0),('granite2',(.20,.195,.185),.34,0,'granite',0),('concrete',(.30,.298,.288),.62,0,'concrete',0),
 ('epoxy',(.33,.335,.335),.40,0,'concrete',0),('asphalt',(.085,.083,.080),.80,0,'asphalt',0),('asphalt2',(.13,.118,.106),.80,0,'asphalt',0),
 ('oldfloor',(.185,.178,.165),.66,0,'wet',0),('orange',(.52,.125,.024),.55,0,'paint',0),('sand',(.44,.37,.24),.70,0,'concrete',0),
 ('yellow',(.60,.38,.035),.60,0,'dots',0),('yline',(.62,.42,.05),.62,0,'paint',0),('acp',(.56,.575,.585),.30,.25,'panel',0),
 ('white',(.62,.615,.59),.72,0,'render',0),('cream',(.56,.50,.38),.50,0,'paint',0),('navy',(.022,.058,.155),.48,0,'paint',0),
 ('deck',(.16,.17,.18),.55,.3,'sheet',0),('steelw',(.62,.62,.595),.46,0,'paint',0),('teal',(.012,.155,.125),.42,0,'paint',0),
 ('teal2',(.035,.20,.235),.46,0,'paint',0),('greyst',(.30,.325,.335),.46,0,'paint',0),('stain',(.56,.565,.56),.28,1,'brushed',0),
 ('alu',(.50,.51,.51),.38,.8,'plain',0),('rubber',(.014,.014,.015),.42,0,'rubber',0),('dark',(.024,.025,.028),.60,0,'plain',0),
 ('roofg',(.27,.28,.29),.50,.35,'sheet',0),('roofp',(.50,.42,.36),.62,0,'sheet',0),('roofd',(.105,.10,.098),.62,.2,'sheet',0),
 ('moss',(.075,.12,.030),.80,0,'moss',0),('rail',(.13,.075,.048),.62,.5,'rust',0),('railtop',(.60,.59,.57),.20,1,'brushed',0),
 ('sleeper',(.24,.23,.21),.85,0,'concrete',0),('ballast',(.17,.158,.142),.92,0,'ballast',0),('face',(.30,.295,.285),.80,0,'render',0),
 ('mosaic',(.42,.41,.39),.24,0,'mosaic',0),('pvc',(.60,.60,.575),.36,0,'plain',0),('cable',(.02,.02,.022),.55,0,'plain',0),
 ('bench',(.60,.090,.018),.36,0,'plain',0),('road',(.07,.07,.07),.75,0,'asphalt',0),('house',(.33,.29,.23),.85,0,'render',0),
 ('tread',(.10,.102,.105),.40,.85,'tread',0),('comb',(.50,.34,.04),.42,.3,'tread',0),('redbtn',(.55,.012,.010),.30,0,'plain',0),
 ('stripe',(.62,.115,.022),.55,0,'paint',0),('sheetg',(.36,.37,.385),.50,.4,'sheet',0),('blue',(.008,.17,.42),.40,0,'paint',0),
 ('pot',(.10,.10,.105),.7,0,'concrete',0),('gatec',(.03,.24,.09),.35,0,'plain',0),
 # light sources: colour and radiance
 ('tube',(.90,.97,1.),1,0,'lamp',95),('tubeg',(.84,1.,.90),1,0,'lamp',62),('tubew',(1.,.90,.74),1,0,'lamp',78),('tubed',(.62,.63,.62),.5,0,'plain',0),
 ('dome',(1.,.95,.86),1,0,'lamp',85),('sod',(1.,.50,.14),1,0,'lamp',150),('warmwin',(1.,.60,.26),1,0,'lamp',.8),('coolwin',(.55,.76,1.),1,0,'lamp',.35),
 ('green',(.05,1.,.22),1,0,'lamp',7),('red',(1.,.04,.02),1,0,'lamp',5),('panelw',(.94,.98,1.),1,0,'lamp',30),
 ('glass',(.80,.90,.88),.05,0,'plain',0),
]
ID={m[0]:i for i,m in enumerate(MATS)}; MAT={}
def materials():
    for n,c,r,me,p,e in MATS:
        m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value=(*c,1); b.inputs["Roughness"].default_value=max(.25,r); b.inputs["Metallic"].default_value=me*.5
        if e: b.inputs["Emission Color"].default_value=(*c,1); b.inputs["Emission Strength"].default_value=e; b.inputs["Base Color"].default_value=(0,0,0,1)
        if n=='glass': b.inputs["Transmission Weight"].default_value=1; b.inputs["Roughness"].default_value=0; b.inputs["IOR"].default_value=1.05
        MAT[n]=m
class Kit:
    """Collects geometry in two bins: 'lm' has a light map of its own, 'vol' is lit from the volume."""
    def __init__(s): s.b={}; s.bin='lm'; s.flag=0; s.side=0; s.lamps=[]
    def bm(s,m):
        k=(s.bin,m,s.flag)
        if k not in s.b: s.b[k]=bmesh.new()
        return s.b[k]
    def quad(s,m,*p):
        b=s.bm(m); return b.faces.new([b.verts.new(q) for q in p])
    def box(s,m,x0,x1,y0,y1,z0,z1,bev=0,skip=''):
        x0,x1=sorted((x0,x1)); y0,y1=sorted((y0,y1)); b=s.bm(m)
        v=[b.verts.new(q) for q in((x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1))]
        fs=dict(b=(3,2,1,0),t=(4,5,6,7),s=(0,1,5,4),e=(1,2,6,5),n=(2,3,7,6),w=(3,0,4,7))
        f=[b.faces.new([v[i] for i in q]) for k,q in fs.items() if k not in skip]
        if bev and not skip:
            ed=list({e for q in f for e in q.edges}); bmesh.ops.bevel(b,geom=ed,offset=bev,segments=1 if bev<.012 else 2,affect='EDGES',clamp_overlap=True)
    def beam(s,m,p,q,w,h=None,bev=0):
        h=h or w; p,q=V(p),V(q); d=(q-p).normalized(); u=d.cross(V((0,0,1))); u=u.normalized() if u.length>1e-3 else V((1,0,0)); n=u.cross(d).normalized(); b=s.bm(m)
        v=[b.verts.new(o+u*(i*w/2)+n*(j*h/2)) for o in(p,q) for i,j in((-1,-1),(1,-1),(1,1),(-1,1))]
        f=[b.faces.new([v[i] for i in q_]) for q_ in((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7))]
        if bev: bmesh.ops.bevel(b,geom=list({e for q_ in f for e in q_.edges}),offset=bev,segments=1,affect='EDGES',clamp_overlap=True)
    def tube(s,m,p,q,r,r1=None,n=12,cap=True):
        r1=r if r1 is None else r1; p,q=V(p),V(q); d=(q-p).normalized(); u=d.orthogonal().normalized(); w=d.cross(u); b=s.bm(m)
        A=[[b.verts.new(o+(u*math.cos(t)+w*math.sin(t))*k) for t in [i/n*2*math.pi for i in range(n)]] for o,k in((p,r),(q,r1))]
        for i in range(n): b.faces.new([A[0][i],A[0][(i+1)%n],A[1][(i+1)%n],A[1][i]])
        if cap: b.faces.new(A[1]); b.faces.new(A[0][::-1])
    def pipe(s,m,pts,r,n=8,ry=None,up=(1,0,0)):
        """A round or oval section swept along points, mitred at the bends."""
        P=[V(p) for p in pts]; b=s.bm(m); ry=ry or r; R=[]; up=V(up)
        for i,p in enumerate(P):
            d=((P[min(i+1,len(P)-1)]-p).normalized()+(p-P[max(i-1,0)]).normalized()); d=d.normalized() if d.length>1e-6 else V((0,1,0))
            u=(up-d*up.dot(d)); u=u.normalized() if u.length>1e-3 else d.orthogonal().normalized(); w=d.cross(u)
            R.append([b.verts.new(p+u*(math.cos(t)*r)+w*(math.sin(t)*ry)) for t in [k/n*2*math.pi for k in range(n)]])
        for A,B in zip(R,R[1:]):
            for i in range(n): b.faces.new([A[i],A[(i+1)%n],B[(i+1)%n],B[i]])
        b.faces.new(R[0][::-1]); b.faces.new(R[-1])
    def lathe(s,m,c,prof,n=20):
        b=s.bm(m); R=[[b.verts.new((c[0]+r*math.cos(t),c[1]+r*math.sin(t),c[2]+z)) for t in [k/n*2*math.pi for k in range(n)]] for r,z in prof]
        for A,B in zip(R,R[1:]):
            for i in range(n): b.faces.new([A[i],A[(i+1)%n],B[(i+1)%n],B[i]])
    def ibeam(s,m,p,q,w,h,t=.014,web=.012):
        p,q=V(p),V(q); z=V((0,0,h/2-t/2)); s.beam(m,p-z,q-z,w,t); s.beam(m,p+z,q+z,w,t); s.beam(m,p,q,web,h-2*t)
    def corr(s,m,x0,z0,x1,z1,y0=0,y1=L,pitch=.20,amp=.020):
        """Box-profile roof sheet, ribs across the platform."""
        b=s.bm(m); n=round((y1-y0)/pitch); P=[]
        for i in range(n):
            y=y0+(y1-y0)*i/n; w=(y1-y0)/n
            for a,o in((0,0),(.30,0),(.38,amp),(.92,amp)): P.append((b.verts.new((x0,y+a*w,z0+o)),b.verts.new((x1,y+a*w,z1+o))))
        P.append((b.verts.new((x0,y1,z0)),b.verts.new((x1,y1,z1))))
        for A,B in zip(P,P[1:]): b.faces.new([A[0],A[1],B[1],B[0]])
def lamp_tube(K,x,y,z,mat,l=1.2,along=True,open_=False):
    """A batten: enamelled tray, end caps, one or two bare tubes."""
    old=K.bin; K.bin='vol'; a,b=(.055,l/2+.03) if along else (l/2+.03,.055)
    K.box('steelw',x-a,x+a,y-b,y+b,z+.026,z+.075,.006)
    e=(0,l/2,0) if along else (l/2,0,0)
    if mat!='tubed': K.lamps.append([round(q,3) for q in(x,z,-y,l/2)]+[int(along),mat])
    K.tube(mat,(x-e[0],y-e[1],z),(x+e[0],y+e[1],z),.0145,n=8)
    for k in(-1,1): c=(x+k*e[0],y+k*e[1]); q=(.016,.012) if along else(.012,.016); K.box('pvc',c[0]-q[0],c[0]+q[0],c[1]-q[1],c[1]+q[1],z-.02,z+.03)
    K.bin=old
