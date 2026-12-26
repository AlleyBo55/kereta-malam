"""KRL guard uniform on the light mesh: vest edge as a smooth armhole, open shirt collar with pins, white undershirt, structured cap, boots.
blender -b old/g01_vestmesh.blend -P uniform.py -- <S> <out.blend>"""
import bpy,bmesh,sys,os,re,math,numpy as np; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import tailor
from mathutils import Vector
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree
S,OUT=sys.argv[sys.argv.index("--")+1:][:2]; pid="g01"; o=bpy.data.objects[pid]; me=o.data; col=bpy.context.scene.collection
KN=[m.name.split("_")[1].split(".")[0] for m in me.materials]; SM=lambda x:(lambda t:t*t*(3-2*t))(np.clip(x,0,1))
# --- old vest, patches, placket and stray collar flaps go
bm=bmesh.new(); bm.from_mesh(me); drop_={"vest","vesto","vestr","patch","letters","placket","button"}
base,colr,rest=tailor.neckline(S,pid); kill=[f for f in bm.faces if KN[f.material_index] in drop_]; bmesh.ops.delete(bm,geom=kill,context='FACES'); print("KRL removed",len(kill),"collar",tailor.strip(bm,lambda f:KN[f.material_index]=="shirt",base,colr,rest)); VW=lambda z: np.interp(z,(1.320,1.345,1.368,1.390,1.436),(.002,.020,.044,.066,.086)); vv=[f for f in bm.faces if KN[f.material_index]=="shirt" and f.calc_center_median().y<0 and f.calc_center_median().z>1.338 and max(abs(v.co.x) for v in f.verts)<VW(f.calc_center_median().z)-.004]; bmesh.ops.delete(bm,geom=vv,context='FACES')   # the vest is cut open where the undershirt shows
bm.to_mesh(me); bm.free(); me.update()
n=len(me.vertices); co=np.empty(n*3,'f'); me.vertices.foreach_get("co",co); co=co.reshape(-1,3).astype('d'); mi=np.empty(len(me.polygons),'i'); me.polygons.foreach_get("material_index",mi); kind=np.array(KN)[mi]
used=lambda k: np.array(sorted({v for p in me.polygons if kind[p.index]==k for v in p.vertices}))
sv=used("shirt"); W0=np.unique(np.round(co*20000).astype('i8'),axis=0,return_inverse=True)[1].ravel(); k=W0.max()+1
E=np.empty(len(me.edges)*2,'i'); me.edges.foreach_get("vertices",E); E=E.reshape(-1,2); inS=np.zeros(n,bool); inS[sv]=1; ES=E[inS[E].all(1)]; A,B=W0[ES[:,0]],W0[ES[:,1]]; deg=np.bincount(np.r_[A,B],minlength=k); wp=np.zeros((k,3)); wp[W0]=co
# --- vest region: below the armpit torso and sleeves are separate pieces, above it the arm bone decides; then a harmonic blend draws one smooth curve
par=np.arange(k)
def fd(x):
    while par[x]!=x: par[x]=par[par[x]]; x=par[x]
    return x
for a,b in zip(A,B):
    if wp[a,2]<1.20 and wp[b,2]<1.20: par[fd(a)]=fd(b)
rg=np.load(f"{S}/rig/{pid}.npz"); drop=float(re.search(r"drop (-?[\d.]+)",open(f"{S}/cast2/{pid}.log").read()).group(1)); N=[str(x) for x in rg["names"]]; P=rg["v"]-[0,0,drop]; arm=rg["w"][:,[i for i,x in enumerate(N) if x.startswith(("upperarm","lowerarm","hand"))]].sum(1); tb=KDTree(len(P)); [tb.insert(p,i) for i,p in enumerate(P)]; tb.balance()
J={x:(rg["j"][a] if rg["j"][a].shape==(3,) else rg["j"][a][:3,3])-np.array([0,0,drop]) for a,x in enumerate(N)}
S0=np.unique(W0[sv]); comp={}; body=np.zeros(k,bool); slv=np.zeros(k,bool)
for q in S0:
    if wp[q,2]<1.20: comp.setdefault(fd(q),[]).append(q)
