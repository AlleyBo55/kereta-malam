# Night platforms, 20 m bays. Reference includes KAORI renovation photos, 2025 Kompas, detik, Commons and commuter platform views. Dimensions approximate.
# usage: blender -b --factory-startup -P stations.py -- <outdir> <name> [preview]
import bpy,bmesh,sys,math,random,json,numpy as np
a=sys.argv[sys.argv.index("--")+1:]; OUT,NAME=a[0],a[1]; PREV="preview" in a; L=20.0; random.seed(NAME)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'
try:
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices(); [setattr(d,'use',d.type=='METAL') for d in p.devices]; sc.cycles.device='GPU'
except Exception as e: print("KRL cpu",e)
E,F=1.62,-5.62      # platform edges: ours and the one across both tracks
T=-0.03; R0=-1.12   # platform top, rail bed
# The far platform at KBY and SDM sits between tracks 2 and 3.
ISLAND=NAME in ("kebayoran","sudimara")
ISLAND_W=6.55
THIRD=F-ISLAND_W-1.62
TRACKS=(-4.,0.,THIRD) if ISLAND else (-4.,0.)
M={}
def mat(n,c,rough=.8,metal=0,kind=None,**k):
    if n in M: return M[n]
    m=bpy.data.materials.new(n); m.use_nodes=True; nt=m.node_tree; N=nt.nodes; b=N["Principled BSDF"]; b.inputs["Roughness"].default_value=rough; b.inputs["Metallic"].default_value=metal; b.inputs["Base Color"].default_value=(*c,1); W=nt.links.new; M[n]=m
    if kind=="lamp": b.inputs["Emission Color"].default_value=(*k.get("e",(.93,.98,1)),1); b.inputs["Emission Strength"].default_value=k.get("s",26); return m
    g=N.new("ShaderNodeNewGeometry"); P=g.outputs["Position"]
    def tex(sc_,det=6,dist=0,stretch=None):
        t=N.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value=sc_; t.inputs["Detail"].default_value=det; t.inputs["Distortion"].default_value=dist
        if stretch: mp=N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value=stretch; W(P,mp.inputs[0]); W(mp.outputs[0],t.inputs["Vector"])
        else: W(P,t.inputs["Vector"])
        return t.outputs[0]
    def ramp(v,s): r=N.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position,r.color_ramp.elements[0].color=s[0][0],(*[s[0][1]]*3,1); r.color_ramp.elements[1].position,r.color_ramp.elements[1].color=s[1][0],(*[s[1][1]]*3,1); W(v,r.inputs[0]); return r.outputs[0]
    def mul(x,y,f=1.):
        q=N.new("ShaderNodeMix"); q.data_type='RGBA'; q.blend_type='MULTIPLY'; q.inputs[0].default_value=f; W(x,q.inputs[6]); W(y,q.inputs[7]); return q.outputs[2]
    rgb=N.new("ShaderNodeRGB"); rgb.outputs[0].default_value=(*c,1); col=rgb.outputs[0]
    # In the modern station halls the paint and steel are intact. Keep the
    # broader high-contrast weathering on the outdoor structures and track.
    clean=NAME in ("palmerah","kebayoran","pondokranji") and n in ("fl","wh","wst","clad","tilecap","lintel","post","enamel","tact","steelb","lip","navy","soffit","chair","roof","ceramic")
    if clean:
        col=mul(col,ramp(tex(.9,5,.14),((.3,.907),(.7,1.03))))
        col=mul(col,ramp(tex(22.,4),((.3,.951),(.7,1.04))))
    else:
        col=mul(col,ramp(tex(.55,8,.6),((.32,.78 if kind=="paint" else .52),(.68,1.06 if kind=="paint" else 1.12))))          # large blotches
        col=mul(col,ramp(tex(7.,8,.3),((.30,.90 if kind=="paint" else .72),(.70,1.03 if kind=="paint" else 1.10))))            # wear
        col=mul(col,ramp(tex(60.,3),((.35,.95 if kind=="paint" else .85),(.65,1.02 if kind=="paint" else 1.08))))              # grain
    if kind=="floor":   # gum, spills, tracks of feet
        col=mul(col,ramp(tex(2.2,4,1.4),((.36,.75),(.46,1.))),.8); v=N.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value=2.4; W(P,v.inputs["Vector"]); col=mul(col,ramp(v.outputs["Distance"],((.05,.35),(.075,1.))),.75)
    if kind=="tile" or k.get("tile"):
        b2=N.new("ShaderNodeTexBrick"); s=k.get("tile",.4); mp=N.new("ShaderNodeMapping"); W(P,mp.inputs[0]); W(mp.outputs[0],b2.inputs["Vector"]); 
        if k.get("wall"): mp.inputs["Rotation"].default_value=(math.pi/2,0,math.pi/2)
        b2.offset=0; b2.inputs["Scale"].default_value=1; b2.inputs["Brick Width"].default_value=s; b2.inputs["Row Height"].default_value=s; b2.inputs["Mortar Size"].default_value=.006; b2.inputs["Color1"].default_value=(1,1,1,1); b2.inputs["Color2"].default_value=(.84,.86,.87,1); b2.inputs["Mortar"].default_value=(.34,.32,.30,1); col=mul(col,b2.outputs[0])
    if kind=="streak" and not clean: col=mul(col,ramp(tex(3.,6,0,(2.5,2.5,.22)),((.34,.45),(.62,1.06))))   # rain and rust running down
    if kind=="paint" and not clean:   # old emulsion paint: faint runs from the top, dirty where shoes and mops reach
        col=mul(col,ramp(tex(3.,6,0,(3.2,3.2,.16)),((.30,.80),(.52,1.02)))); z_=N.new("ShaderNodeSeparateXYZ"); W(P,z_.inputs[0]); ad=N.new("ShaderNodeMath"); ad.operation='MULTIPLY_ADD'; W(tex(5.,6),ad.inputs[0]); ad.inputs[1].default_value=.55; W(z_.outputs[2],ad.inputs[2]); col=mul(col,ramp(ad.outputs[0],((.22,.40),(.72,1.))))
    if kind=="grit":   # track ballast
        v=N.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value=15; W(P,v.inputs["Vector"]); r=ramp(v.outputs["Distance"],((.05,1.25),(.75,.18))); col=mul(col,r); s_=N.new("ShaderNodeSeparateColor"); W(v.outputs["Color"],s_.inputs[0]); col=mul(col,ramp(s_.outputs[0],((0.,.5),(1.,1.3))))
    W(col,b.inputs["Base Color"]); return m
