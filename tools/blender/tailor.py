"""Proper shirt collars cut from each shirt's own neckline, and torsos that stay behind the arms.
as a tool: blender -b low/<id>.blend -P tailor.py -- <S> <id> <out.blend>      as a module: used by uniform.py"""
import bpy,bmesh,sys,os,re,math,numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree
def tree(p): t=KDTree(len(p)); [t.insert(q,i) for i,q in enumerate(p)]; t.balance(); return t
def neckline(S,pid):
    """the detailed shirt still knows which three rows of cloth were its collar"""
    with bpy.data.libraries.load(f"{S}/cast2/{pid}.blend") as (s,d): d.objects=["shirt"]
    o=d.objects[0]; bm=bmesh.new(); bm.from_mesh(o.data); seen=set(); best=None
    for v in bm.verts:
        if not v.is_boundary or v in seen: continue
        st=[v]; seen.add(v); c=[]
        while st:
            q=st.pop(); c.append(q)
            for e in q.link_edges:
                w=e.other_vert(q)
                if e.is_boundary and w not in seen: seen.add(w); st.append(w)
        p=np.array([x.co for x in c]); z=p[:,2].mean()
        if len(c)>90 and np.ptp(p[:,0])<.30 and (best is None or z>best[0]): best=(z,c)
    ring=set(best[1]); lay=[set(ring)]
    for _ in range(3): n={e.other_vert(v) for v in lay[-1] for e in v.link_edges}-ring; ring|=n; lay.append(n)
    col=np.array([v.co for q in lay[:3] for v in q]); base=np.array([v.co for v in lay[3]]); rest=np.array([v.co for v in bm.verts if v not in ring or v in lay[3]]); bm.free(); bpy.data.objects.remove(o); return base,col,rest
def strip(bm,ok,base,col,rest):
    c=base.mean(0); rest=rest[np.linalg.norm(rest-c,axis=1)<.30]; tc,tr=tree(col),tree(rest); k=[]
    for f in bm.faces:
        if not ok(f): continue
        p=f.calc_center_median()
        if (p-Vector(c)).length<.2 and tc.find(p)[2]<tr.find(p)[2]*1.5: k.append(f)
    bmesh.ops.delete(bm,geom=k,context='FACES')
    near=lambda f: ok(f) and (f.calc_center_median()-Vector(c)).length<.16
    for _ in range(3):   # leftover thorns: triangles hanging on by one edge
        t=[f for f in bm.faces if near(f) and sum(len(e.link_faces)<2 for e in f.edges)>=2]; bmesh.ops.delete(bm,geom=t,context='FACES'); k+=t
    return len(k)
def lifter(co,faces):
    bv=BVHTree.FromPolygons([tuple(x) for x in co],faces)
    def lift(p,lo,hi=None):
        for _ in range(3):
            l,nn,_,_=bv.find_nearest(Vector(p))
            if l is None: return np.array(p)
            s=Vector(p)-l; sd=s.dot(nn)
            if sd<lo and s.length<.05: p=np.array(l+nn*lo)
            elif hi and sd>hi: p=np.array(p)+(np.array(l+nn*hi)-np.array(p))*.75
        return np.array(p)
    return bv,lift