for c in comp.values(): x=wp[c][:,0]; (body if x.min()<-.05 and x.max()>.05 else slv)[c]=1
nb=lambda v:np.bincount(A,v[B],k)+np.bincount(B,v[A],k)
# torso cloth is tucked in behind each arm instead of running through the sleeve
push=np.zeros(k)
for sd_ in("_l","_r"):
    a,b,c=[J[x+sd_] for x in("upperarm","lowerarm","hand")]; sg=np.sign(b[0]); q=np.where(body)[0]; best=np.zeros(len(q))
    for u,w_,R0,R1 in((a+(b-a)*.25,b,.066,.062),(b,c,.062,.050)):
        t=np.clip((wp[q]-u)@(w_-u)/((w_-u)@(w_-u)),0,1); cc=u+(w_-u)*t[:,None]; R=R0+(R1-R0)*t; e=wp[q]-cc; yz=np.hypot(e[:,1],e[:,2]); lim=sg*cc[:,0]-np.sqrt(np.clip(R*R-yz*yz,0,None)); best=np.maximum(best,np.where((yz<R)&(sg*wp[q,0]>lim),sg*wp[q,0]-lim,0))
    push[q]=np.maximum(push[q],best)
print("KRL tucked",int((push>0).sum()),"most",push.max().round(3)); p0_=push.copy(); on=np.zeros(k,bool); on[S0]=1; on&=~slv
for _ in range(25): push=np.where(on&(deg>0),np.maximum(p0_,.4*push+.6*nb(push)/np.maximum(deg,1)*.995),0)
dx=-np.sign(wp[:,0])*np.minimum(push,np.abs(wp[:,0])*.6); wp[:,0]+=dx; co[sv,0]+=dx[W0[sv]]
# armhole: tailored curve, widest on top of the shoulder, scooped at the chest
jx=abs(J["upperarm_l"][0]); print("KRL shoulder",J["upperarm_l"].round(3)); xl=np.interp(wp[:,2],(1.18,1.22,1.27,1.33,1.39,1.44,1.48,1.52),(jx-.010,jx-.022,jx-.031,jx-.032,jx-.024,jx-.010,jx+.006,jx+.010)); d=np.where(body,.05,np.where(slv,-.05,np.clip(xl-np.abs(wp[:,0]),-.05,.05)))
for _ in range(14): d=np.where(deg>0,.5*d+.5*nb(d)/np.maximum(deg,1),d)
d=np.where(body&(wp[:,2]<1.17),.05,np.where(slv&(wp[:,2]<1.17),-.05,d))
nr=np.empty(n*3,'f'); me.vertices.foreach_get("normal",nr); nr=nr.reshape(-1,3); wn=np.zeros((k,3)); np.add.at(wn,W0[sv],nr[sv]); wn/=np.linalg.norm(wn,axis=1,keepdims=True).clip(1e-6)
co[sv]+=(wn*(SM((d+.006)/.026)*.0055)[:,None])[W0[sv]]; dv=np.full(n,-1.); dv[sv]=d[W0[sv]]
xf=np.interp(co[sv,2],(1.18,1.22,1.27,1.33,1.39,1.44,1.48,1.52),(jx-.010,jx-.022,jx-.031,jx-.032,jx-.024,jx-.010,jx+.006,jx+.010))-np.abs(co[sv,0]); bw=SM((co[sv,2]-1.20)/.04); dv[sv]=dv[sv]*(1-bw)+np.clip(xf,-.05,.05)*bw
# --- trouser ends become boot shafts, cloth bloused above them
pv=used("pants"); z=co[pv,2]
for s in(-1,1):
    m=(co[pv,0]*s>0)&(z<.34); q=pv[m]; zz=co[q,2]; ax=np.array([(co[q][np.abs(zz-h)<.02][:,:2].min(0)+co[q][np.abs(zz-h)<.02][:,:2].max(0))/2 for h in(.14,.20,.26,.32)]); c=np.c_[np.interp(zz,(.14,.20,.26,.32),ax[:,0]),np.interp(zz,(.14,.20,.26,.32),ax[:,1])]; r=co[q,:2]-c; R=np.hypot(*r.T).clip(1e-4); t=1-SM((zz-.205)/.022); want=np.interp(zz,(.10,.15,.21),(.049,.051,.057)); f=(1-t)*(1+.07*np.exp(-((zz-.243)/.022)**2))+t*(want+(R-want)*.12)/R; co[q,:2]=c+r*f[:,None]