class Kit:
    def __init__(s): s.m={}
    def bm(s,m): return s.m.setdefault(m,bmesh.new())
    def box(s,m,x0,x1,y0,y1,z0,z1):
        b=s.bm(m); v=[b.verts.new((x,y,z)) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)]
        for f in((0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)): b.faces.new([v[i] for i in f])
    def beam(s,m,p,q,w,h=None,roll=0):
        from mathutils import Vector as V
        h=h or w; p,q=V(p),V(q); d=(q-p).normalized(); u=d.cross(V((0,0,1))); u=u.normalized() if u.length>1e-3 else V((1,0,0)); n=u.cross(d).normalized(); b=s.bm(m); v=[b.verts.new(o+u*(i*w/2)+n*(j*h/2)) for o in(p,q) for i,j in((-1,-1),(1,-1),(1,1),(-1,1))]
        for f in((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)): b.faces.new([v[i] for i in f])
    def tube(s,m,p,q,r,r1=None,n=14):
        from mathutils import Vector as V
        r1=r if r1 is None else r1; p,q=V(p),V(q); d=(q-p).normalized(); u=d.orthogonal().normalized(); w=d.cross(u); b=s.bm(m); A=[[b.verts.new(o+(u*math.cos(t)+w*math.sin(t))*k) for t in[i/n*2*math.pi for i in range(n)]] for o,k in((p,r),(q,r1))]
        for i in range(n): f=b.faces.new([A[0][i],A[0][(i+1)%n],A[1][(i+1)%n],A[1][i]]); f.smooth=True
        b.faces.new(A[1]); b.faces.new(A[0][::-1])
    def corr(s,m,x0,z0,x1,z1,y0=0,y1=L,pitch=.25,amp=.028):   # corrugated sheet, ribs across the platform
        b=s.bm(m); n=int((y1-y0)/pitch)*4; P=[]
        for i in range(n+1): y=y0+(y1-y0)*i/n; o=amp if i%4 in(1,2) else 0; P.append((b.verts.new((x0,y,z0+o)),b.verts.new((x1,y,z1+o))))
        for i in range(n): b.faces.new([P[i][0],P[i][1],P[i+1][1],P[i+1][0]])
    def loft(s,m,secs,y0,flip=1,n=8,x0=0):   # rounded body along x: (x, z, width, height)
        b=s.bm(m); R=[[b.verts.new((x0+flip*x,y0+w/2*math.copysign(abs(math.cos(t))**.75,math.cos(t)),T+z+h/2*math.copysign(abs(math.sin(t))**.75,math.sin(t)))) for t in[(i+.5)/n*2*math.pi for i in range(n)]] for x,z,w,h in secs]
        for A,B in zip(R,R[1:]):
            for i in range(n): f=b.faces.new([A[i],A[(i+1)%n],B[(i+1)%n],B[i]]); f.smooth=True
        b.faces.new(R[0]); b.faces.new(R[-1])
    def build(s,col):
        O=[]
        for m in s.m:
            if m in("lip","stump","post","wst","orange","steelb","rust","wh2"):
                b=s.m[m]; b.normal_update(); bmesh.ops.bevel(b,geom=[e for e in b.edges if len(e.link_faces)==2 and e.calc_face_angle(0)>.7],offset=.009,segments=1,affect='EDGES',clamp_overlap=True)
        for m,b in s.m.items():
            me=bpy.data.meshes.new(m)
            bmesh.ops.recalc_face_normals(b,faces=b.faces)
            if m in ("roof","soffit") and NAME in ("palmerah","kebayoran","pondokranji"):
                # The baked side of each open sheet faces the waiting area.
                b.normal_update()
                for f in b.faces:
                    if f.normal.z>0 and any(e.is_boundary for e in f.edges): f.normal_flip()
            b.to_mesh(me)
            o=bpy.data.objects.new(m,me)
            me.materials.append(M[m]); col.objects.link(o); O.append(o)
        return O
K=Kit(); S=[]   # S: name boards [text, sub, style, x, y, z, w, h, facing]
con=lambda n,c,**k: mat(n,c,**k).name
ROWS={}; LR=random.Random(NAME+"lamps")
def lamp(x,y,z,l=1.2,along=True,w=.045,m=None):
    q=LR.random(); m=m or ("lamp" if q<.55 else "lampb" if q<.75 else "lampc" if q<.88 else "lampd"); ROWS.setdefault((round(x,2),round(z,2)),[]).append(y%L)
    if NAME=="palmerah":
        # Small suspended downlights under the transfer deck.
        if m=="lampd": m="lampc"
        K.tube(m,(x,y,z-.023),(x,y,z),.144,n=18)
        K.tube("deck",(x,y,z),(x,y,z+.132),.162,.069,16)
        K.tube("deck",(x,y,z+.132),(x,y,4.44),.029,n=8)
        return
    K.box(m,x-(w/2 if along else l/2),x+(w/2 if along else l/2),y-(l/2 if along else w/2),y+(l/2 if along else w/2),z-.03,z); K.box("shade",x-(.09 if along else l/2+.03),x+(.09 if along else l/2+.03),y-(l/2+.03 if along else .09),y+(l/2+.03 if along else .09),z+.001,z+.06)
def track():
    con("ballast",(.20,.17,.14),kind="grit",rough=.95); con("rail",(.16,.10,.07),rough=.5,metal=.6); con("railtop",(.55,.53,.50),rough=.25,metal=1); con("sleeper",(.26,.25,.23)); b=K.bm("ballast"); nx,ny=26,70; g=[[b.verts.new((F+.05+(E-F-.1)*i/nx,L*j/ny,R0-.16+random.uniform(-.045,.045)*(0<j<ny)+(.03 if j in(0,ny) else 0))) for j in range(ny+1)] for i in range(nx+1)]
    [b.faces.new([g[i][j],g[i+1][j],g[i+1][j+1],g[i][j+1]]) for i in range(nx) for j in range(ny)]
    if ISLAND:
        nx=10
        g=[[b.verts.new((THIRD-1.62+3.24*i/nx,L*j/ny,R0-.15+random.uniform(-.036,.036)*(0<j<ny))) for j in range(ny+1)] for i in range(nx+1)]
        for i in range(nx):
            for j in range(ny): b.faces.new([g[i][j],g[i+1][j],g[i+1][j+1],g[i][j+1]])
    for c in TRACKS:
        for s in(-.56,.56): K.box("rail",c+s-.035,c+s+.035,0,L,R0-.12,R0-.012); K.box("railtop",c+s-.03,c+s+.03,0,L,R0-.012,R0+.004)
        for j in range(33): y=(j+.5)*L/33; K.box("sleeper",c-1.0,c+1.0,y-.11,y+.11,R0-.2,R0-.115)
def slab(side,floor,lip,face="wallc",depth=6.,tact="tact",strip=None,tx=.72,tw=.30):
    # one platform: body, lip, edge strip, guiding blocks
    e=E if side>0 else F; f=lambda x: e+side*x; bx=lambda m,a,b,y0,y1,z0,z1: K.box(m,min(f(a),f(b)),max(f(a),f(b)),y0,y1,z0,z1)
    if side<0 and ISLAND:
        depth=ISLAND_W
        bx(face,depth-.38,depth-.14,0,L,R0-.31,T-.12)
        bx(lip,depth-.14,depth,0,L,T-.16,T+.004)
        bx("tact",depth-.84,depth-.53,0,L,T,T+.006)
        bx("whiteEdge",depth-.36,depth-.30,0,L,T,T+.007)
    bx(floor,.02,depth,0,L,T-.12,T); bx(face,.14,.4,0,L,R0-.3,T-.12); bx(lip,0,.14,0,L,T-.16,T+.004)
    if strip: bx(strip,.14,.255,0,L,T,T+.005)
    n=50 if tw>0 else 0
    for j in range(n):
        y=j*L/n; bx(tact,tx,tx+tw,y+.008,y+L/n-.008,T,T+.007)
    return f,bx
def fence(m,x,h=2.0,grid=True,step=.10):
    for y in np.arange(0,L,2.5): K.box(m,x-.035,x+.035,y-.035,y+.035,T,T+h)
    K.box(m,x-.02,x+.02,0,L,T+h-.06,T+h); K.box(m,x-.02,x+.02,0,L,T+.10,T+.15)
    for y in np.arange(0,L,step): K.box(m,x-.008,x+.008,y-.007,y+.007,T+.1,T+h-.03)
    if grid:
        for z in np.arange(T+.35,T+h-.1,.22): K.box(m,x-.008,x+.008,0,L,z-.006,z+.006)
def plant(x,y,z,n=22,h=.75):   # a pot of long arching leaves
    con("leaf2",(.05,.12,.03)); b=K.bm("leaf2"); r=random.Random(int(y*97)+int(x*31))
    for i in range(n):
        a=r.uniform(0,6.283); l=r.uniform(.6,1)*h; lean=r.uniform(.2,.75); w=.018; ca,sa=math.cos(a),math.sin(a); prev=None
        for j in range(5):
            t=j/4; d=lean*l*t*t+.03; q=(x+ca*d,y+sa*d,z+l*t*(1-.35*lean*t)); ww=w*(1-t*.85); c=[b.verts.new((q[0]-sa*ww,q[1]+ca*ww,q[2])),b.verts.new((q[0]+sa*ww,q[1]-ca*ww,q[2]))]
            if prev: b.faces.new([prev[0],prev[1],c[1],c[0]])
            prev=c
def bench(m,x,y,l=1.8,side=1):
    K.box(m,x-.20,x+.20,y,y+l,T+.42,T+.46); [K.box("dark",x-.16,x+.16,y+d-.02,y+d+.02,T,T+.42) for d in(.15,l-.15)]