def collar(base,lift,th0=6,tip=21,ext=.046,back=.014,stand=.030,front=.022,NS=26):
    """stand + folded leaf with straight front edges and real points; rows run along the neck"""
    c=base.mean(0); u=np.linalg.svd(base-c)[2][2]; u*=np.sign(u[2]); f=np.array([0,-1.,0]); f-=u*(f@u); f/=np.linalg.norm(f); l=np.cross(f,u); l*=np.sign(l[0]); q=base-c; az=np.arctan2(q@l,q@f); r=np.hypot(q@l,q@f); h=q@u; G=np.linspace(-math.pi,math.pi,73)
    def fit(v): w=np.exp(-(np.angle(np.exp(1j*(G[:,None]-az[None])))/.16)**2); return (w*v).sum(1)/w.sum(1).clip(1e-9)
    R_,H_=fit(r),fit(h); at=lambda t,dr,dh: c+(f*math.cos(t)+l*math.sin(t))*(np.interp(t,G,R_)+dr)+u*(np.interp(t,G,H_)+dh); rows=[]
    for i in range(-NS,NS+1):
        s=1-abs(i)/NS; sg=1 if i>=0 else -1; s=s**1.25; a=th0+(180-th0)*s; b=tip+(180-tip)*s; ra,rb=[math.radians(x)*sg for x in(a,b)]
        hs=np.interp(a,(0,45,100,180),(front,front+(stand-front)*.6,stand,stand*1.05)); ex=np.interp(b,(tip,tip+16,tip+45,180),(ext,ext*.72,back*1.25,back)); F=at(ra,-.003,hs); O=lift(at(rb,.013+ex*.8,-ex*.85),.0045,.0065); rad=(f*math.cos((ra+rb)/2)+l*math.sin((ra+rb)/2)); row=[at(ra,.001,-.003),at(ra,-.001,hs*.55),F]
        for t in(.10,.28,.48,.68,.85,1.): p=F*(1-t)+O*t+rad*(.0065*math.sin(math.pi*min(1,t*1.25+.12)) if t<.8 else 0)+u*(.0025*math.sin(math.pi*t)); row.append(lift(p,.0035) if t>.45 else p)
        rows.append(row)
    P=np.array(rows); P[1:-1]=.6*P[1:-1]+.2*(P[:-2]+P[2:]); P[:,-1]=[lift(p,.0045) for p in P[:,-1]]; return P,u,c
def density(me,kind,want="shirt"):
    q=np.empty(len(me.loops)*2,'f'); me.uv_layers["Bake"].data.foreach_get("uv",q); q=q.reshape(-1,2); a=b=0.
    for p in me.polygons:
        if kind[p.index]==want: u=q[p.loop_start:p.loop_start+p.loop_total]; v=np.roll(u,-1,0); a+=abs((u[:,0]*v[:,1]-v[:,0]*u[:,1]).sum())/2; b+=p.area
    return math.sqrt(a/b)
PARTS=[]
def grid(nm,P,m,den,cen,scale=1.,thick=0.):
    P=np.asarray(P); r,c,_=P.shape; mm=bpy.data.meshes.new(nm); mm.from_pydata([tuple(x) for x in P.reshape(-1,3)],[],[(i*c+j,i*c+j+1,(i+1)*c+j+1,(i+1)*c+j) for i in range(r-1) for j in range(c-1)]); mm.materials.append(m); x=bpy.data.objects.new(nm,mm); bpy.context.scene.collection.objects.link(x)
    U=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=2).mean(1))]; V=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=1),axis=2).mean(0))]
    for lay in("DiffuseUV","Bake"):
        u=mm.uv_layers.new(name=lay)
        for lp in mm.loops: i,j=divmod(lp.vertex_index,c); u.data[lp.index].uv=(U[i]*den*scale+3+len(PARTS)*3,V[j]*den*scale)
    bpy.ops.object.select_all(action='DESELECT'); x.select_set(True); bpy.context.view_layer.objects.active=x; mm.update()
    if thick:   # the outer side of the leaf is the one that shows
        k=[p for p in mm.polygons if p.vertices[0]%c>=4]
        if np.mean([p.normal.dot(p.center-Vector(cen)) for p in k])<0: mm.flip_normals()
        s=x.modifiers.new("s",'SOLIDIFY'); s.thickness=thick; s.offset=1; bpy.ops.object.modifier_apply(modifier="s")
    elif np.mean([p.normal.dot(Vector((p.center.x-cen[0],p.center.y-cen[1],.02))) for p in mm.polygons])<0: mm.flip_normals()
    mm.polygons.foreach_set("use_smooth",np.ones(len(mm.polygons),bool)); PARTS.append(x); return x
def join(o):
    bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in PARTS+[o]]; bpy.context.view_layer.objects.active=o; bpy.ops.object.join(); me=o.data; me.uv_layers.active=me.uv_layers["Bake"]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=.0035); bpy.ops.object.mode_set(mode='OBJECT')
def bones(S,pid):
    rg=np.load(f"{S}/rig/{pid}.npz"); d=float(re.search(r"drop (-?[\d.]+)",open(f"{S}/cast2/{pid}.log").read()).group(1)); return {str(x):(rg["j"][a] if rg["j"][a].shape==(3,) else rg["j"][a][:3,3])-np.array([0,0,d]) for a,x in enumerate(rg["names"])}