# --- cap: tall stiff front, curved peak
cv=used("cap"); C=co[cv]; top=C[C[:,2]>C[:,2].max()-.02]; tip=C[np.argmin(C[:,1])]; ce=np.array([top[:,0].mean(),(C[C[:,2]>1.70][:,1].min()+C[C[:,2]>1.70][:,1].max())/2]); fw=tip[:2]-ce; fw/=np.linalg.norm(fw); la=np.array([-fw[1],fw[0]])*(1 if -fw[1]>0 else -1); rel=C[:,:2]-ce; F_=rel@fw; L_=rel@la; az=np.arctan2(L_,F_); rad=np.hypot(F_,L_)
low=[]; 
for a in np.arange(-3.1,3.1,.16):
    m=np.abs(np.angle(np.exp(1j*(az-a))))<.1
    if m.any() and abs(a)>1.35: j=np.where(m)[0][np.argmin(C[m][:,2])]; low.append((1,F_[j],L_[j],C[j,2]))
low=np.array(low); pl=np.linalg.lstsq(low[:,:3],low[:,3],rcond=None)[0]; h=C[:,2]-(np.c_[np.ones(len(C)),F_,L_]@pl); cr=h>.014; Rz=np.array([np.percentile(rad[cr&(h<.045)&(np.abs(np.angle(np.exp(1j*(az-a))))<.2)],92) for a in np.linspace(-math.pi,math.pi,33)]); Rv=np.interp(az,np.linspace(-math.pi,math.pi,33),Rz); brim=(np.abs(az)<1.45)&(h<.013)&(rad>Rv+.002)
print("KRL cap fw",fw.round(2),"plane",pl.round(3),"hmax",h.max().round(3),"brim",int(brim.sum()),"rad",Rz.min().round(3),Rz.max().round(3))
wf=.5+.5*np.cos(az); H=np.clip(h/max(h.max(),.05),0,1); dz=np.where(brim,0,.022*SM(H*1.25)*(.45+.55*wf)); df=np.where(brim,0,.011*np.sin(np.pi*np.clip(H,0,1)**.8)*wf**2); ex=np.where(brim,rad-Rv,0)
co[cv,2]+=dz-np.where(brim,1.0*L_**2*np.clip(ex/.05,0,1.2),0); co[cv,:2]+=fw*(df+np.where(brim,ex*.12,0))[:,None]; h2=h+dz
uni=np.zeros((n,3)); uni[:,0]=co[:,0]; uni[:,1]=co[:,2]; yc=np.interp(co[:,2],(.75,1.0,1.2,1.35,1.5),(-.02,-.03,-.02,.0,.02)); uni[:,2]=np.clip((yc-co[:,1])/.02,-1,1)*.5+.5
uni[cv,0]=np.where(np.abs(az)<math.pi/2,az*Rv.mean(),np.sign(az)*.2); uni[cv,1]=np.where(brim,-.02,h2); uni[cv,2]=SM((1.9-np.abs(az))/.12)
me.vertices.foreach_set("co",co.astype('f').ravel()); me.update()
at=me.attributes.new("vest",'FLOAT','POINT'); at.data.foreach_set("value",dv.astype('f')); at=me.attributes.new("uni",'FLOAT_VECTOR','POINT'); at.data.foreach_set("vector",uni.astype('f').ravel())
def mat(nm,c,r):
    m=bpy.data.materials.new(f"{pid}_{nm}"); m.use_nodes=True; b=m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value=(*c,1); b.inputs["Roughness"].default_value=r; return m
bt=mat("boot",(.012,.011,.011),.32); me.materials.append(bt); bi=len(me.materials)-1; ctr=np.empty(len(me.polygons)*3,'f'); me.polygons.foreach_get("center",ctr); mi[(kind=="pants")&(ctr.reshape(-1,3)[:,2]<.212)]=bi; me.polygons.foreach_set("material_index",mi)
for nd in [m for m in me.materials if m.name==pid+"_shirt"][0].node_tree.nodes:
    if nd.type=='RGB': nd.outputs[0].default_value=(.40,.338,.25,1)