def bins(x,y): [ (K.box("steelb",x-.18,x+.18,y+d,y+d+.36,T,T+.78),K.box("dark",x-.181,x-.17,y+d+.07,y+d+.29,T+.56,T+.68)) for d in(0,.42)]
def scooter(x,y,d,c,dz=0):   # the parking place is full of these
    global T; t0=T; T+=dz; X=lambda a:x+d*a
    for a in(-.60,.62): K.tube("dark",(X(a),y-.045,T+.26),(X(a),y+.045,T+.26),.26,n=12); K.tube("steelb",(X(a),y-.05,T+.26),(X(a),y+.05,T+.26),.12,n=8)
    K.loft(c,[(-.86,.74,.08,.05),(-.62,.68,.22,.24),(-.25,.62,.28,.36),(-.02,.44,.27,.30),(.16,.33,.25,.13),(.36,.37,.27,.16),(.47,.60,.36,.32),(.46,.90,.28,.16)],y,d,x0=x); K.loft("dark",[(-.80,.83,.12,.05),(-.45,.85,.25,.10),(-.02,.80,.20,.09)],y,d,x0=x); K.loft(c,[(.38,1.00,.14,.10),(.50,1.00,.24,.15),(.57,.96,.12,.08)],y,d,x0=x); K.tube("steelb",(X(.50),y,T+.86),(X(.62),y,T+.26),.028,n=6); K.tube("dark",(X(.36),y-.33,T+1.03),(X(.36),y+.33,T+1.03),.016,n=6)
    for q in(-.26,.26): K.tube("dark",(X(.38),y+q,T+1.03),(X(.36),y+q*1.25,T+1.22),.006,n=4); K.box("steelb",X(.36)-.01,X(.36)+.01,y+q*1.25-.05,y+q*1.25+.05,T+1.20,T+1.27)
    K.box("tail",X(-.86)-.012,X(-.86)+.012,y-.06,y+.06,T+.71,T+.77); K.box("paperw",X(-.90)-.004,X(-.90)+.004,y-.09,y+.09,T+.48,T+.56); T=t0
def street(x,d,dz=-.45,wall=6.,win=True,sod=(6.,),scoot=True):   # what lies behind the fence at midnight
    con("road",(.10,.098,.095),kind="floor"); con("hw",(.42,.38,.31),kind="paint"); con("hw2",(.30,.34,.35),kind="paint"); con("troof",(.20,.075,.045),kind="streak"); con("tail",(.35,.02,.02)); con("scA",(.30,.025,.03),rough=.3); con("scB",(.028,.03,.035),rough=.3); con("scC",(.50,.51,.52),rough=.3); con("scD",(.04,.08,.24),rough=.3); con("paperw",(.60,.61,.60)); con("conc",(.38,.37,.35),kind="streak"); r=random.Random(NAME+str(d)); z=T+dz; f=lambda a:x+d*a; b=lambda m,a,c,y0,y1,z0,z1:K.box(m,min(f(a),f(c)),max(f(a),f(c)),y0,y1,z0,z1)
    b("road",.1,wall+.2,0,L,z-.05,z)
    # The central lower hall faces the road through window grilles. Keep
    # the track access and tree belt unobstructed beyond the canopy.
    if NAME in ("palmerah","kebayoran","pondokranji"):
        b("wallc",wall-.2,wall,0,L,z,z+.74)
        b("soffit",wall-.24,wall+.03,0,L,z+.74,z+.80)
        b("whiteEdge",wall-1.12,wall-1.045,0,L,z,z+.006)
        for y in (1.,6.,11.,16.):
            b("whiteEdge",wall-3.17,wall-3.08,y,y+2.43,z,z+.006)
        if NAME=="palmerah":
            for y in (3.,13.):
                a=wall-.25
                K.tube("conc",(f(a),y,z),(f(a),y,z+4.36),.07,.045,9)
                K.beam("fram",(f(a),y,z+4.21),(f(a-1.2),y,z+4.49),.044)
                b("sod",a-1.41,a-1.11,y-.079,y+.079,z+4.42,z+4.47)
        return
    if scoot: [scooter(f(1.15)+r.uniform(-.09,.09),.42+j*.80+r.uniform(-.05,.05),d*(1 if r.random()<.9 else -1),r.choice(["scA","scB","scB","scC","scD"]),dz) for j in range(25) if r.random()<.86]
    y=0
    while y<L-.1:
        w=min(L-y,r.uniform(3.4,6.4)); w=L-y if L-y-w<2.4 else w; h=r.uniform(2.9,5.6); o=r.uniform(0,.7); m=r.choice(["hw","hw2","hw"]); b(m,wall+o,wall+o+2,y+.04,y+w-.04,z,z+h); b("troof",wall+o-.5,wall+o+2.4,y,y+w,z+h,z+h+.14)
        for q in(.8,w-1.9):
            b("dark",wall+o-.03,wall+o,y+q-.05,y+q+1.05,z+1.0,z+2.15); g="win" if win and r.random()<.22 else "wind" if r.random()<.2 else None
            if g: b(g,wall+o-.035,wall+o-.03,y+q,y+q+.47,z+1.05,z+2.1); b(g,wall+o-.035,wall+o-.03,y+q+.53,y+q+1.,z+1.05,z+2.1)
        b("shut",wall+o-.03,wall+o,y+w*.42,y+w*.42+.95,z,z+2.05); y+=w
    for y in sod: K.tube("conc",(f(wall-1.2),y,z),(f(wall-1.2),y,z+5.6),.09,.065,10); K.tube("steelb",(f(wall-1.2),y,z+5.4),(f(wall-2.3),y,z+5.75),.025,n=6); b("sod",wall-2.75,wall-2.3,y-.08,y+.08,z+5.68,z+5.72); b("steelb",wall-2.8,wall-2.25,y-.11,y+.11,z+5.73,z+5.82)
    for q in(0,.35,.6): K.tube("dark",(f(wall-1.2+q*.3),0,z+5.2-q),(f(wall-1.2+q*.3),L,z+5.2-q),.011,n=4)
def trees(x,n,z=1.2):   # what stands behind, only just seen
    con("leaf",(.045,.075,.022),rough=1); con("bark",(.10,.075,.055)); b=K.bm("leaf"); r=random.Random(5)
    for i in range(n):
        cy,cz,cx=r.uniform(1,L-1),z+r.uniform(0,2.6),x+r.uniform(-.8,.8); K.tube("bark",(cx,cy,T-.5),(cx+.1,cy+.1,cz),.09,.05,7)
        for j in range(230): p=np.array([cx,cy,cz])+np.array([r.gauss(0,.45),r.gauss(0,.75),r.gauss(0,.6)]); d=np.array([r.gauss(0,1) for _ in range(3)]); d/=np.linalg.norm(d); e=np.cross(d,[.3,.2,.9]); s_=r.uniform(.05,.11); v=[b.verts.new(p+d*s_),b.verts.new(p+e*s_*.5),b.verts.new(p-d*s_),b.verts.new(p-e*s_*.5)]; b.faces.new(v)