def tuck(co,sv,E,J,cap=.05):
    W0=np.unique(np.round(co*20000).astype('i8'),axis=0,return_inverse=True)[1].ravel(); k=W0.max()+1; ins=np.zeros(len(co),bool); ins[sv]=1; e=E[ins[E].all(1)]; A,B=W0[e[:,0]],W0[e[:,1]]; deg=np.bincount(np.r_[A,B],minlength=k); wp=np.zeros((k,3)); wp[W0]=co; zc=J["upperarm_l"][2]-.166; par=np.arange(k)
    def fd(x):
        while par[x]!=x: par[x]=par[par[x]]; x=par[x]
        return x
    for a,b in zip(A,B):
        if wp[a,2]<zc and wp[b,2]<zc: par[fd(a)]=fd(b)
    S0=np.unique(W0[sv]); comp={}; [comp.setdefault(fd(q),[]).append(q) for q in S0 if wp[q,2]<zc]; big=max(comp.values(),key=len); body=np.zeros(k,bool); body[big]=1; slv=np.zeros(k,bool); [slv.__setitem__(c,1) for c in comp.values() if c is not big]
    x=wp[big][:,0]
    if x.min()>-.05 or x.max()<.05: return co,0
    push=np.zeros(k); q=np.where(body)[0]
    for sd in("_l","_r"):
        a,b=J["upperarm"+sd],J["lowerarm"+sd]; sg=np.sign(b[0]); u=a+(b-a)*.25; t=np.clip((wp[q]-u)@(b-u)/((b-u)@(b-u)),0,1); cc=u+(b-u)*t[:,None]; R=.062; d=wp[q]-cc; yz=np.hypot(d[:,1],d[:,2]); lim=sg*cc[:,0]-np.sqrt(np.clip(R*R-yz*yz,0,None)); push[q]=np.maximum(push[q],np.where((yz<R)&(sg*wp[q,0]>lim),np.minimum(sg*wp[q,0]-lim,cap),0))
    p0=push.copy(); on=np.zeros(k,bool); on[S0]=1; on&=~slv
    for _ in range(25): push=np.where(on&(deg>0),np.maximum(p0,.4*push+.6*(np.bincount(A,push[B],k)+np.bincount(B,push[A],k))/np.maximum(deg,1)*.995),0)
    dx=-np.sign(wp[:,0])*np.minimum(push,np.abs(wp[:,0])*.6); co=co.copy(); co[sv,0]+=dx[W0[sv]]; return co,int((p0>0).sum())
if __name__=="__main__" and any(a.endswith("tailor.py") for a in sys.argv):
    S,pid,OUT=sys.argv[sys.argv.index("--")+1:][:3]; o=bpy.data.objects[pid]; me=o.data; fam=lambda: np.array([m.name.split("_",1)[1].split(".")[0] for m in me.materials]); K=fam(); base,col,rest=neckline(S,pid)
    bm=bmesh.new(); bm.from_mesh(me); cut=strip(bm,lambda f:K[f.material_index]=="shirt",base,col,rest); bm.to_mesh(me); bm.free(); me.update(); n=len(me.vertices); co=np.empty(n*3,'f'); me.vertices.foreach_get("co",co); co=co.reshape(-1,3).astype('d'); mi=np.empty(len(me.polygons),'i'); me.polygons.foreach_get("material_index",mi); kind=K[mi]; sf=[p.vertices[:] for p in me.polygons if kind[p.index]=="shirt"]; sv=np.unique(np.concatenate(sf)); E=np.empty(len(me.edges)*2,'i'); me.edges.foreach_get("vertices",E)
    co,tk=tuck(co,sv,E.reshape(-1,2),bones(S,pid)); me.vertices.foreach_set("co",co.astype('f').ravel()); me.update(); den=density(me,kind); bv,lift=lifter(co,sf)
    opt={"a01":dict(th0=5,tip=19,ext=.046,stand=.031),"c03":dict(th0=12,tip=30,ext=.050,stand=.028,front=.014),"c04":dict(th0=9,tip=27,ext=.040,back=.012,stand=.021,front=.012)}[pid]; P,u,c=collar(base,lift,**opt); grid("shirt",P,[m for m in me.materials if m.name==pid+"_shirt"][0],den,c,1.1,.0018); join(o); me=o.data; me.calc_loop_triangles(); print("KRL tailor",pid,"old collar",cut,"tucked",tk,"neck",c.round(3),"up",u.round(2),"tris",len(me.loop_triangles)); bpy.ops.wm.save_as_mainfile(filepath=OUT,compress=True)