for m in me.materials:   # black soles, laces and seams
    kk=m.name.split("_")[1].split(".")[0]
    if kk in("sole","lace","seam"):
        b=m.node_tree.nodes["Principled BSDF"]; [m.node_tree.links.remove(l) for l in list(b.inputs["Base Color"].links)]; b.inputs["Base Color"].default_value=(.014,.013,.013,1)
# --- shirt collar opened over the vest, undershirt showing in the V
sf=[p.vertices[:] for p in me.polygons if kind[p.index]=="shirt"]; bv=BVHTree.FromPolygons([tuple(x) for x in co],sf); cy=.008
def lift(p,lo,hi=None):
    for _ in range(3):
        l,nn,_,_=bv.find_nearest(Vector(p))
        if l is None: return p
        s=(Vector(p)-l); sd=s.dot(nn)
        if sd<lo: p=np.array(l+nn*lo) if s.length<.05 else p
        elif hi and sd>hi: p=np.array(p)+(np.array(l+nn*hi)-np.array(p))*.75
    return np.array(p)
sq=0.; ar=0.; uvd=me.uv_layers["Bake"].data; q=np.empty(len(me.loops)*2,'f'); uvd.foreach_get("uv",q); q=q.reshape(-1,2)
for p in me.polygons:
    if kind[p.index]=="shirt": u=q[p.loop_start:p.loop_start+p.loop_total]; sq+=abs(sum(u[i][0]*u[(i+1)%len(u)][1]-u[(i+1)%len(u)][0]*u[i][1] for i in range(len(u))))/2; ar+=p.area
den=math.sqrt(sq/ar); print("KRL uv per metre",round(den,3)); parts=[]
def grid(nm,P,m,scale=1.,thick=0.,off=0):
    r,c,_=P.shape; mm=bpy.data.meshes.new(nm); mm.from_pydata([tuple(x) for x in P.reshape(-1,3)],[],[(i*c+j,i*c+j+1,(i+1)*c+j+1,(i+1)*c+j) for i in range(r-1) for j in range(c-1)]); mm.materials.append(m); x=bpy.data.objects.new(nm,mm); col.objects.link(x)
    U=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=2).mean(1))]; V=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=1),axis=2).mean(0))]
    for lay in("DiffuseUV","Bake"):
        u=mm.uv_layers.new(name=lay)
        for lp in mm.loops: i,j=divmod(lp.vertex_index,c); u.data[lp.index].uv=(U[i]*den*scale+3+len(parts)*3,V[j]*den*scale)
    bpy.ops.object.select_all(action='DESELECT'); x.select_set(True); bpy.context.view_layer.objects.active=x; mm.update()
    if np.mean([p.normal.dot(Vector((p.center.x,p.center.y-cy,.02))) for p in mm.polygons])<0: mm.flip_normals()
    if thick: s=x.modifiers.new("s",'SOLIDIFY'); s.thickness=thick; s.offset=1; bpy.ops.object.modifier_apply(modifier="s")
    mm.polygons.foreach_set("use_smooth",np.ones(len(mm.polygons),bool)); parts.append(x); return x
cm=mat("collar",(.47,.40,.30),.8); tm=mat("tee",(.70,.70,.69),.85); p0=mat("pin",(.012,.012,.014),.35); p1=mat("pinw",(.62,.63,.64),.35)
Pc,_,cc_=tailor.collar(base,lift,th0=19,tip=41,ext=.058,back=.013,stand=.031,front=.010); tailor.PARTS=parts; tailor.grid("collar",Pc,cm,den,cc_,1.2,.002)
T=[]
def ys(x,z): h_=bv.ray_cast(Vector((x,-1,z)),Vector((0,1,0)))[0]; return h_.y if h_ else -.12
yb=[ys(.0,1.322),-.120]; print("KRL chest y",np.round(yb,3))
for i in range(12):
    t=i/11; zz=1.436-.116*t; hw=np.interp(zz,(1.320,1.345,1.368,1.390,1.436),(.002,.020,.044,.066,.086)); yc=np.interp(zz,(1.322,1.36,1.40,1.436),(yb[0]-.004,yb[1]-.004,-.106,-.083)); cv_=np.interp(zz,(1.36,1.436),(1.6,5.2)); T.append([])
    for j in range(15): x=(j/7-1)*hw; p=np.array([x,yc+cv_*x*x,zz+3.2*x*x*(1-t)]); T[-1].append(lift(p,.0035,.006) if zz<1.345 or zz<1.40 and abs(j/7-1)>.8 else p)