con("shade",(.75,.76,.76),rough=.5); con("dark",(.03,.03,.032)); con("steelb",(.42,.43,.44),rough=.35,metal=.8); con("wallc",(.36,.35,.33),kind="streak"); con("tact",(.60,.42,.07)); con("lampcold",(1,1,1)); LM={"lamp":((.93,.98,1),44),"lampb":((.84,1,.92),24),"lampc":((1,.92,.78),36),"sod":((1,.50,.15),150),"win":((1,.62,.28),.55),"wind":((.55,.75,1),.22)}; [mat(k,(1,1,1),kind="lamp",e=e,s=v) for k,(e,v) in LM.items()]; con("lampd",(.55,.56,.55))
con("shut",(.42,.43,.44),kind="streak"); track()
con("whiteEdge",(.68,.69,.65),kind="paint")
con("chair",(.57,.065,.018),kind="paint")
con("tilecap",(.285,.272,.24),rough=.53)
con("clad",(.61,.62,.60),rough=.32,metal=.38)
con("enamel",(.35,.375,.40),kind="paint")
con("fram",(.075,.088,.095),metal=.5)
con("glaze",(.045,.075,.093),rough=.19)
con("soffit",(.24,.245,.237),kind="streak")
con("cable",(.045,.045,.05))
if ISLAND:
    # Far bank with an occupied station building across line 3.
    e=THIRD-1.62
    K.box("wallc",e-3.3,e-.09,0,L,R0-.26,T-.11)
    K.box("soffit",e-3.36,e,0,L,T-.11,T)
    K.box("tact",e-.91,e-.59,0,L,T,T+.007)
    K.box("whiteEdge",e-.24,e,0,L,T-.12,T+.003)
    K.box("wallc",e-3.58,e-3.32,0,L,T,3.43)
    K.corr("soffit",e-3.76,3.35,e+.2,3.20)
    for y in (2.1,7.1,12.1,17.1):
        K.box("clad",e-1.92,e-1.74,y-.09,y+.09,T,3.31)
        K.beam("clad",(e-1.83,y,2.37),(e-.4,y,3.16),.08,.11)
        K.box("lampb",e-1.51,e-1.45,y-.59,y+.59,3.12,3.16)
        K.box("fram",e-3.32,e-3.22,y-.95,y+.95,.85,2.22)
        for j in (-1,0,1):
            K.box("win" if int(y+j)%4 else "glaze",e-3.22,e-3.20,y+j*.59-.27,y+j*.59+.27,.95,2.13)
        K.box("fram",e-3.32,e-3.20,y+1.27,y+2.43,T,2.25)
        K.box("enamel",e-3.20,e-3.18,y+1.32,y+2.38,T,2.20)
        K.box("glaze",e-3.18,e-3.16,y+1.45,y+2.25,1.05,2.06)

if NAME=="palmerah":     # blue steel deck, clad piers and orange edge
    con("fl",(.32,.318,.308),rough=.36); con("mar",(.31,.084,.05),kind="paint"); con("navy",(.044,.094,.195),rough=.52); con("deck",(.05,.055,.07)); con("beige",(.40,.34,.27),tile=.30,wall=1); con("col",(.62,.63,.64),rough=.32,metal=.55); con("grey",(.24,.29,.31)); con("lip",(.66,.18,.034),kind="paint"); con("wh",(.6,.585,.57),rough=.55)
    for sd in(1,-1):
        f,bx=slab(sd,"fl","lip",depth=6.4,strip="mar")
        for y in(2.5,7.5,12.5,17.5):
            x=f(2.55)
            for mat_,r,lo,hi in [("tilecap",.45,T,1.05),("steelb",.456,1.05,1.096),("dark",.417,1.096,1.12),("clad",.41,1.12,4.28)]:
                K.box(mat_,x-r,x+r,y-r,y+r,lo,hi)
            for off in (-.411,.411):
                K.box("fram",x-.01,x+.01,y+off-.002,y+off+.002,1.12,4.26)
                K.box("fram",x+off-.002,x+off+.002,y-.008,y+.008,1.12,4.26)
            K.box("navy",x-.51,x+.51,y-.5,y+.5,4.26,4.43)
            S.append(["PALMERAH","","post",x-sd*.47,y,1.95,.30,1.35,-sd])
        # White lower hall with open metal grids above solid window bases.
        for j in range(4):
            y=j*5
            bx("wh",6.16,6.39,y,y+5,T,.74)
            bx("wh",6.16,6.39,y,y+5,2.58,4.25)
            bx("wh",6.12,6.42,y,y+.80,.74,2.58)
            bx("wh",6.12,6.42,y+4.20,y+5,.74,2.58)
            bx("tilecap",6.06,6.40,y+.76,y+4.24,.716,.77)
            for h in (.8,1.64,2.54): bx("enamel",6.16,6.23,y+.8,y+4.20,h,h+.04)
            for m in range(6): bx("enamel",6.16,6.23,y+.8+.67*m,y+.85+.67*m,.77,2.58)
            bx("fram",6.113,6.13,y,y+.014,.74,2.58)
            for h in (1.64,3.29): bx("fram",6.111,6.13,y,y+.8,h,h+.012); bx("fram",6.111,6.13,y+4.20,y+5,h,h+.012)
        bx("grey",6.09,6.16,0,L,T,.13)
        bx("navy",6.01,6.23,0,L,3.64,3.83)
        for y in(1.5,6.5,11.5,16.5): lamp(f(1.35),y+1,3.64); lamp(f(4.79),y+1,3.53)
        for y in (1.92,14.28):
            for j in range(3):
                a=y+j*.528
                bx("chair",5.58,6.,a,a+.497,T+.382,T+.44)
                for u in (a,a+.445): bx("chair",5.58,6.,u,u+.052,T,T+.384)
    for y in np.arange(1.25,L,2.5):   # I beams across everything
        K.box("navy",F-6.4,E+6.4,y-.014,y+.014,3.92,4.40); K.box("navy",F-6.4,E+6.4,y-.11,y+.11,3.90,3.925); K.box("navy",F-6.4,E+6.4,y-.11,y+.11,4.385,4.41)
    for x in(-9,-6.2,-2,2.2,5): K.box("navy",x-.09,x+.09,0,L,4.12,4.40)
    for y in(2.5,12.5): K.beam("steelb",(-6,y,4.02),(1,y+5,4.02),.07)
    K.corr("soffit",E+6.45,4.414,F-6.45,4.414,pitch=.172,amp=.028); K.tube("steelb",(E+1.9,0,3.80),(E+1.9,L,3.80),.04,n=8); K.tube("wh",(E+5.2,0,3.7),(E+5.2,L,3.7),.07,n=10)
    street(E+6.4,1,wall=7.5); street(F-6.4,-1,wall=7.); trees(E+9.4,5,2.2); trees(F-9.2,4,2.2)
elif NAME=="kebayoran":    # white steel trees bending over the platform, grey sheet roof, orange lip, teal railings
    con("fl",(.31,.31,.30),rough=.44); con("lip",(.62,.20,.04)); con("wst",(.66,.66,.64),rough=.49); con("roof",(.34,.35,.36),rough=.5); con("teal",(.025,.20,.17)); con("orange",(.62,.10,.03)); con("wh",(.55,.54,.52),kind="paint"); con("face",(.42,.41,.42),kind="streak")
    for sd in(1,-1):
        f,bx=slab(sd,"fl","lip","face",6.0,tx=.86,tw=.05); bx("tact",.97,1.02,0,L,T,T+.007)
        for y in(2,6,10,14,18):
            x=f(4.1); K.beam("wst",(x,y,T),(x,y,2.5),.20,.16); K.box("wst",x-.16,x+.16,y-.16,y+.16,T,T+.06); P=[(4.1-1.47*t*t,1.87+2.48*t-1.17*t*t) for t in np.linspace(0,1,10)]+[(.2,3.6)]
            for (a0,z0),(a1,z1) in zip(P,P[1:]): K.beam("wst",(f(a0),y,z0),(f(a1),y,z1),.17,.113)
            K.beam("wst",(f(4.1),y,2.35),(f(5.7),y,2.92),.10,.12)
        for a_ in(.5,1.7,2.9,5.2): z=3.72-.03 if a_<1 else (3.52 if a_<2 else 3.26 if a_<3.5 else 2.90); K.beam("wst",(f(a_),0,z),(f(a_),L,z),.06,.09)
        K.corr("roof",f(-.15),3.80,f(3.6),3.16); K.corr("roof",f(3.6),3.16,f(6.44),3.10 if sd>0 else 3.64); bx("wst",-.17,-.12,0,L,3.70,3.90)
        for y in np.arange(1,L,4): lamp(f(1.75),y+1,3.36,1.25); lamp(f(4.7),y+1,2.80,1.25)
        if sd<0:
            for y in (8,18): S.append(["Kebayoran","Palmerah|Pondok Ranji","kai",f(2.),y,2.72,2.,.44,0])
            continue
        x=f(5.85)
        for y in np.arange(0,L,2): bx("teal",5.8,5.9,y,y+.07,T,1.85)
        for y in np.arange(.10,L,.1): bx("teal",5.831,5.869,y-.014,y+.014,T+.11,1.57)
        for z in (.17,1.54,1.71):
            for a in range(0,20,2): bx("teal",5.827,5.873,a,a+2,z,z+.048)
        for y in (3.1,7.3,17.68):
            for d in (.23,.85,1.47):
                # Presence in the bake grounds the separate rail and seat trim.
                bx("chair",4.61,4.89,y+d-.121,y+d+.121,T,.373)
                bx("chair",4.54,4.96,y+d-.21,y+d+.21,.368,.41)
        S.append(["Kebayoran","Palmerah|Pondok Ranji","kai",f(2.0),8,2.72,2.0,.44,0]); S.append(["Kebayoran","Palmerah|Pondok Ranji","kai",f(2.0),18,2.72,2.0,.44,0]); S.append(["Kebayoran","Palmerah|Pondok Ranji","kai",f(5.72),12.2,1.9,2.4,.55,-sd])
    con("ceramic",(.48,.465,.45),rough=.3)
    con("lintel",(.55,.56,.55),kind="paint")
    for y in (1.62,6.62,11.62,16.98):
        K.box("ceramic",E+4.87,E+5.58,y-.416,y+.416,T,1.19)
        K.box("fram",E+4.855,E+5.60,y-.434,y+.434,1.19,1.22)
        K.box("lintel",E+4.92,E+5.53,y-.354,y+.354,1.22,3.06)
    con("wh2",(.53,.52,.49),rough=.61)
    # Stair hall behind the open teal paling. No shoulder-high wall.
    K.box("lintel",E+9.4,E+9.62,0,L,T-.4,4.96)
    K.box("lintel",E+6,E+9.58,0,L,3.12,3.26)
    K.box("lintel",E+5.98,E+9.5,10,18,T-.39,T)
    for j in range(16):
        z=15.9-.285*j
        K.box("wh2",E+5.66,E+8.05,z-.286,z,T,T+.17*(1+j))
    for y in (2,6,10,14,18):
        K.box("fram",E+9.24,E+9.41,y-1.2,y+1.2,.65,2.69)
        for t in (-.75,0,.75): K.box("wh",E+9.22,E+9.24,y+t-.34,y+t+.34,.7,2.61)
    for y in (2,6,10,14,18):
        K.box("ceramic",F-4.46,F-3.74,y-.361,y+.361,T,1.14)
        K.box("lintel",F-4.39,F-3.81,y-.297,y+.297,1.14,3.22)
    street(E+6.1,1,-.3,wall=5.2,scoot=False,sod=(4.,14.))
    trees(E+10.3,5,2.3)
    for j in range(16): K.box("wh2",E+6.9,E+9.1,3+j*.30,3.30+j*.30+.02,T-.3,T-.3+.17*(j+1))   # the stairs up to the bridge behind the bars
    for j in range(0,17,2): K.tube("steelb",(E+6.92,3.1+j*.3,T-.3+.17*j),(E+6.92,3.1+j*.3,T+.75+.17*j),.016,n=6)
    K.tube("steelb",(E+6.92,3.1,T+.75),(E+6.92,7.9,T+.75+.17*16),.026,n=8)
elif NAME=="pondokranji":   # asphalt, orange lip, low sheet roof with a pale blue rim, white service wall and the striped hall behind
    con("tealgate",(.045,.18,.19),rough=.24)
    con("fl",(.106,.104,.101),rough=.75); con("lip",(.66,.17,.04)); con("post",(.34,.365,.37),rough=.49); con("roof",(.16,.165,.17),rough=.55); con("rim",(.42,.55,.62)); con("wh",(.62,.61,.60),kind="paint"); con("door",(.10,.035,.02)); con("glass",(.012,.014,.016),rough=.1); con("sheet",(.40,.41,.43)); con("sheet2",(.22,.23,.25)); con("orange",(.70,.13,.035)); con("face",(.27,.27,.27),kind="streak"); con("grey",(.42,.43,.44),metal=.4)
    for sd in(1,-1):
        f,bx=slab(sd,"fl","lip","face",6.2,tx=.55,tw=.42)
        bx("tact",.245,.37,0,L,T,T+.006)
        for y in(2.5,7.5,12.5,17.5):
            x=f(2.35)
            K.tube("post",(x,y,T),(x,y,3.04),.105,n=16)
            K.tube("grey",(x,y,T),(x,y,.042),.128,n=12)
            for d in (1.51,3.19): K.tube("post",(x,y,2.21),(f(d),y,3.04),.057,n=9)
            K.beam("post",(f(.15),y,3.04),(f(6.1),y,3.10),.08,.14)
        for a_ in(.3,1.3,2.35,3.4,4.5,5.7): K.beam("post",(f(a_),0,3.14),(f(a_),L,3.14),.05,.07)
        K.corr("roof",f(.05),3.20,f(6.2),3.27); bx("rim",0,.05,0,L,3.02,3.36)
        for y in np.arange(.8,L,5): lamp(f(1.2),y+1.4,3.0,1.25); lamp(f(4.2),y+2.6,3.0,1.25)
        S.append(["Pondok Ranji","Kebayoran|Jurangmangu","kai",f(.75),10,2.66,2.1,.46,0]); S.append(["Pondok Ranji","Kebayoran|Jurangmangu","kai",f(5.86),4.7,2.15,2.4,.55,-sd])
        if sd<0:
            # Recessed rendered panels under a low projecting steel eave.
            bx("wh",5.98,6.13,0,L,T,2.34)
            bx("sheet",5.92,6.08,0,L,T,.43)
            bx("rim",5.92,6.09,0,L,2.31,2.42)
            for a in range(0,20,4): bx("sheet",5.9,6.1,a,a+.123,T,2.36)
            bench("steelb",f(5.3),12.2,2.0)
            continue
        w=f(5.95)
        for a,b in ((0,3.04),(5.94,8.2),(10.6,20)): bx("wh",5.95,6.2,a,b,T,3.2)
        for a,b in ((3.04,5.94),(8.2,10.6)): bx("wh",5.95,6.2,a,b,2.22,3.2)
        bx("wh",5.95,9.44,3.04,5.94,T-.2,T)
        bx("wh",5.95,9.44,3.04,5.94,2.55,2.68)
        for a in (3.04,5.88): bx("wh",5.95,9.44,a,a+.07,T,2.63)
        for a in (3.18,4.1,5.04,5.76):
            bx("steelb",6.09,6.97,a,a+.17,T,.87)
            bx("dark",6.10,6.96,a,a+.17,.87,.93)
            bx("tealgate",6.19,6.85,a+.17,a+.2,T+.19,.81)
        for y in(1.2,16.3): K.box("door",min(w,w-sd*.03),max(w,w-sd*.03),y,y+.92,T,T+2.12)
        bx("wh",5.95,8.1,8.2,10.6,T-.13,T)
        bx("wh",8.04,8.14,8.2,10.6,T,2.3)
        bx("glass",7.59,7.96,8.2,10.6,T,.13)
        bx("wh",7.58,7.92,8.2,10.6,.13,.38)
        for a in (8.2,10.56): bx("wh",5.95,8.08,a,a+.04,T,2.32)
        [K.box("dark",min(w,w-sd*.05),max(w,w-sd*.05),y-.03,y+.03,T,T+2.25) for y in(8.2,9.4,10.6)]
        bins(f(5.6),6.9); bench("steelb",f(5.3),12.2,2.0)
        for y in np.arange(13.5,16.8,.14): K.tube("grey",(f(3.6),y,T),(f(3.6),y,T+.95),.012,n=6)
        [K.tube("grey",(f(3.6),13.5,z),(f(3.6),16.8,z),.025,n=8) for z in(T+.5,T+.95)]
    for j in range(40): K.box("orange" if j%10 in(0,1) else ("sheet" if j%4<2 else "sheet2"),E+7.0+.03*(j%2),E+7.3,j*.5,j*.5+.5,3.3,8.2)
    street(F-6.4,-1,-.5,wall=8.,scoot=False,sod=(9.,)); trees(F-8.2,7,1.9); trees(E+8.5,5,1.95)
    for sd in(1,):
        w=(E if sd>0 else F)+sd*5.95; K.box("steelb",min(w,w-sd*.34),max(w,w-sd*.34),17.9,18.75,2.15,2.75); K.tube("dark",(w-sd*.345,18.2,2.45),(w-sd*.35,18.2,2.45),.22,n=18); K.tube("cable",(w-sd*.05,17.9,2.2),(w-sd*.05,17.9,T),.014,n=6)
        for y in(7.9,11.2): x=(E if sd>0 else F)+sd*5.5; con("pot",(.10,.10,.11)); K.tube("pot",(x,y,T),(x,y,T+.45),.17,.24,18); plant(x,y,T+.45)