grid("tee",np.array(T),tm,1.1)
pv_=BVHTree.FromObject(parts[0],bpy.context.evaluated_depsgraph_get())
for sg in(-1,1):   # collar pins
    e=-1 if sg>0 else 0; a=Pc[e if sg>0 else 0]; b=Pc[(e-3) if sg>0 else 3]; c=a[7]*.45+b[7]*.55; l,nn,_,_=pv_.find_nearest(Vector(c)+Vector((0,-.02,.01))); nn=nn if nn.y<0 else -nn; X=nn.cross(Vector((0,0,1))).normalized(); Y=X.cross(nn)
    for rr,of,m in((.0105,.0016,p0),(.0062,.0024,p1)):
        G=np.array([[l+nn*(of+(.0012 if q_<.99 else -.001))+(X*math.cos(t)+Y*math.sin(t))*rr*q_ for t in np.linspace(0,2*math.pi,17)] for q_ in(.02,.8,1.)]); grid("pin",G,m,1.4)
bx=C[np.argmax(h2)]*0+np.r_[top[:,:2].mean(0),0]; tq=co[cv]; tq=tq[np.hypot(*(tq[:,:2]-bx[:2]).T)<.03]; bz=tq[:,2].max(); G=np.array([[(bx[0]+math.cos(t)*q_[0],bx[1]+math.sin(t)*q_[0],bz+q_[1]) for t in np.linspace(0,2*math.pi,21)] for q_ in((.0005,.0028),(.004,.0024),(.007,.0004),(.0105,-.0035))]); grid("cap",G,[m for m in me.materials if "_cap" in m.name][0],1.)
# vest cloth under the collar is pressed flat below it
press=0; bpy.context.view_layer.update(); r_,c_,_=Pc.shape; cb=BVHTree.FromPolygons([tuple(x) for x in Pc.reshape(-1,3)],[(i*c_+j,i*c_+j+1,(i+1)*c_+j+1,(i+1)*c_+j) for i in range(r_-1) for j in range(c_-1)])
for _ in range(2):
    for i in sv:
        l,nn,_,ds=cb.find_nearest(Vector(co[i]),.035)
        if l is None: continue
        if nn.dot(Vector((l.x,l.y-cy,.06)))<0: nn=-nn
        e=Vector(co[i])-l; sd=e.dot(nn)
        if sd>-.0045 and (e-nn*sd).length<.004: co[i]=np.array(l-nn*.0055); press+=1
print("KRL pressed",press); me.vertices.foreach_set("co",co.astype('f').ravel()); me.update()
# --- join, and give the new cloth its room on the texture
old=set(m.name for m in me.materials); bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in parts+[o]]; bpy.context.view_layer.objects.active=o; bpy.ops.object.join(); me=o.data
a=me.attributes["uni"]; w=np.empty(len(me.vertices)*3,"f"); a.data.foreach_get("vector",w); w=w.reshape(-1,3); w[n:]=0; a.data.foreach_set("vector",w.ravel()); a=me.attributes["vest"]; w=np.empty(len(me.vertices),'f'); a.data.foreach_get("value",w); w[n:]=-1; a.data.foreach_set("value",w)
me.uv_layers.active=me.uv_layers["Bake"]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=.0035); bpy.ops.object.mode_set(mode='OBJECT')
me.calc_loop_triangles(); print("KRL uniform tris",len(me.loop_triangles),"uv",[x.name for x in me.uv_layers]); bpy.ops.wm.save_as_mainfile(filepath=OUT,compress=True)