elif NAME=="jurangmangu":   # brown-grey asphalt, pale guiding strip, pipes on concrete stumps with slanting struts, dark roof, shut kiosks
    con("fl",(.135,.120,.108),kind="floor"); con("lip",(.52,.24,.10)); con("ytact",(.62,.52,.24)); con("stump",(.40,.39,.36),kind="streak"); con("pipe",(.56,.60,.62),kind="streak"); con("roof",(.10,.095,.092),rough=.6); con("rim",(.50,.52,.54)); con("face",(.24,.25,.29),kind="streak"); con("shut",(.42,.43,.44),kind="streak"); con("blue",(.03,.17,.36)); con("red",(.45,.03,.03)); con("wh",(.60,.60,.58),kind="paint"); con("pot",(.06,.055,.05)); con("post2",(.62,.60,.50))
    for sd in(1,-1):
        f,bx=slab(sd,"fl","lip","face",5.8,"ytact",tx=.78,tw=.40)
        for y in(1.8,6.8,11.8,16.8):
            x=f(3.3); K.box("stump",x-.22,x+.22,y-.22,y+.22,T,T+.92); K.tube("pipe",(x,y,T+.9),(x,y,3.35),.085); K.tube("pipe",(x,y,T+1.7),(f(1.1),y,3.28),.045,n=10); K.tube("pipe",(x,y,T+1.7),(f(5.3),y,3.12),.045,n=10); K.beam("pipe",(f(-.1),y,3.45),(f(5.8),y,3.10),.07,.12); K.box("steelb",x-.16,x+.16,y+.10,y+.26,T+1.95,T+2.45)
        for a_ in(.3,1.5,2.7,4.,5.4): z=3.52-.06*a_; K.beam("pipe",(f(a_),0,z),(f(a_),L,z),.05,.08)
        K.corr("roof",f(-.2),3.60,f(5.9),3.22); bx("rim",-.24,-.19,0,L,3.42,3.74)
        for y in np.arange(.5,L,5): lamp(f(2.0),y+1.6,3.26,1.25); lamp(f(4.6),y+1.6,3.08,1.25)
        S.append(["Jurangmangu","Pondok Ranji|Sudimara","kai",f(1.1),4.4,2.70,2.1,.46,0]); S.append(["2","Serpong, Maja|Parung Panjang|Rangkasbitung","peron" if sd>0 else "none",f(1.9),14.4,2.66,2.0,.62,0]); S.append(["Jurangmangu","Pondok Ranji|Sudimara","kai",f(5.55),9.6,2.0,2.4,.55,-sd])
        if sd<0:
            bx("wh",5.62,5.85,0,L,T,3.2)
            for i,y in enumerate((.6,3.3,12.0,14.7)):
                w=f(5.60); q=lambda m,o,y0,y1,z0,z1: K.box(m,min(w,w-sd*o),max(w,w-sd*o),y0,y1,z0,z1); q("shut",.05,y,y+2.4,T,T+2.15); [q("dark",.056,y,y+2.4,T+z,T+z+.012) for z in np.arange(.12,2.1,.12)]; q("enamel",.15,y,y+2.4,T+2.18,T+2.40)
        for y in(6.0,18.6): (K.tube("pot",(f(4.7),y,T),(f(4.7),y,T+.42),.17,.23),plant(f(4.7),y,T+.40))
        bench("steelb",f(4.9),7.2,2.2)
    trees(E+7.75,5,1.35); street(E+6.0,1,-.4,wall=6.); street(F-6.0,-1,-.4,wall=6.)
else:   # sudimara: old concrete, rust-red posts with brackets, teal grid fence, dry plants in pots
    con("fl",(.20,.195,.185),kind="floor"); con("lip",(.36,.33,.24),kind="streak"); con("otact",(.56,.27,.09)); con("rust",(.36,.105,.045),kind="streak"); con("roof",(.13,.125,.12),rough=.6); con("rim",(.50,.44,.30),kind="streak"); con("teal",(.06,.30,.36)); con("face",(.27,.265,.25),kind="streak"); con("wh",(.56,.55,.52),kind="paint"); con("pot",(.10,.10,.11)); con("twig",(.13,.055,.025)); con("cream",(.55,.50,.38),kind="paint"); con("white",(.62,.62,.60))
    for sd in(1,-1):
        f,bx=slab(sd,"fl","lip","face",5.6,"white",tx=.66,tw=.0)
        bx("tact",.68,1.04,0,L,T,T+.008)
        bx("tact",.39,.465,0,L,T,T+.006)
        if sd<0:
            for y in (2,6,10,14,18):
                bx("whiteEdge",3.05,3.35,y-.15,y+.15,T,3.15)
                bx("fram",3.01,3.39,y-.19,y+.19,T,.17)
                for d in (.3,6.04):
                    K.beam("whiteEdge",(f(3.2),y,2.2),(f(d),y,3.44),.14,.17)
                    K.beam("whiteEdge",(f(3.2),y,3.1),(f(d),y,3.49),.16,.13)
                lamp(f(1.52),y,3.18,1.2)
                lamp(f(4.94),y,3.18,1.2)
            for d in (.12,1.6,3.2,4.8,6.3):
                h=3.15+.144*abs(d-3.2)
                bx("enamel",d-.037,d+.037,0,L,h,h+.068)
            K.corr("soffit",f(-.04),3.7,f(3.2),3.24)
            K.corr("soffit",f(3.2),3.24,f(6.47),3.7)
            for y in (8,18): S.append(["Sudimara","Jurangmangu|Rawa Buntu","kai",f(1.0),y,2.62,2.1,.46,0])
            continue
        con("sand",(.50,.40,.22),kind="streak"); bx("sand",.14,.30,0,L,T,T+.004)
        for y in(2,6,10,14,18):
            x=f(2.9); K.box("rust",x-.09,x+.09,y-.09,y+.09,T,3.0); K.box("wh",x-.14,x+.14,y-.14,y+.14,T,T+.35)
            for a_ in(1.75,4.05): K.beam("rust",(x,y,2.25),(f(a_),y,2.94),.07,.09)
            K.beam("rust",(f(.1),y,3.04),(f(5.6),y,3.22),.08,.13)
        for a_ in(.4,1.6,2.9,4.2,5.4): K.beam("rust",(f(a_),0,3.14+.033*a_),(f(a_),L,3.14+.033*a_),.05,.07)
        K.corr("roof",f(-.1),3.20,f(5.7),3.40,pitch=.20); bx("rim",-.14,-.10,0,L,3.04,3.40)
        for y in np.arange(.5,L,5): lamp(f(1.6),y+1.6,3.04,1.2)
        lamp(f(4.4),12,3.12,1.2)
        S.append(["Sudimara","Jurangmangu|Rawa Buntu","kai",f(1.0),8,2.62,2.1,.46,0]); S.append(["Sudimara","Jurangmangu|Rawa Buntu","kai",f(1.0),18,2.62,2.1,.46,0])
        fence("teal",f(5.45),2.1,True,.11)
        for y in(4.1,12.2,16.1):
            x=f(4.75); K.tube("pot",(x,y,T),(x,y,T+.62),.20,.27,18); r=random.Random(int(y*10)); 
            for i in range(26): an=r.uniform(0,6.28); h=r.uniform(.5,1.); K.beam("twig",(x,y,T+.6),(x+math.cos(an)*.34*h,y+math.sin(an)*.34*h,T+.6+h*.8),.010)
        bench("rust",f(4.8),8.6,2.6)
    street(E+5.7,1,-.5,wall=7.,scoot=False); trees(E+8.2,8,1.7)
for sd in(1,-1):
    e=E if sd>0 else F; S.append(["KA 1804","RANGKASBITUNG  "+{"palmerah":"23.36","kebayoran":"23.42","pondokranji":"23.50","jurangmangu":"23.53","sudimara":"23.57"}[NAME],"led",e+sd*(1.9 if NAME!="palmerah" else 1.35),{"palmerah":10.1,"kebayoran":4.0,"pondokranji":15.0,"jurangmangu":9.4,"sudimara":13.0}[NAME],{"palmerah":3.2}.get(NAME,2.58),1.5,.26,0])
# wires, clips and sleepers of the line itself
for c in TRACKS:
    if NAME!="palmerah": K.tube("cable",(c,0,4.35),(c,L,4.35),.008,n=4); K.tube("cable",(c,0,5.2),(c,L,5.2),.008,n=4)
    for j in range(33):
        y=(j+.5)*L/33
        for q in(-.56,.56):
            for o in(-.075,.075): K.box("rail",c+q+o-.025,c+q+o+.025,y-.05,y+.05,R0-.115,R0-.075)
# what every platform collects over the years: notices, pipes, cable trays, a camera, a litter bin
con("paperw",(.60,.61,.60)); con("paperb",(.05,.13,.33)); con("papery",(.58,.44,.10)); con("cable",(.045,.045,.05)); r_=random.Random(NAME+"x")
WALL={"kebayoran":None,"pondokranji":5.95,"jurangmangu":5.62,"sudimara":5.35}.get(NAME)
for sd in(1,-1):
    e=E if sd>0 else F
    if WALL and ((NAME=="jurangmangu" and sd<0) or (NAME=="pondokranji" and sd>0)):
        w=e+sd*WALL; ys={"pondokranji":(2.7,3.9,14.6),"jurangmangu":(6.4,8.3,11.0,18.2),"sudimara":(5.0,9.3,14.3,18.4)}[NAME]
        for y in ys:
            m=r_.choice(["paperw","paperb","papery","paperw"]); h=r_.uniform(.5,.9); K.box("dark",min(w,w-sd*.02),max(w,w-sd*.02),y-.03,y+h*.7+.03,T+1.05-.03,T+1.05+h+.03); K.box(m,min(w,w-sd*.026),max(w,w-sd*.026),y,y+h*.7,T+1.05,T+1.05+h)
            for j in range(5): K.box("dark" if m!="paperb" else "paperw",min(w,w-sd*.028),max(w,w-sd*.028),y+.05,y+.05+(h*.7-.1)*r_.uniform(.4,1),T+1.05+h*(.86-j*.14),T+1.05+h*(.86-j*.14)+.018)
        K.tube("cable",(w-sd*.03,0,2.72),(w-sd*.03,L,2.72),.018,n=6); K.tube("steelb",(w-sd*.05,0,2.60),(w-sd*.05,L,2.60),.028,n=8); y=r_.uniform(5,8); K.tube("cable",(w-sd*.03,y,2.72),(w-sd*.03,y,T+1.4),.012,n=6); K.box("steelb",min(w,w-sd*.11),max(w,w-sd*.11),y-.14,y+.14,T+1.1,T+1.5)
    c=e+sd*2.0; K.tube("steelb",(c,16.2,3.3),(c,16.2,2.95),.016,n=8); K.beam("shade",(c,16.12,2.93),(c,16.42,2.86),.08)
    b=e+sd*4.35; K.tube("cable",(b,10.9,T),(b,10.9,T+.72),.17,.20,16)
    for i in range(7): q_=(e+sd*r_.uniform(1.2,4.6),r_.uniform(0,L)); s1=r_.uniform(.03,.07); K.box("paperw" if i%3 else "papery",q_[0],q_[0]+s1,q_[1],q_[1]+s1*1.5,T,T+.006)
col=bpy.data.collections.new("st"); sc.collection.children.link(col); O=K.build(col)
# the floors are kept apart: they mirror what stands on them
fl=[o for o in O if o.name=="fl"][0]; bm=bmesh.new(); bm.from_mesh(fl.data); up=[f for f in bm.faces if f.normal.z>.9]; keep=bm.copy(); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.normal.z<=.9],context='FACES'); keep.faces.ensure_lookup_table(); bmesh.ops.delete(keep,geom=[f for f in keep.faces if f.normal.z>.9],context='FACES'); bm.to_mesh(fl.data); fl.name="floor"; me=bpy.data.meshes.new("flb"); keep.to_mesh(me); me.materials.append(M["fl"]); o=bpy.data.objects.new("flb",me); col.objects.link(o); O.append(o)
lamps=[o for o in O if o.name in LM]; rest=[o for o in O if o.name not in LM]
KIND={"ceramic":10,"lintel":4,"tilecap":4,"clad":8,"soffit":5,"enamel":5,"glaze":9,"fram":5,"fl":{"palmerah":2,"kebayoran":1,"pondokranji":3,"jurangmangu":3,"sudimara":1}[NAME],"lip":1,"sand":1,"mar":2,"stump":1,"tact":7,"ytact":7,"otact":7,"white":7,"wallc":4,"face":4,"wh":4,"cream":4,"hw":4,"hw2":4,"beige":4,"ballast":6,"sleeper":1,"road":3,"roof":5,"deck":5,"rust":5,"wst":5,"post":5,"pipe":5,"shut":5,"navy":5,"teal":5,"grey":5,"col":8,"steelb":8,"conc":1,"wh2":1,"rim":5}
for k in(-1,1):   # the same platform goes on in both directions
    e=bpy.data.objects.new(f"n{k}",None); e.instance_type='COLLECTION'; e.instance_collection=col; e.location=(0,k*L,0); sc.collection.objects.link(e)
w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True; w.node_tree.nodes["Background"].inputs[0].default_value=(1,.55,.28,1); w.node_tree.nodes["Background"].inputs[1].default_value=.0045
# Large, off-axis sources outside the platform establish warm and cool bounce.
# These lights only participate in the offline diffuse pass.
def bounce(label,p,aim,size,power,kelvin):
    from mathutils import Vector as V
    data=bpy.data.lights.new(label,"AREA"); data.shape="RECTANGLE"
    data.size,data.size_y=size; data.energy=power; data.color=kelvin
    ob=bpy.data.objects.new(label,data); sc.collection.objects.link(ob)
    ob.location=p; ob.rotation_euler=(V(aim)-V(p)).to_track_quat('-Z','Y').to_euler()
for k in (-1,0,1):
    y=L*k
    for side,edge in ((1,E),(-1,F)):
        depth=7.16 if not(ISLAND and side<0) else 9.2
        if NAME in ("palmerah","kebayoran","pondokranji"):
            for yp in (3.5,13.5):
                bounce("underdeck",(edge+side*2.9,yp+y,2.34),(edge+side*2.9,yp+y,3.9),(3.1,5.38),14,(.76,.88,1.))
        if NAME=="kebayoran" and side>0:
            for yp in (4,10,16):
                bounce("stairs",(edge+7.45,yp+y,3.02),(edge+8.3,yp+y,1.03),(1.47,.34),48,(1.,.83,.61))
            bounce("landing",(edge+6.8,14+y,2.85),(edge+4.97,14+y,.78),(1.51,.47),31,(1.,.845,.69))
        if NAME=="pondokranji" and side>0:
            for yp in (4.42,9.4): bounce("office",(edge+6.87,yp+y,2.15),(edge+7.91,yp+y,.85),(1.,.34),27,(.69,.91,1.))
        if NAME=="palmerah":
            for yp in (2.5,7.5,12.5,17.5):
                bounce("pendant",(edge+side*4.8,yp+y,3.46),(edge+side*6.16,yp+y,1.94),(.39,.39),18,(1.,.932,.85))
                bounce("platform",(edge+side*1.35,yp+y,3.58),(edge+side*1.9,yp+y,.025),(.42,.42),24,(1.,.987,.937))
        bounce("street",(edge+side*depth,5.2+y,2.58),(edge+side*1.85,7+y,.56),(3.36,1.72),34 if NAME!="palmerah" else 39,(1.,.49,.22))
        bounce("night",(edge+side*depth,15+y,2.78),(edge+side*1.66,14+y,.94),(3.7,2.3),39,(.43,.70,1.))
        bounce("train",(edge-side*.55,11+y,1.82),(edge+side*3.7,11+y,.12),(14.5,.78),15,(.68,.79,.85))
sc.cycles.max_bounces=6; sc.cycles.diffuse_bounces=5; sc.cycles.use_denoising=True
import os; os.makedirs(OUT,exist_ok=True)
if PREV:
    c=bpy.data.objects.new("c",bpy.data.cameras.new("c")); sc.collection.objects.link(c); sc.camera=c; c.data.angle=math.radians(58); sc.render.resolution_x,sc.render.resolution_y=900,560; sc.cycles.samples=48; sc.view_settings.view_transform='AgX'; sc.view_settings.exposure=.3
    for i,(p,r) in enumerate((((-.4,9,1.55),(86,0,-68)),((.3,9,1.55),(86,0,72)))): c.location=p; c.rotation_euler=[math.radians(q) for q in r]; sc.render.filepath=f"{OUT}/{NAME}_{i}.png"; bpy.ops.render.render(write_still=True)
    print("KRL preview",NAME,sum(len(o.data.polygons) for o in O)); sys.exit()
RES=int(os.environ.get("RES",2048)); SPP=int(os.environ.get("SPP",160)); bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in rest]; bpy.context.view_layer.objects.active=rest[0]; bpy.ops.object.join(); o=bpy.context.view_layer.objects.active; o.name="rest"; me=o.data; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.1,island_margin=0,area_weight=.2,scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
# more picture for what is near the window, less for what is far, dark or thin
n=len(me.loops); uv=np.empty(n*2,'f'); me.uv_layers.active.data.foreach_get("uv",uv); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT'); me.uv_layers.active.data.foreach_get("uv",uv); uv=uv.reshape(-1,2); ls=np.empty(len(me.polygons),'i'); me.polygons.foreach_get("loop_start",ls); lt=np.empty(len(me.polygons),'i'); me.polygons.foreach_get("loop_total",lt); mi=np.empty(len(me.polygons),'i'); me.polygons.foreach_get("material_index",mi); names=[m.name for m in me.materials]; ce=np.empty(len(me.polygons)*3,'f'); me.polygons.foreach_get("center",ce); ce=ce.reshape(-1,3); nr=np.empty(len(me.polygons)*3,'f'); me.polygons.foreach_get("normal",nr); nr=nr.reshape(-1,3)
sc_=np.where(ce[:,0]>1.4,1.,np.where(ce[:,0]<-5.5,.62,.42))*np.where((nr[:,2]>.9)&(np.abs(ce[:,2]-T)<.02),1.25,1.); sc_*=np.where(np.isin(mi,[names.index(x) for x in("leaf","leaf2","bark","ballast","dark","shade","deck","hw","hw2","troof","road","scA","scB","scC","scD","tail","cable","rail","railtop","conc","shut") if x in names]),.35,1.); sc_*=np.where((nr[:,2]>.9)&(ce[:,2]>2.5)|(nr[:,2]<-.9)&(ce[:,2]<T-.05),.12,1.); sc_*=np.where(np.isin(mi,[names.index(x) for x in("twig","grey","teal") if x in names]),.55,1.)
f=np.repeat(sc_,lt); uv=uv*f[:,None]; me.uv_layers.active.data.foreach_set("uv",uv.ravel()); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=.00091); bpy.ops.object.mode_set(mode='OBJECT')
img=bpy.data.images.new("b",RES,RES,float_buffer=True,alpha=False)
for m in me.materials: t=m.node_tree.nodes.new("ShaderNodeTexImage"); t.image=img; m.node_tree.nodes.active=t
def grab(): q=np.empty(RES*RES*4,'f'); img.pixels.foreach_get(q); return q.reshape(RES,RES,4)[...,:3].copy()
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; sc.cycles.use_denoising=False
for m in me.materials: m.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value=0   # no mirrors in a baked picture
sc.cycles.samples=SPP; bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=3,use_clear=True); np.save(f"{OUT}/st_{NAME}.npy",grab()); sc.cycles.samples=12; bpy.ops.object.bake(type='DIFFUSE',pass_filter={'COLOR'},margin=3,use_clear=True); np.save(f"{OUT}/st_{NAME}_alb.npy",grab())
lpack=[]
def dump(o,tag,sel=None,colf=None):
    me=o.data; me.calc_loop_triangles(); n=len(me.loop_triangles); g=lambda a,m,t,c=1:(lambda q:(m.foreach_get(a,q),q)[1])(np.empty(len(m)*c,t)); li=g("loops",me.loop_triangles,'i',3); pi=g("polygon_index",me.loop_triangles,'i'); mi=g("material_index",me.polygons,'i'); vi=g("vertex_index",me.loops,'i'); co=g("co",me.vertices,'f',3).reshape(-1,3); q=np.zeros(len(me.loops)*2,'f')
    if me.uv_layers: me.uv_layers.active.data.foreach_get("uv",q)
    q=q.reshape(-1,2); C=np.array([colf(m.name.split(".")[0]) for m in me.materials],'f')[mi[pi]]
    if tag.startswith("rest"):
        # Classify entire polygons before vertex welding. This keeps beams
        # intact where the occupied hall gives way to its open extension.
        coord=np.array([tuple(p.center) for p in me.polygons])[pi]
        d=np.abs(coord[:,0]+2)-3.62; height=coord[:,2]
        materials=np.array([m.name.split(".")[0] for m in me.materials])[mi[pi]]
        if NAME=="palmerah":
            core=(d<6.78)&(height>.022)&~np.isin(materials,["leaf","bark","conc","road"])
            C[core,1]=1
        if NAME=="kebayoran":
            core=np.isin(materials,["ceramic","lintel"])|((coord[:,0]>0)&(np.isin(materials,["wh","fram"])|((d>6.8)&(d<9.5)&(materials=="steelb"))))
            C[(materials=="wh2")|((coord[:,0]>0)&(d>6.8)&(d<9.5)&(materials=="steelb")),2]=1
            # Keep the opening onto the main staircase in the hall alone.
            C[core,1]=1
            opening=(materials=="teal")&(coord[:,1]>10.09)&(coord[:,1]<17.97)
            C[opening,1]=.25
        if NAME=="pondokranji":
            core=(coord[:,0]>0)&(d>3.53)&(height>-.04)&((height<2.9)|(d>5.92))&~np.isin(materials,["fl","face","rim","roof","post","bark","leaf","lampd","shade"])
            C[core,1]=1
    C=np.repeat(C,3,0); keep=np.ones(n,bool) if sel is None else sel(pi,mi,me); keep=np.repeat(keep,3); p=co[vi[li]]; V=np.concatenate([p[:,0:1],p[:,2:3],-p[:,1:2],q[li],C],1).astype('f')[keep]; U,I=np.unique(np.round(V,5),axis=0,return_inverse=True); U.astype('f').tofile(f"{OUT}/{NAME}_{tag}.v"); I.ravel().astype('u4').tofile(f"{OUT}/{NAME}_{tag}.i"); return [len(U),len(I)]
cen=lambda me:np.array([(p.center[2],p.normal[2]) for p in me.polygons])
def isfl(pi,mi,me): q=cen(me); nm=np.array([m.name=="fl" for m in me.materials]); f=nm[mi]&(q[:,1]>.9); return f[pi]
sx=lambda me:np.array([p.center[0] for p in me.polygons])
kc=lambda n:(KIND.get(n,0)/10,0,0)
bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in lamps]; bpy.context.view_layer.objects.active=lamps[0]; bpy.ops.object.join(); la=bpy.context.view_layer.objects.active
lc=lambda n:tuple(min(1,c*LM[n][1]/60) for c in LM[n][0]) if n!="sod" else (1.,.42,.10)
rows=[[x,z,-ys[0],L/len(ys)] for (x,z),ys in ROWS.items()]
json.dump(dict(rest0=dump(o,"rest0",lambda p,m,me:~isfl(p,m,me)&(sx(me)[p]>=-2),kc),rest1=dump(o,"rest1",lambda p,m,me:~isfl(p,m,me)&(sx(me)[p]<-2),kc),floor0=dump(o,"floor0",lambda p,m,me:isfl(p,m,me)&(sx(me)[p]>=-2),kc),floor1=dump(o,"floor1",lambda p,m,me:isfl(p,m,me)&(sx(me)[p]<-2),kc),lamp=dump(la,"lamp",None,lc),rows=rows,signs=[[*s[:3],round(s[3],3),round(s[5],3),round(-s[4],3),s[6],s[7],s[8]] for s in S if s[2]!="none"]),open(f"{OUT}/{NAME}.json","w")); print("KRL station",NAME,len(me.polygons),rows)
