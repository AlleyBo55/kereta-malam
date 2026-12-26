"""Builds one posed, dressed passenger from a MetaHuman export and saves it as <id>.blend.
blender -b --factory-startup -P person.py -- <cast.json> <id> <outdir>
Local frame: metres, person faces -Y, seat front/feet around origin, floor z=0."""
import bpy, bmesh, sys, os, json, math, time, random
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
argv=sys.argv[sys.argv.index("--")+1:]; CAST,PID,OUTD=argv[:3]; O=os.environ["KRL_OUT"]
spec={p["id"]:p for p in json.load(open(CAST))}[PID]; rng=random.Random(PID); T0=time.time()
say=lambda *a: print("KRL",PID,round(time.time()-T0,1),*a,flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; col=sc.collection
SEAT=0.43

# ---------- helpers
def V(o): 
    a=np.empty(len(o.data.vertices)*3,'f'); o.data.vertices.foreach_get("co",a); return a.reshape(-1,3)
def setV(o,a): o.data.vertices.foreach_set("co",np.asarray(a,'f').ravel()); o.data.update()
def loops(me):
    lv=np.empty(len(me.loops),'i'); me.loops.foreach_get("vertex_index",lv); return lv
def uvs(me,i=0):
    a=np.empty(len(me.loops)*2,'f'); me.uv_layers[i].data.foreach_get("uv",a); return a.reshape(-1,2)
def imp(f):
    b=set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=f); return [o for o in bpy.data.objects if o not in b]
def only(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
def apply_all(o):
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg)
    o.modifiers.clear(); o.data=me
def smooth(o,it,f=.5,mask=None):
    """fast Laplacian smoothing (keeps boundary)"""
    me=o.data; n=len(me.vertices); e=np.empty(len(me.edges)*2,'i'); me.edges.foreach_get("vertices",e); e=e.reshape(-1,2)
    bm=bmesh.new(); bm.from_mesh(me); bd=np.array([v.is_boundary for v in bm.verts]); bm.free()
    a=V(o).astype('d'); d=np.bincount(e.ravel(),minlength=n).clip(1)[:,None]
    be=e[bd[e[:,0]]&bd[e[:,1]]]; bdg=np.bincount(be.ravel(),minlength=n).clip(1)[:,None]
    w=np.full((n,1),f); 
    if mask is not None: w=w*mask[:,None]
    for _ in range(it):
        s=np.zeros_like(a); np.add.at(s,e[:,0],a[e[:,1]]); np.add.at(s,e[:,1],a[e[:,0]]); q=s/d
        s2=np.zeros_like(a); np.add.at(s2,be[:,0],a[be[:,1]]); np.add.at(s2,be[:,1],a[be[:,0]]); q=np.where(bd[:,None],s2/bdg,q)
        a+= (q-a)*w
    setV(o,a)
def normals(o):
    a=np.empty(len(o.data.vertices)*3,'f'); o.data.vertices.foreach_get("normal",a); return a.reshape(-1,3)
def push_out(o,bvh,gap):
    a=V(o); 
    for i,c in enumerate(a):
        h,n,_,d=bvh.find_nearest(Vector(c))
        if h is None: continue
        s=(Vector(c)-h).dot(n)
        if s<gap and d<.05: a[i]=np.array(h+n*gap)
    setV(o,a)
def push_soft(o,bvh,gap,it=14,reach=.05):
    """like push_out, but neighbours are carried along so the cloth never kinks where the thing underneath ends"""
    a=V(o).astype('d'); N_=normals(o).astype('d'); need=np.zeros(len(a))
    for i,c in enumerate(a):
        h,n,_,d=bvh.find_nearest(Vector(c),reach)
        if h is None: continue
        s_=(Vector(c)-h).dot(n)
        k_=float(np.dot(N_[i],n))
        if s_<gap and k_>.3: need[i]=min(.03,(gap-s_)/max(.5,k_))
    if need.max()<=0: return
    e=np.empty(len(o.data.edges)*2,'i'); o.data.edges.foreach_get("vertices",e); e=e.reshape(-1,2); d=np.bincount(e.ravel(),minlength=len(a)).clip(1); x=need.copy()
    for _ in range(it): q=np.bincount(e[:,0],x[e[:,1]],len(a))+np.bincount(e[:,1],x[e[:,0]],len(a)); x=np.maximum(need,.3*x+.7*q/d)
    setV(o,a+N_*x[:,None])
def folds(o,rest_,pose_,amp,base,seed,fall=(0,0,1)):
    """real cloth folds: ridges run across the direction in which the garment is squeezed between rest and pose"""
    a=V(o).astype('d'); n=len(a); e=np.empty(len(o.data.edges)*2,'i'); o.data.edges.foreach_get("vertices",e); e=e.reshape(-1,2); i,j=np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]]
    acc=lambda w: np.stack([np.bincount(i,w[:,k_],n) for k_ in range(w.shape[1])],1); deg=np.bincount(i,minlength=n).clip(1)
    N1=normals(o).astype('d'); setV(o,rest_); N0=normals(o).astype('d'); setV(o,a); dr=rest_[j]-rest_[i]; dq=pose_[j]-pose_[i]; L2=np.bincount(i,(dr**2).sum(1),n)/2
    A=acc((dq[:,:,None]*dr[:,None,:]).reshape(-1,9)).reshape(-1,3,3)+(N1[:,:,None]*N0[:,None,:])*L2[:,None,None]; B=acc((dr[:,:,None]*dr[:,None,:]).reshape(-1,9)).reshape(-1,3,3)+(N0[:,:,None]*N0[:,None,:])*L2[:,None,None]+np.eye(3)*1e-9
    F=A@np.linalg.inv(B); C=np.clip(F@F.transpose(0,2,1),-4,4).reshape(-1,9)
    for _ in range(40): C=.4*C+.6*acc(C[j])/deg[:,None]
    P_=np.eye(3)-N1[:,:,None]*N1[:,None,:]; T_=P_@(C.reshape(-1,3,3)-np.eye(3))@P_; g_=np.cross(N1,np.array(fall,'d')); g_/=np.linalg.norm(g_,axis=1,keepdims=True).clip(1e-6); T_=T_-(g_[:,:,None]*g_[:,None,:])*.05; w_,v_=np.linalg.eigh((T_+T_.transpose(0,2,1))/2); d=v_[:,:,0]; sq=np.clip(-w_[:,0]-.08,0,.5)
    u=a[j]-a[i]; ln=np.linalg.norm(u,axis=1).clip(1e-9); u/=ln[:,None]; al=(u*d[i]).sum(1)**2; wt=np.exp(-9*al); ws=np.bincount(i,wt,n).clip(1e-6); rs=np.random.RandomState(seed); out=np.zeros(n); m_=float(np.median(ln))
    for wave,share in((.024,.45),(.048,1.0)):
        x=rs.randn(n); iso=max(1,int((wave/m_/2.6)**2)); lo=iso*7
        for _ in range(iso): x=.35*x+.65*np.bincount(i,x[j],n)/deg
        for _ in range(int(iso*4+22)): x=.2*x+.8*np.bincount(i,x[j]*wt,n)/ws
        y=x.copy()
        for _ in range(lo): y=.35*y+.65*np.bincount(i,y[j],n)/deg
        x-=y; x/=np.sqrt(np.mean(x**2)); x=np.tanh(x*.8); out+=share*(x+.22*x*x)      # slightly sharper ridges than valleys
    bm_=bmesh.new(); bm_.from_mesh(o.data); bd_=[v.co.copy() for v in bm_.verts if v.is_boundary]; bm_.free(); kd_=KDTree(max(1,len(bd_))); [kd_.insert(p_,k_) for k_,p_ in enumerate(bd_)]; kd_.balance(); hem_=np.array([min(1,.35+kd_.find(Vector(p_))[2]/.05) if bd_ else 1 for p_ in a])
    f_=out*(base+amp*np.minimum(1,sq/.35)); f_*=hem_
    for _ in range(3): f_=.4*f_+.6*np.bincount(i,f_[j],n)/deg
    setV(o,a+N1*f_[:,None])
def finer(o,*arrs):
    """one linear subdivision; extra per-vertex arrays are carried through"""
    me=o.data
    for q_,arr in enumerate(arrs): at=me.attributes.new(f"c{q_}",'FLOAT_VECTOR','POINT'); at.data.foreach_set("vector",np.asarray(arr,'f').ravel())
    m=o.modifiers.new("s",'SUBSURF'); m.subdivision_type='SIMPLE'; m.levels=1; apply_all(o); me=o.data; res=[]
    for q_ in range(len(arrs)): at=me.attributes[f"c{q_}"]; b_=np.empty(len(me.vertices)*3,'f'); at.data.foreach_get("vector",b_); res.append(b_.reshape(-1,3)); 
    for q_ in range(len(arrs)): me.attributes.remove(me.attributes[f"c{q_}"])
    return res
def mesh_obj(name,verts,faces):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts],[],faces); me.update(); o=bpy.data.objects.new(name,me); col.objects.link(o); return o
def shade(o): o.data.polygons.foreach_set("use_smooth",np.ones(len(o.data.polygons),bool)); o.data.update()

# ---------- materials
def batik(kind,c1,c2,c3):
    n=256; y,x=np.mgrid[0:n,0:n]/n; img=np.ones((n,n,4),'f'); img[...,:3]=c1
    if kind=="kawung":
        for cx,cy in((0,0),(1,0),(0,1),(1,1),(.5,.5)):
            for ang in(45,135,225,315):
                q=math.radians(ang); ux,uy=math.cos(q),math.sin(q); dx,dy=x-cx-ux*.18,y-cy-uy*.18; u=dx*ux+dy*uy; v=-dx*uy+dy*ux; e=(u/.15)**2+(v/.085)**2; img[e<1,:3]=c2; img[(e<.62),:3]=c1; img[(e<.40),:3]=c2; img[(np.hypot(u,v)<.022),:3]=c3
            img[np.hypot(x-cx,y-cy)<.03,:3]=c3
    else:   # parang: diagonal rows of S blades
        t=(x+y)%.5/.5; s_=(x-y)*4%1; w=.5+.32*np.sin((s_)*2*math.pi)*np.sin(t*math.pi); img[(t>.12)&(t<.88)&(np.abs(s_-w)<.20),:3]=c2; img[(t>.12)&(t<.88)&(np.abs(s_-w)<.07),:3]=c3; img[(t<.05),:3]=c3; d_=np.hypot((t-.96)*.5,((x-y)*8%1-.5)*.12); img[d_<.02,:3]=c2
    im=bpy.data.images.new(f"{PID}_batik",n,n,float_buffer=True); im.colorspace_settings.name='Linear Rec.709'; im.pixels.foreach_set(img.ravel().astype('f')); im.pack(); return im
def mat(name,color=(.5,.5,.5),rough=.8,img=None,pattern=None,color2=None,scale=40,bump=None,bump_s=.3,bscale=60,emit=0,tint=None):
    m=bpy.data.materials.new(f"{PID}_{name}"); m.use_nodes=True; nt=m.node_tree; N=nt.nodes; L=nt.links; b=N["Principled BSDF"]; b.inputs["Roughness"].default_value=rough; b.inputs["Specular IOR Level"].default_value=.35
    c=N.new("ShaderNodeRGB"); c.outputs[0].default_value=(*color,1); src=c.outputs[0]
    tc=N.new("ShaderNodeTexCoord"); ob=tc.outputs["Object"]
    if img: t=N.new("ShaderNodeTexImage"); t.image=img; uvn=N.new("ShaderNodeUVMap"); uvn.uv_map="DiffuseUV"; L.new(uvn.outputs[0],t.inputs[0]); src=t.outputs[0]
    if tint:
        mx=N.new("ShaderNodeMix"); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; mx.clamp_result=False; L.new(src,mx.inputs[6]); mx.inputs[7].default_value=(*tint,1); src=mx.outputs[2]
    if pattern in("kawung","parang"):
        t=N.new("ShaderNodeTexImage"); t.image=batik(pattern,color,color2,tuple(min(1,q*1.6+.05) for q in color)); t.projection='BOX'; t.projection_blend=.25; mp=N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value=(scale,)*3; L.new(ob,mp.inputs[0]); L.new(mp.outputs[0],t.inputs[0]); src=t.outputs[0]
    elif pattern:
        if pattern=="stripe": p=N.new("ShaderNodeTexWave"); p.bands_direction='Z'; p.inputs["Scale"].default_value=scale; fac=p.outputs["Fac"]
        elif pattern=="plaid":
            p=N.new("ShaderNodeTexWave"); p.bands_direction='X'; q=N.new("ShaderNodeTexWave"); q.bands_direction='Z'
            for w in(p,q): w.inputs["Scale"].default_value=scale; L.new(ob,w.inputs[0])
            a=N.new("ShaderNodeMath"); a.operation='MULTIPLY'; L.new(p.outputs["Fac"],a.inputs[0]); L.new(q.outputs["Fac"],a.inputs[1]); fac=a.outputs[0]
        elif pattern=="mega":   # mega mendung: nested cloud contours
            p=N.new("ShaderNodeTexNoise"); p.inputs["Scale"].default_value=scale; p.inputs["Detail"].default_value=.5; q=N.new("ShaderNodeMath"); q.operation='MULTIPLY'; q.inputs[1].default_value=16; L.new(p.outputs["Fac"],q.inputs[0]); z=N.new("ShaderNodeMath"); z.operation='PINGPONG'; z.inputs[1].default_value=1; L.new(q.outputs[0],z.inputs[0]); fac=z.outputs[0]
        else: p=N.new("ShaderNodeTexNoise"); p.inputs["Scale"].default_value=scale; fac=p.outputs["Fac"]
        if pattern!="plaid": L.new(ob,p.inputs["Vector"])
        r=N.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position=.42; r.color_ramp.elements[1].position=.58
        L.new(fac,r.inputs[0]); mx=N.new("ShaderNodeMix"); mx.data_type='RGBA'; L.new(r.outputs[0],mx.inputs[0]); L.new(src,mx.inputs[6]); mx.inputs[7].default_value=(*color2,1); src=mx.outputs[2]
    if not img: # worn cloth: uneven fade
        n=N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value=7; n.inputs["Detail"].default_value=6; L.new(ob,n.inputs["Vector"]); mr=N.new("ShaderNodeMapRange"); mr.inputs[3].default_value=.72; mr.inputs[4].default_value=1.25; L.new(n.outputs["Fac"],mr.inputs[0])
        mx=N.new("ShaderNodeMix"); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; L.new(src,mx.inputs[6]); L.new(mr.outputs[0],mx.inputs[7]); src=mx.outputs[2]
    L.new(src,b.inputs["Base Color"])
    if bump:
        t=N.new("ShaderNodeTexImage"); t.image=bpy.data.images.load(f"{O}/tex/{bump}.png",check_existing=True); t.image.colorspace_settings.name='Non-Color'; t.projection='BOX'; t.projection_blend=.3
        mp=N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value=(bscale/10,)*3; L.new(ob,mp.inputs[0]); L.new(mp.outputs[0],t.inputs[0]); bw=N.new("ShaderNodeSeparateColor"); L.new(t.outputs[0],bw.inputs[0]); bp=N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value=bump_s; bp.inputs["Distance"].default_value=.004; L.new(bw.outputs[0],bp.inputs["Height"]); L.new(bp.outputs[0],b.inputs["Normal"])
    if emit: b.inputs["Emission Color"].default_value=(*color,1); b.inputs["Emission Strength"].default_value=emit
    return m

# ---------- body
new=imp(f"{O}/people/{spec['who']}/body.fbx"); body=[o for o in new if o.type=='MESH'][0]; arm=[o for o in new if o.type=='ARMATURE'][0]
for o in (arm,body):
    mw=o.matrix_world.copy(); o.parent=None; o.matrix_world=mw
for o in (arm,body): only(o); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
for o in new:
    if o not in(arm,body): bpy.data.objects.remove(o)
h=V(body)[:,2].max(); k=spec.get("height",1.66)/h
for o in (arm,body): o.scale=(k,k,k); only(o); bpy.ops.object.transform_apply(scale=True)
if not any(m.type=='ARMATURE' for m in body.modifiers): mm=body.modifiers.new("a",'ARMATURE'); mm.object=arm
rest=V(body).copy(); me=body.data; lv=loops(me); UV=uvs(me); ls=np.empty(len(me.polygons),'i'); me.polygons.foreach_get("loop_start",ls); v0=lv[ls]
isbody=UV[ls,0]>1
part=np.zeros(len(ls),'i'); part[isbody]=1; part[(v0>=42432)&(v0<45884)]=2; part[(v0>=45884)&(v0<46608)]=3; part[v0>=46608]=4   # 0 head 1 body 2 teeth 3 eyes 4 lash shells
J=lambda n: arm.data.bones[n].head_local.copy()
joints={n:J(n) for n in("pelvis","thigh_l","calf_l","foot_l","upperarm_l","lowerarm_l","hand_l","neck_01","head","spine_03","spine_05","ball_l")}
say("body",len(rest))

# skin images
a=np.fromfile(f"{O}/people/{spec['who']}/tone{spec.get('tone',0)}.f32",'f').reshape(1024,1024,3)[::-1].copy()
lum=a.mean(2,keepdims=True); a=lum+(a-lum)*.82; a*=np.array([.93,1.0,.98],'f')*spec.get("skin",1.0)     # calmer red than the preview model gives
if spec.get("brow",1):   # painted brows: soft hair strokes under the brow ridge, found through UV of brow cards later
    pass
faceimg=bpy.data.images.new(PID+"_face",1024,1024,float_buffer=True); faceimg.colorspace_settings.name='Linear Rec.709'
neck=a[40:120,440:584].reshape(-1,3).mean(0)
bimg=bpy.data.images.load(f"{O}/tex/T_Skin_V1_Body_BC.png",check_existing=True); bp=np.empty(bimg.size[0]*bimg.size[1]*4,'f'); bimg.pixels.foreach_get(bp); bp=bp.reshape(bimg.size[1],bimg.size[0],4)[::4,::4,:3]
bl=np.where(bp<=.04045,bp/12.92,((bp+.055)/1.055)**2.4)
hv_=np.arange(30455,42432); hc_=rest[hv_]; low=hv_[hc_[:,2]<np.percentile(hc_[:,2],14)]; kd=KDTree(len(low)); [kd.insert(Vector(rest[q]),int(q)) for q in low]; kd.balance()
fu={}; [fu.setdefault(int(v),UV[i]) for i,v in enumerate(lv)]
pf=[];pb=[]
for v in range(30455):
    c,q,d=kd.find(Vector(rest[v]))
    if d<.0015: u1=fu[v]; u2=fu[q]; pb.append(bl[int((u1[1]%1)*(bl.shape[0]-1)),int((u1[0]%1)*(bl.shape[1]-1))]); pf.append(a[int(u2[1]*1023),int(u2[0]*1023)])
tint=tuple(float(x) for x in np.clip(np.median(np.array(pf),0)/np.median(np.array(pb),0),.15,3)); say("border samples",len(pf))
say("skin tint",[round(x,2) for x in tint])

def chin_z():
    c=rest[30455:42432]; m=c[np.abs(c[:,0])<.012]; tip=m[m[:,1].argmin()]; z=tip[2]; last=z
    while z>tip[2]-.12:
        q=m[np.abs(m[:,2]-z)<.004]
        if len(q) and q[:,1].min()>tip[1]+.042: break
        last=z; z-=.002
    return tip,last
# ---------- garments cut from the rest-pose body
if spec.get("hijab"):
    q=V(body); hz=joints["head"].z; hy=joints["head"].y; tz=q[:,2].max(); up=q[(q[:,2]>hz+(tz-hz)*.68)]; hw=float(np.abs(up[:,0]).max())*.95
    lim_=np.interp(q[:,2],[hz-.03,hz+.05,tz],[.052,hw,hw]); m_=(q[:,2]>hz-.03)&(q[:,1]>hy-.055)&(np.abs(q[:,0])>lim_); q[m_,0]=np.sign(q[m_,0])*lim_[m_]; setV(body,q); say("ears tucked",int(m_.sum()),round(hw,3))
base=body.copy(); base.data=body.data.copy(); base.name="base"; base.modifiers.clear(); col.objects.link(base); bm=bmesh.new(); bm.from_mesh(base.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[f for f in bm.faces if part[f.index]>1],context='FACES'); bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.0012); bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0); bm.to_mesh(base.data); bm.free(); base.vertex_groups.clear()
rm_=base.modifiers.new("r",'REMESH'); rm_.mode='VOXEL'; rm_.voxel_size=.0095; apply_all(base); smooth(base,3)
for g in body.vertex_groups: base.vertex_groups.new(name=g.name)
dt=base.modifiers.new("dt",'DATA_TRANSFER'); dt.object=body; dt.use_vert_data=True; dt.data_types_verts={'VGROUP_WEIGHTS'}; dt.vert_mapping='POLYINTERP_NEAREST'; only(base); bpy.ops.object.modifier_apply(modifier="dt"); say("base",len(base.data.vertices))
def bdist0(g,test,rad):
    bm=bmesh.new(); bm.from_mesh(g.data); pts=[v.co.copy() for v in bm.verts if v.is_boundary and test(v.co)]; bm.free(); kd=KDTree(max(1,len(pts))); [kd.insert(p,i) for i,p in enumerate(pts)]; kd.balance(); return np.array([max(0,1-kd.find(Vector(p))[2]/rad) if pts else 0 for p in V(g)])
def island(bm):
    seen=set(); best=[]
    for v in bm.verts:
        if v in seen: continue
        st=[v]; seen.add(v); c=[]
        while st:
            q=st.pop(); c.append(q)
            for e in q.link_edges:
                w=e.other_vert(q)
                if w not in seen: seen.add(w); st.append(w)
        if len(c)>len(best): best=c
    bs=set(best); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v not in bs],context='VERTS')
bz_=V(base); xs_=np.sort(np.abs(bz_[np.abs(bz_[:,2]-(joints["pelvis"].z+.16))<.02][:,0])); gp=np.where(np.diff(xs_)>.03)[0]; TORSO=float(xs_[gp[0]] if len(gp) else xs_[-1])+.012; say("torso half width",round(TORSO,3))
ag_={g.index for g in base.vertex_groups if any(k_ in g.name for k_ in("upperarm","lowerarm","hand","thumb","index","middle","ring","pinky","metacarpal"))}
AW=np.array([sum(g.weight for g in v.groups if g.group in ag_) for v in base.data.vertices]); akd=KDTree(len(bz_)); [akd.insert(p_,i_) for i_,p_ in enumerate(bz_)]; akd.balance()
def is_arm(c): return AW[akd.find(Vector(c))[1]]>.5
def cut(name,keep,planes=(),weld=False):
    """duplicate the part of the body where keep(co) and clean the hems with bisect planes [(co,no)] (geometry on the +no side is removed)"""
    g=base.copy(); g.data=base.data.copy(); g.name=name; col.objects.link(g); bm=bmesh.new(); bm.from_mesh(g.data)
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if not all(keep(v.co) for v in f.verts)],context='FACES')
    for co,no in planes:
        side=0 if abs(no[0])<.05 else (1 if no[0]>0 else -1); lim=TORSO     # sleeve planes only touch their own arm
        fs=[f for f in bm.faces if side==0 or all(v.co.x*side>0 and is_arm(v.co) for v in f.verts)]; ge=set(fs); [ge.update(f.verts) or ge.update(f.edges) for f in fs]
        bmesh.ops.bisect_plane(bm,geom=list(ge),plane_co=co,plane_no=no,clear_outer=True)
    # biggest island only
    seen=set(); best=[]
    for v in bm.verts:
        if v in seen: continue
        st=[v]; seen.add(v); c=[]
        while st:
            q=st.pop(); c.append(q)
            for e in q.link_edges:
                w=e.other_vert(q)
                if w not in seen: seen.add(w); st.append(w)
        if len(c)>len(best): best=c
    bs=set(best); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v not in bs],context='VERTS')
    bm.to_mesh(g.data); bm.free(); m=g.modifiers.new("arm",'ARMATURE'); m.object=arm; return g
restbvh=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
ankle,knee,hip=joints["foot_l"],joints["calf_l"],joints["thigh_l"]; sh,elb,wr=joints["upperarm_l"],joints["lowerarm_l"],joints["hand_l"]; nk=joints["neck_01"]; waist=joints["pelvis"].z+.07
mir=lambda v: Vector((-v.x,v.y,v.z))
def arm_t(c):
    """0 at shoulder, 1 at elbow, 2 at wrist (for points beyond the shoulder line)"""
    p=Vector((abs(c.x),c.y,c.z)); s=Vector((abs(sh.x),sh.y,sh.z)); e=Vector((abs(elb.x),elb.y,elb.z)); w=Vector((abs(wr.x),wr.y,wr.z))
    d=(w-s).normalized(); return (p-s).dot(d)/((w-s).length/2)
outfit=spec["outfit"]; garments=[]
def finish(g,loose,sm,m,thick=.0016):
    smooth(g,sm); a=V(g)+normals(g)*loose; setV(g,a); push_out(g,restbvh,.006); g.data.materials.clear(); g.data.materials.append(m); g.data.polygons.foreach_set("material_index",np.zeros(len(g.data.polygons),'i')); garments.append(g); shade(g); return g
def widen(g,A,B,rad,side,t0=0.0):
    """push cloth out to a minimum radius around limb axis A->B (mirrored per side)"""
    a=V(g); 
    for sx in side:
        p=np.array([A.x*sx,A.y,A.z]); q=np.array([B.x*sx,B.y,B.z]); d=q-p; L=np.linalg.norm(d); d/=L; m=(a[:,0]*sx>0.02); rel=a-p; t=(rel@d)/L; on=m&(t>t0)&(t<1.25); ax=p+np.outer(t*L,d); rv=a-ax; rr=np.linalg.norm(rv,axis=1).clip(1e-5); w=np.clip((t-t0)/.25,0,1); tgt=np.maximum(rr,rad); new=ax+rv/rr[:,None]*(rr+(tgt-rr)*w)[:,None]; a[on]=new[on]
    setV(g,a)
def fabric(name,d):
    return mat(name,tuple(d["c"]),d.get("r",.85),pattern=d.get("p"),color2=tuple(d.get("c2",(.1,.1,.1))),scale=d.get("s",40),bump=d.get("b","micro_knit_front_N"),bump_s=d.get("bs",.25),bscale=d.get("bk",120))
bot=outfit["bottom"]; top=outfit["top"]
def waistband(h,sm):   # fitted waist, so the shirt falls over it without a step
    q=V(pants)
    for i,c in enumerate(q):
        t_=min(1,max(0,(c[2]-(waist-h))/(h*.85))); t_=t_*t_*(3-2*t_)
        if t_>0: h_,n_,_,d_=restbvh.find_nearest(Vector(c)); q[i]=c*(1-t_)+np.array(h_+n_*.004)*t_
    setV(pants,q); smooth(pants,sm)
if bot["kind"] in("trousers","jeans","shorts"):
    zc=ankle.z+.015 if bot["kind"]!="shorts" else knee.z-.02
    pants=cut("pants",lambda c: c.z<waist+.05 and c.z>zc-.05 and not is_arm(c),[(Vector((0,0,waist+.02)),Vector((0,0,1))),(Vector((0,0,zc)),Vector((0,0,-1)))])
    finish(pants,bot.get("loose",.016),20,fabric("pants",bot)); ab=lambda v: Vector((abs(v.x),v.y,v.z)); widen(pants,ab(hip),ab(knee),bot.get("rk",.082),(1,-1),.45); widen(pants,ab(knee),ab(ankle),bot.get("rk",.082)*.93,(1,-1),-.2); smooth(pants,4)
    waistband(.10,2)
elif bot["kind"]=="skirt":   # long skirt / gamis: lathe hull around both legs
    zs=np.linspace(waist+.02,ankle.z+.03,46); ring=72; vs=[]; b=rest[(rest[:,2]<waist+.06)&(np.abs(rest[:,0])<.36)]
    for i,z in enumerate(zs):
        s=b[np.abs(b[:,2]-z)<.03]; s=s[np.array([not is_arm(q) for q in s])] if z>hip.z-.2 else s
        rx=np.abs(s[:,0]).max()+.012; cy=(s[:,1].max()+s[:,1].min())/2; ry=(s[:,1].max()-s[:,1].min())/2+.014
        t=i/45; rx=max(rx,.17+.10*t); ry=max(ry,.12+.10*t)
        vs+= [(rx*math.cos(q),cy+ry*math.sin(q),z) for q in np.linspace(0,2*math.pi,ring,endpoint=False)]
    fs=[(i*ring+j,i*ring+(j+1)%ring,(i+1)*ring+(j+1)%ring,(i+1)*ring+j) for i in range(45) for j in range(ring)]
    pants=mesh_obj("pants",vs,fs); only(pants); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    dt=pants.modifiers.new("dt",'DATA_TRANSFER'); dt.object=body; dt.use_vert_data=True; dt.data_types_verts={'VGROUP_WEIGHTS'}; dt.vert_mapping='POLYINTERP_NEAREST'
    for g in body.vertex_groups: pants.vertex_groups.new(name=g.name)
    only(pants); bpy.ops.object.modifier_apply(modifier="dt"); m=pants.modifiers.new("arm",'ARMATURE'); m.object=arm; finish(pants,.0,3,fabric("pants",bot)); waistband(.20,8)
sl={"tee":.62,"polo":.62,"shirt":1.93,"half":.7,"long":1.95,"hoodie":1.97,"jacket":1.97}[top["kind"]]; cr_=float(bz_[(np.abs(bz_[:,0])<.012)&(bz_[:,2]>knee.z)][:,2].min()); hem=max(waist-top.get("len",.14),cr_+.012)
dirw=(Vector((abs(wr.x),wr.y,wr.z))-Vector((abs(sh.x),sh.y,sh.z))); cutp=Vector((abs(sh.x),sh.y,sh.z))+dirw*(sl/2); nb=nk+Vector((0,0,.030 if top["kind"] in("tee","long") else .048))
shirt=cut("shirt",lambda c: c.z>hem-.05 and (not is_arm(c) or arm_t(c)<sl+.1),
    [(cutp,dirw.normalized()),(mir(cutp),mir(dirw).normalized())])
nq=bz_[(np.abs(bz_[:,2]-(nk.z+.045))<.012)&(np.abs(bz_[:,0])<.14)]; NR=max(.05,float(np.percentile(np.abs(nq[:,0]),97))); nr=NR+(.011 if top["kind"] in("tee","long") else .010)   # collar: round opening around the neck
bm=bmesh.new(); bm.from_mesh(shirt.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if (lambda c: c.z>nk.z+.075 or (c.z>nk.z-.06 and math.hypot(c.x,(c.y-nk.y+.012)*.9)<nr))(f.calc_center_median())],context='FACES'); island(bm); bm.to_mesh(shirt.data); bm.free()
# hem: only trim the torso, not the hanging sleeves
bm=bmesh.new(); bm.from_mesh(shirt.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_center_median().z<hem and not is_arm(f.calc_center_median())],context='FACES'); island(bm); bm.to_mesh(shirt.data); bm.free()
finish(shirt,top.get("loose",.014)+(.008 if top["kind"] in("hoodie","jacket") else 0),22,fabric("shirt",top))
ab=lambda v: Vector((abs(v.x),v.y,v.z)); widen(shirt,ab(sh),ab(elb),top.get("ra",.068),(1,-1),.15)
if sl>1: widen(shirt,ab(elb),ab(wr),top.get("ra",.068)*(.80 if top["kind"]=="long" else .68),(1,-1),-.1)
smooth(shirt,3)
if bot["kind"]!="skirt": push_out(shirt,BVHTree.FromObject(pants,bpy.context.evaluated_depsgraph_get()),.004)
say("garments",[len(g.data.vertices) for g in garments])

# ---------- hijab
hij=None
if spec.get("hijab"):
    hd=joints["head"]; top_z=rest[:,2].max(); d=spec["hijab"]
    fv=rest[lv[ls[part==0]]]; lowz=nk.z-.13
    src=base.copy(); src.data=base.data.copy(); src.modifiers.clear(); col.objects.link(src); bm=bmesh.new(); bm.from_mesh(src.data)
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_center_median().z<lowz-.10 or arm_t(f.calc_center_median())>.35],context='FACES'); bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0); bm.to_mesh(src.data); bm.free()
    smooth(src,26,.6); b=V(src)+normals(src)*.013
    # fabric bridges the chin/neck hollow: add spheres there, then voxel remesh
    setV(src,b); only(src); shade(src)
    chin=chin_z()[1]
    bl=[((0,hd.y-.005,nk.z+.045),.078),((0,hd.y-.03,chin-.005),.058),((0,nk.y-.03,nk.z-.02),.10),((.07,nk.y,nk.z-.02),.085),((-.07,nk.y,nk.z-.02),.085),((0,hd.y+.05,hd.z+.03),.088)]
    objs=[src]
    for c,r in bl: bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=c,segments=24,ring_count=16); objs.append(bpy.context.object)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active=src; bpy.ops.object.join(); hij=src; hij.name="hijab"
    hij.vertex_groups.clear(); r=hij.modifiers.new("r",'REMESH'); r.mode='VOXEL'; r.voxel_size=.008; apply_all(hij); smooth(hij,14)
    # face opening: ellipse in front view
    brow=hd.z+ (top_z-hd.z)*.62; cz=(chin+.004+brow)/2; rz=(brow-chin-.004)/2; rx=.060
    bm=bmesh.new(); bm.from_mesh(hij.data)
    for it in range(1): bmesh.ops.delete(bm,geom=[f for f in bm.faces if (lambda c: (c.x/rx)**2+((c.z-cz)/rz)**2<1 and c.y<hd.y+.0)(f.calc_center_median())],context='FACES')
    zc=lowz+.0; bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=Vector((0,0,zc)),plane_no=Vector((0,.35,-1)).normalized(),clear_outer=True)
    seen=set(); best=[]
    for v in bm.verts:
        if v in seen: continue
        st=[v]; seen.add(v); c=[]
        while st:
            q=st.pop(); c.append(q)
            for e in q.link_edges:
                w=e.other_vert(q)
                if w not in seen: seen.add(w); st.append(w)
        if len(c)>len(best): best=c
    bs=set(best); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v not in bs],context='VERTS'); bm.to_mesh(hij.data); bm.free(); smooth(hij,6)
    push_out(hij,restbvh,.006); push_out(hij,BVHTree.FromObject(shirt,bpy.context.evaluated_depsgraph_get()),.006)
    w_=bdist0(hij,lambda c:c.y<hd.y+.03 and c.z>chin-.03,.032); q=V(hij)
    for i in np.where(w_>0)[0]:
        h_,n_,_,_=restbvh.find_nearest(Vector(q[i])); t_=min(1,w_[i]*1.25); q[i]=q[i]*(1-t_)+np.array(h_+n_*.0045)*t_
    setV(hij,q); smooth(hij,2,.4)
    for g in body.vertex_groups: hij.vertex_groups.new(name=g.name)
    dt=hij.modifiers.new("dt",'DATA_TRANSFER'); dt.object=body; dt.use_vert_data=True; dt.data_types_verts={'VGROUP_WEIGHTS'}; dt.vert_mapping='POLYINTERP_NEAREST'; only(hij); bpy.ops.object.modifier_apply(modifier="dt")
    m=hij.modifiers.new("arm",'ARMATURE'); m.object=arm; hij.data.materials.clear(); hij.data.materials.append(fabric("hijab",{**d,"b":"micro_weave_plain_normal","bs":.12})); garments.append(hij); shade(hij); say("hijab",len(hij.data.vertices))

# ---------- face mask
if spec.get("mask"):
    hd=joints["head"]; fv=rest[lv[ls[part==0]]]; nose,chin=chin_z(); tipy=nose[1]
    mk=base.copy(); mk.data=base.data.copy(); mk.modifiers.clear(); col.objects.link(mk); mk.name="mask"; bm=bmesh.new(); bm.from_mesh(mk.data); bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if e.verts[0].co.y<hd.y and e.verts[0].co.z>nk.z],cuts=1,use_grid_fill=True); bm.faces.ensure_lookup_table()
    def inm(c): return c.y<hd.y-.035 and abs(c.x)<.062 and chin-.006<c.z<nose[2]+.022-abs(c.x)*.22
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if not inm(f.calc_center_median()) or f.normal.y>.6],context='FACES'); bm.to_mesh(mk.data); bm.free()
    smooth(mk,30,.6); setV(mk,V(mk)+normals(mk)*.005); push_out(mk,restbvh,.0025); smooth(mk,6); push_out(mk,restbvh,.003); smooth(mk,2,.3); push_out(mk,restbvh,.0025); m=mk.modifiers.new("arm",'ARMATURE'); m.object=arm
    mk.data.materials.clear(); mk.data.materials.append(mat("mask",tuple(spec["mask"]),.9,bump="micro_weave_plain_normal",bump_s=.1)); mk.data.polygons.foreach_set("material_index",np.zeros(len(mk.data.polygons),'i')); shade(mk)
else: mk=None

# ---------- hair fitted from its groom head through shared head UVs
hairs=[]
def fit_hair(files,atlas,name,color,rough=.42):
    REF=getattr(fit_hair,"ref",None)
    if REF is None:
        REF={}
        for hname in("MH_Groom_Head","SKM_Groom_Head_Legacy02"):
            r=[o for o in imp(f"{O}/heads/{hname}.fbx")]; m=[o for o in r if o.type=='MESH'][0]; co=V(m)@np.array(m.matrix_world.to_3x3()).T+np.array(m.matrix_world.translation); l=loops(m.data); u=uvs(m.data); e_=np.empty(len(m.data.edges)*2,'i'); m.data.edges.foreach_get('vertices',e_); e_=e_.reshape(-1,2); lb=np.arange(len(co))
            while True:
                q=np.minimum(lb[e_[:,0]],lb[e_[:,1]]); nw=lb.copy(); np.minimum.at(nw,e_[:,0],q); np.minimum.at(nw,e_[:,1],q); nw=nw[nw]
                if (nw==lb).all(): break
                lb=nw
            big=np.bincount(lb).argmax(); kp=lb[l]==big; l=l[kp]; u=u[kp]; REF[hname]=(co,l,u)
            for o in r: bpy.data.objects.remove(o)
        fit_hair.ref=REF
    out=[]
    for f in files:
        hs=[o for o in imp(f"{O}/hair/{f}.fbx")]
        for o in hs:
            if o.type!='MESH' or o.name.startswith("UCX"): bpy.data.objects.remove(o); continue
            mw=o.matrix_world.copy(); o.parent=None; o.matrix_world=mw; only(o); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
            u0=o.data.uv_layers.get("UVmap_0") or o.data.uv_layers[0]; keep_=u0.name
            for nm_ in [l_.name for l_ in o.data.uv_layers if l_.name!=keep_]: o.data.uv_layers.remove(o.data.uv_layers[nm_])
            o.data.uv_layers[0].name="HairUV"; out.append(o)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in out]; bpy.context.view_layer.objects.active=out[0]; bpy.ops.object.join() if len(out)>1 else None; h=bpy.context.view_layer.objects.active
    hv=V(h); z=hv[:,2].max(); 
    def score(n):
        c=REF[n][0]; kd=KDTree(len(c)); [kd.insert(Vector(p),i) for i,p in enumerate(c)]; kd.balance(); return np.median([kd.find(Vector(p))[2] for p in hv[::max(1,len(hv)//300)]])
    ref=min(REF,key=score); rc,rl,ru=REF[ref]
    # correspondences: match reference head verts to this person's head verts through UV
    tl=np.unique(lv[(UV[:,0]<=1)&(lv<30455+11977)&(lv>=30455)]); tuv={}
    sel=(lv>=30455)&(lv<42432); tu=UV[sel]; tv=lv[sel]; kd=KDTree(len(tu)); [kd.insert(Vector((q[0],q[1],0)),i) for i,q in enumerate(tu)]; kd.balance()
    hz=rc[:,2].max(); step=max(1,len(rl)//9000); A=[];B=[]
    zc=hz-.26
    for i in range(0,len(rl),step):
        p=rc[rl[i]]
        if p[2]<zc or ru[i,0]>1: continue
        q,j,d=kd.find(Vector((ru[i,0],ru[i,1],0)))
        if d<.004: A.append(p);B.append(rest[tv[j]])
    A=np.array(A);B=np.array(B); X=np.c_[A,np.ones(len(A))]
    M,_,_,_=np.linalg.lstsq(X,B,rcond=None); res=B-X@M
    for _ in range(2): ok=np.linalg.norm(res,axis=1)<np.percentile(np.linalg.norm(res,axis=1),92); M,_,_,_=np.linalg.lstsq(X[ok],B[ok],rcond=None); res=B-X@M
    A2=A[ok]; R2=res[ok]; kd=KDTree(len(A2)); [kd.insert(Vector(p),i) for i,p in enumerate(A2)]; kd.balance()
    nv=np.c_[hv,np.ones(len(hv))]@M
    for i,p in enumerate(hv):
        nn=kd.find_n(Vector(p),6); w=np.array([1/(d*d+1e-5) for _,_,d in nn]); w/=w.sum(); nv[i]+= (R2[[j for _,j,_ in nn]]*w[:,None]).sum(0)*math.exp(-(nn[0][2]/.06)**2)
    setV(h,nv); h.name=name; h.vertex_groups.clear()
    for g in ("head",): vg=h.vertex_groups.new(name=g); vg.add(list(range(len(nv))),1,'REPLACE')
    if "L_Straight" in files[0] or "M_" in files[0][:7]:   # long hair follows neck/chest below the jaw
        ng=h.vertex_groups.new(name="spine_05"); jz=joints["head"].z
        for i,p in enumerate(nv):
            t=min(1,max(0,(jz-p[2])/.16)); 
            if t>0: h.vertex_groups["head"].add([i],1-t,'REPLACE'); ng.add([i],t,'REPLACE')
    m=h.modifiers.new("arm",'ARMATURE'); m.object=arm
    while len(h.data.uv_layers)>1: h.data.uv_layers.remove(h.data.uv_layers[-1])
    h.data.uv_layers[0].name="HairUV"
    im=bpy.data.images.load(f"{O}/hair/{atlas}_CardsAtlas_Attribute.png",check_existing=True); im.colorspace_settings.name='Non-Color'
    mt=bpy.data.materials.new(f"{PID}_{name}"); mt.use_nodes=True; nt=mt.node_tree; b=nt.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value=(*color,1); b.inputs["Roughness"].default_value=rough; t=nt.nodes.new("ShaderNodeTexImage"); t.image=im; u=nt.nodes.new("ShaderNodeUVMap"); u.uv_map="HairUV"; nt.links.new(u.outputs[0],t.inputs[0]); s=nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(t.outputs[0],s.inputs[0]); nt.links.new(s.outputs[0],b.inputs["Alpha"]); mt["atlas"]=atlas
    h.data.materials.clear(); h.data.materials.append(mt); hairs.append(h); h["ref"]=ref; say(name,ref,"corr",len(A),"rms mm",round(float(np.sqrt((res[ok]**2).sum(1).mean())*1000),2),len(h.data.polygons)); return h
hc=tuple(spec.get("hairc",(.012,.009,.008)))
if spec.get("hair") and not hij:
    H=spec["hair"]; fs=[f[:-4] for f in sorted(os.listdir(O+"/hair")) if f.startswith(H+"_CardsMesh") and f.endswith(f"LOD{spec.get('hlod',2)}.fbx")]; fit_hair(fs,H,"hair",hc)
fit_hair([spec.get("brows","Eyebrows_M_Natural")+"_CardsMesh_Group0_LOD1"],spec.get("brows","Eyebrows_M_Natural"),"brows",(.022,.015,.011),.7)
if spec.get("goatee"): fit_hair(["Goatee_M_Soulpatch_CardsMesh_Group0_LOD1"],"Goatee_M_Soulpatch","goatee",hc,.6)
if spec.get("mustache"): fit_hair([spec["mustache"]+"_CardsMesh_Group0_LOD1"],spec["mustache"],"mustache",hc,.6)

# scalp shadow painted into the skin where hair roots sit, so no bald scalp shows between cards
if spec.get("hair") and not hij:
    kd=KDTree(len(hairs[0].data.vertices)); [kd.insert(v.co,i) for i,v in enumerate(hairs[0].data.vertices)]; kd.balance()
    sel=np.where((lv>=30455)&(lv<42432))[0]; mask=np.zeros((1024,1024),'f'); cache={}
    for i in sel:
        v=lv[i]
        if v not in cache:
            p=rest[v]; n_=len(kd.find_range(Vector(p),.011)) if p[2]>joints['head'].z+.02 else 0; cache[v]=max(0,min(1,(n_-14)/22))
    from math import floor
    tl=sel.reshape(-1,3) if len(sel)%3==0 else sel[:len(sel)//3*3].reshape(-1,3)
    for tri in tl:
        w=np.array([cache[lv[i]] for i in tri]); 
        if w.max()<=0: continue
        p=UV[tri]*1024; lo=np.floor(p.min(0)).astype(int).clip(0,1023); hi=np.ceil(p.max(0)).astype(int).clip(0,1023); xs,ys=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1)); d=(p[1,1]-p[2,1])*(p[0,0]-p[2,0])+(p[2,0]-p[1,0])*(p[0,1]-p[2,1])
        if abs(d)<1e-6: continue
        l0=((p[1,1]-p[2,1])*(xs-p[2,0])+(p[2,0]-p[1,0])*(ys-p[2,1]))/d; l1=((p[2,1]-p[0,1])*(xs-p[2,0])+(p[0,0]-p[2,0])*(ys-p[2,1]))/d; l2=1-l0-l1; ins=(l0>-.2)&(l1>-.2)&(l2>-.2); val=l0*w[0]+l1*w[1]+l2*w[2]; mask[ys[ins],xs[ins]]=np.maximum(mask[ys[ins],xs[ins]],val[ins].clip(0,1))
    a=a*(1-.88*mask[...,None])+np.array(hc,'f')*1.2*.88*mask[...,None]; say("scalp",round(float(mask.mean()),3))
faceimg.pixels.foreach_set(np.dstack([a,np.ones((1024,1024),'f')]).ravel().astype('f')); faceimg.update(); faceimg.pack()
# eye texture: sclera + brown iris, UV centred
n=256; yy,xx=np.mgrid[0:n,0:n]; r=np.hypot(xx-n/2,yy-n/2)/n; rs=np.random.RandomState(1); e=np.ones((n,n,4),'f'); e[...,:3]=np.array([.60,.54,.50])*(1-.35*np.clip((r-.2)/.3,0,1))[...,None]; ang=np.arctan2(yy-n/2,xx-n/2); fib=.75+.25*np.sin(ang*37+rs.rand()*6)*np.sin(ang*61); iris=r<.135; e[iris,:3]=(np.array([.055,.024,.011])*fib[...,None])[iris]; e[(r>.118)&(r<.14),:3]*=.35; e[r<.05,:3]=.002
eimg=bpy.data.images.new(PID+"_eye",n,n,float_buffer=True); eimg.colorspace_settings.name='Linear Rec.709'; eimg.pixels.foreach_set(e.ravel()); eimg.pack()
me.materials.clear()
for m in(mat("face",img=faceimg,rough=.46),mat("skin",img=bimg,tint=tint,rough=.5),mat("teeth",(.35,.3,.26),.3),mat("eye",img=eimg,rough=.06)): me.materials.append(m)
me.polygons.foreach_set("material_index",np.minimum(part,3).astype('i'))

# ---------- pose
P=arm.pose.bones; upd=bpy.context.view_layer.update
def hp(n): return (arm.matrix_world@P[n].matrix).translation
def rotw(n,q):
    b=P[n]; m=b.matrix.copy(); t=m.translation.copy(); b.matrix=Matrix.Translation(t)@q.to_matrix().to_4x4()@Matrix.Translation(-t)@m; upd()
def R(ax,deg): return Quaternion(Vector(ax),math.radians(deg))
def aim(n,child,d): c=(hp(child)-hp(n)); rotw(n,c.rotation_difference(Vector(d)))
def limb(a,b,c,target,pole):
    A=hp(a); T=Vector(target); l1=(hp(b)-A).length; l2=(hp(c)-hp(b)).length; d=T-A; L=min(d.length,(l1+l2)*.995); d.normalize(); x=(l1*l1-l2*l2+L*L)/(2*L); hh=math.sqrt(max(0,l1*l1-x*x)); pv=Vector(pole); pv=(pv-d*pv.dot(d)).normalized(); E=A+d*x+pv*hh; aim(a,b,E-A); aim(b,c,A+d*L-hp(b))
FING=("index","middle","ring","pinky")
def palm(s):   # (finger dir, flex axis so that +angle curls toward the palm, palm normal)
    h=hp("hand_"+s); f=(hp("middle_01_"+s)-h).normalized(); side=(hp("pinky_01_"+s)-hp("index_01_"+s)).normalized(); n=f.cross(side)*(1 if s=="l" else -1); return f,side,n.normalized()
def curl(s,amt,thumb=20):
    f,side,n=palm(s)
    for i,nm in enumerate(FING):
        for j,kf in((1,.8),(2,1.1),(3,.7)):
            b=f"{nm}_0{j}_{s}"; f0,sd,nn=palm(s); q=R(sd,amt*kf*(1+.08*i)); t=(hp(f"{nm}_0{min(j+1,3)}_{s}")-hp(b)) if j<3 else f; test=q@t; 
            if test.dot(nn*CURL[s])<t.dot(nn*CURL[s]): q=q.inverted()
            rotw(b,q)
def hand_to(s,fdir,pdir):
    """orient the hand: fingers along fdir, palm facing pdir"""
    f,sd,n=palm(s); n=n*CURL[s]; fd=Vector(fdir).normalized(); pd=Vector(pdir); pd=(pd-fd*pd.dot(fd)).normalized()
    A=Matrix((f,(n-f*n.dot(f)).normalized(),f.cross((n-f*n.dot(f)).normalized()))).transposed(); B=Matrix((fd,pd,fd.cross(pd))).transposed(); rotw("hand_"+s,(B@A.inverted()).to_quaternion())
upd(); CURL={}
for s in "lr":   # palm side = where the thumb tip leans relative to the finger plane
    f,sd,n=palm(s); CURL[s]=1 if (hp("thumb_03_"+s)-hp("index_01_"+s)).dot(n)>0 else -1
footrest={s:(arm.matrix_world@P["foot_"+s].matrix).to_quaternion() for s in "lr"}
pose=spec["pose"]; jt=lambda a: rng.uniform(-a,a); props=[]; sit=pose.startswith("sit")
if sit:
    P["pelvis"].matrix=Matrix.Translation(Vector((0,.0,SEAT+.105*k/ .95))-hp("pelvis"))@P["pelvis"].matrix; upd(); rec=spec.get("recline",9)
    rotw("pelvis",R((1,0,0),-rec)); rotw("spine_01",R((1,0,0),4)); rotw("spine_03",R((1,0,0),rec*.7))
    sp=spec.get("spread",.10 if spec["sex"]=="f" else .24); cross=spec.get("cross")
    fy=-.47*k/.95
    for s,x in(("l",1),("r",-1)):
        yy2=fy+jt(.05); tx=hp("thigh_"+s).x+x*sp*.38+jt(.01); limb("thigh_"+s,"calf_"+s,"foot_"+s,(tx,yy2,joints["foot_l"].z+.012),(x*sp*.9,-1,.75))
        rotw("foot_"+s,footrest[s]@(arm.matrix_world@P["foot_"+s].matrix).to_quaternion().inverted()); rotw("foot_"+s,R((0,0,1),x*(6+20*sp)))
else:
    lean=jt(2); rotw("pelvis",R((0,1,0),lean)); rotw("spine_01",R((0,1,0),-lean*1.4))
    for s,x in(("l",1),("r",-1)):
        limb("thigh_"+s,"calf_"+s,"foot_"+s,(x*(.12+rng.random()*.05),jt(.06),joints["foot_l"].z+.012),(x*.15,-1,.1)); rotw("foot_"+s,footrest[s]@(arm.matrix_world@P["foot_"+s].matrix).to_quaternion().inverted()); rotw("foot_"+s,R((0,0,1),x*10))
chest=hp("spine_05"); 
def box(name,size,loc,rot,m,bev=.006):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object; o.name=name; o.scale=size; o.rotation_mode='QUATERNION'; o.rotation_quaternion=rot; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); b=o.modifiers.new("b",'BEVEL'); b.width=bev; b.segments=3; o.data.materials.append(m); shade(o); props.append(o); return o
def phone(c,look):
    d=(Vector(look)-Vector(c)).normalized(); up=Vector((0,0,1)); xa=up.cross(d).normalized(); za=d.cross(xa); q=Matrix((xa,za,d)).transposed().to_quaternion()
    box("phone",(.074,.156,.009),c,q,mat("phone",(.02,.02,.022),.3),.004); s=box("screen",(.068,.148,.0008),Vector(c)+d*.0052,q,mat("screen",tuple(spec.get("screen",(.55,.68,.9))),.2,emit=2.2),.0003)
p=pose.split("_",1)[1] if "_" in pose else pose; hx=.0
if "phone" in p:
    two="two" in p; one="l" if rng.random()<.35 else "r"; pc=Vector((0 if two else (.05 if one=="l" else -.05),chest.y-.27*k,chest.z-(.10 if sit else .02)*k)); head_look=pc
    for s,x in(("l",1),("r",-1)):
        if two or s==one:
            w=pc+Vector((x*(.075 if two else .03),.055,-.095)); limb("upperarm_"+s,"lowerarm_"+s,"hand_"+s,w,(x*.55,.5,-1)); hand_to(s,(-x*.30,-.55,.85),(-x*.55,.35,.3)); curl(s,38 if two else 44)
        else:
            t=hp("calf_"+s).lerp(hp("thigh_"+s),.45)+Vector((-x*.02,-.02,.105)) if sit else hp("thigh_"+s)+Vector((x*(TORSO+.02),-.03,-.10)); limb("upperarm_"+s,"lowerarm_"+s,"hand_"+s,t,(x*.8,.6,-.2)); hand_to(s,(-x*.35,-1,-.12) if sit else (0,-.1,-1),(0,.05,-1) if sit else (-x,0,0)); curl(s,16)
    phone(pc,hp("head")+Vector((0,-.05,.06)))
elif "lap" in p or "bag" in p or "sleep" in p:
    tq=bz_[(np.abs(bz_[:,0])<.10)&(bz_[:,2]>joints["pelvis"].z)&(bz_[:,2]<joints["pelvis"].z+.25)]; BAGY=chest.y+min(-.10,float(tq[:,1].min())-float(arm.data.bones["spine_05"].head_local.y if "spine_05" not in joints else joints["spine_05"].y)-.01)-(spec.get("bag") or {}).get("size",(.28,.13,.35))[1]/2-.02
    for s,x in(("l",1),("r",-1)):
        if "bag" in p and spec.get("bag"):
            sy_=spec["bag"].get("size",(.28,.13,.35)); limb("upperarm_"+s,"lowerarm_"+s,"hand_"+s,Vector((x*.105,BAGY-sy_[1]/2-.050,SEAT+.13+sy_[2]*(.50 if s=="l" else .38))),(x*.9,.3,-.5)); hand_to(s,(-x*1,.10,-.05),(0,1,-.05)); curl(s,14); continue
        t=Vector((x*.055,chest.y-.23*k,SEAT+(.215 if "bag" not in p else .30)+(.02 if s=="l" else 0))); limb("upperarm_"+s,"lowerarm_"+s,"hand_"+s,t,(x*.9,.5,-.4)); hand_to(s,(-x*.9,-.45,-.10),(0,.15,-1)); curl(s,24)
elif "cross" in p:
    for s,x in(("l",1),("r",-1)):
        t=Vector((-x*.10,chest.y-(.215 if s=="l" else .175)*k,chest.z-.13)); limb("upperarm_"+s,"lowerarm_"+s,"hand_"+s,t,(x*.9,-.2,-.8)); hand_to(s,(-x,.25,.12),(0,1,.1)); curl(s,22)
elif "guard" in p:   # at ease, one hand over the other in front of the belt
    tq=bz_[(np.abs(bz_[:,0])<.10)&(np.abs(bz_[:,2]-joints["pelvis"].z)<.06)]; fy=float(tq[:,1].min())
    for s,x in(("l",1),("r",-1)): limb("upperarm_"+s,"lowerarm_"+s,"hand_"+s,Vector((x*.085,fy-(.055 if s=="l" else .085),hp("pelvis").z+(.03 if s=="l" else .01))),(x*.9,.5,-.3)); hand_to(s,(-x*.9,-.05,-.45),(0,1,-.1)); curl(s,24)
elif "strap" in p or "pole" in p:
    s=spec.get("hand","r"); x=1 if s=="l" else -1; o2="r" if s=="l" else "l"; tgt=Vector(spec["grip"]); limb("upperarm_"+s,"lowerarm_"+s,"hand_"+s,tgt+Vector((0,.02,-.085)),(x*.8,-.7,-.3)); hand_to(s,(0,-.12,1),(0,-1,0)); curl(s,72)
    if "phone2" in p:
        pc=Vector((.04*-x,chest.y-.27*k,chest.z-.03)); limb("upperarm_"+o2,"lowerarm_"+o2,"hand_"+o2,pc+Vector((-x*.03,.055,-.095)),(-x*.55,.5,-1)); hand_to(o2,(x*.30,-.55,.85),(x*.55,.35,.3)); curl(o2,44); phone(pc,hp("head")+Vector((0,-.05,.06)))
    else: limb("upperarm_"+o2,"lowerarm_"+o2,"hand_"+o2,hp("thigh_"+o2)+Vector((-x*(TORSO+.02),-.03,-.12)),(-x*.5,.8,-.2)); hand_to(o2,(0,-.12,-1),(x,0,0)); curl(o2,26)
pitch,yaw,roll=spec.get("head",(30,0,0) if "phone" in p else (8,0,0)); 
for b,w in(("neck_01",.35),("neck_02",.3),("head",.35)): rotw(b,R((1,0,0),pitch*w)); rotw(b,R((0,0,1),yaw*w)); rotw(b,R((0,1,0),roll*w))
say("posed","feet",[round(hp("foot_"+s).z,3) for s in "lr"],"head",[round(x,2) for x in hp("head")])
if os.environ.get("KRL_RIG"):   # skeleton + skin weights in the final pose, for live animation in the browser
    KEEP=["pelvis","spine_01","spine_03","spine_05","neck_01","head"]+[f"{b}_{s}" for s in "lr" for b in("clavicle","upperarm","lowerarm","hand","thigh","calf","foot","ball")]+[f"{f}_0{i}_{s}" for s in "lr" for f in("thumb","index","middle","ring","pinky") for i in(1,2,3)]
    bones=arm.data.bones; KEEP=[b for b in KEEP if b in bones]; ki={b:i for i,b in enumerate(KEEP)}
    def up_(b):
        while b is not None and b.name not in ki: b=b.parent
        return ki[b.name] if b is not None else 0
    par=[-1 if bones[b].parent is None or b=="pelvis" else up_(bones[b].parent) for b in KEEP]; gm={g.index:(up_(bones[g.name]) if g.name in bones else 0) for g in body.vertex_groups}
    vw=np.zeros((len(body.data.vertices),len(KEEP)),'f')
    for v in body.data.vertices:
        for g in v.groups: vw[v.index,gm[g.group]]+=g.weight
    vw/=vw.sum(1,keepdims=True).clip(1e-6); dg=bpy.context.evaluated_depsgraph_get(); m_=body.evaluated_get(dg).to_mesh(); pv=np.empty(len(m_.vertices)*3,'f'); m_.vertices.foreach_get("co",pv); pv=pv.reshape(-1,3)
    if len(pv)!=len(vw): raise SystemExit("rig: vertex count changed")
    J_=np.array([tuple(hp(b)) for b in KEEP],'f'); T_=np.array([tuple((arm.matrix_world@P[b].matrix).to_3x3()@Vector((0,1,0))) for b in KEEP],'f'); ey=pv[45884:46608]; er=rest[45884:46608]
    eyes=np.array([(ey[(er[:,0]*x)>0].max(0)+ey[(er[:,0]*x)>0].min(0))/2 for x in(1,-1)],'f'); hm=np.array((arm.matrix_world@P["head"].matrix@arm.data.bones["head"].matrix_local.inverted()).to_3x3(),'f')
    os.makedirs(OUTD,exist_ok=True); np.savez_compressed(f"{OUTD}/{PID}.npz",v=pv,w=vw.astype('f2'),j=J_,dir=T_,par=np.array(par),names=np.array(KEEP),eyes=eyes,headrot=hm); say("rig",len(KEEP),"bones"); raise SystemExit(0)

# ---------- cloth: start skinned into the pose, remember the standing shape, let it settle
SETTLE=int(os.environ.get("KRL_SETTLE","40")); sc.gravity=(0,0,-9.81)
def bdist(g,test,rad=.035):   # 1 near chosen hem verts, fading out (rest pose)
    bm=bmesh.new(); bm.from_mesh(g.data); pts=[v.co.copy() for v in bm.verts if v.is_boundary and test(v.co)]; bm.free(); kd=KDTree(max(1,len(pts))); [kd.insert(p,i) for i,p in enumerate(pts)]; kd.balance(); q=V(g); return np.array([max(0,1-kd.find(Vector(p))[2]/rad) if pts else 0 for p in q])
RESTV={g.name:V(g).copy() for g in garments}
PIN={pants.name:bdist(pants,lambda c:c.z>waist-.05,.05),shirt.name:np.maximum(bdist(shirt,lambda c:c.z>nk.z-.10 and abs(c.x)<.12,.045),np.clip((RESTV[shirt.name][:,2]-(sh.z+.005))/.03,0,1))}
if hij: q=RESTV["hijab"]; PIN["hijab"]=np.maximum(bdist(hij,lambda c:c.z>nk.z+.03,.03),np.clip((q[:,2]-joints["head"].z-.03)/.05,0,1))
simd={};LB={}
for g in [body]+garments+([mk] if mk else [])+hairs: apply_all(g)
def evalV(g):
    dg=bpy.context.evaluated_depsgraph_get(); m=g.evaluated_get(dg).to_mesh(); q=np.empty(len(m.vertices)*3,'f'); m.vertices.foreach_get("co",q); return q.reshape(-1,3).copy()
colb=body.copy(); colb.data=body.data.copy(); colb.name="collider"; col.objects.link(colb); bm=bmesh.new(); bm.from_mesh(colb.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[f for f in bm.faces if part[f.index]>1],context='FACES'); bm.to_mesh(colb.data); bm.free(); dm=colb.modifiers.new("d",'DECIMATE'); dm.ratio=.35; apply_all(colb)
def collide(o,th=.003): o.modifiers.new("c",'COLLISION'); o.collision.thickness_outer=th; o.collision.cloth_friction=15
collide(colb)
def settle(g,stiff,bend,under=()):
    bb_=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get()); push_soft(g,bb_,.006); [push_soft(g,BVHTree.FromObject(u,bpy.context.evaluated_depsgraph_get()),.006,24) for u in under]; smooth(g,2,.4); push_soft(g,bb_,.005)
    if sit: q=V(g); m_=(q[:,1]>-.21)&(q[:,1]<.3)&(q[:,2]<SEAT+.003)&(q[:,2]>SEAT-.13); q[m_,2]=SEAT+.003; setV(g,q)
    LB[g.name]=V(g).copy(); g.shape_key_add(name="Basis"); k_=g.shape_key_add(name="rest"); k_.data.foreach_set("co",RESTV[g.name].ravel()); k_.value=0
    vg=g.vertex_groups.new(name="PIN"); [vg.add([i],float(w),'REPLACE') for i,w in enumerate(PIN[g.name]) if w>0]; m=g.modifiers.new("cloth",'CLOTH'); s_=m.settings; s_.quality=6; s_.mass=.2; s_.tension_stiffness=s_.compression_stiffness=stiff; s_.shear_stiffness=stiff*.3; s_.bending_stiffness=bend; s_.air_damping=4; s_.vertex_group_mass="PIN"; s_.pin_stiffness=1; s_.rest_shape_key=k_; m.collision_settings.distance_min=.004; m.collision_settings.collision_quality=3; m.point_cache.frame_start=1; m.point_cache.frame_end=SETTLE; sc.frame_start=1; sc.frame_end=SETTLE
    for f in range(1,SETTLE+1): sc.frame_set(f)
    simd[g.name]=evalV(g); g.modifiers.clear(); g.shape_key_clear(); sc.frame_set(1); mv=np.linalg.norm(simd[g.name]-LB[g.name],axis=1); say(g.name,"settled; moved p50/p99/max",[round(float(x),3) for x in np.percentile(mv,(50,99,100))])
settle(pants,bot.get("stiff",14),bot.get("bend",.5)); collide(pants); settle(shirt,10,top.get("bend",.3),(pants,))
bb0=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
pants.modifiers.clear()
for g in(pants,shirt):   # where the sim tunnelled into the body or tore away, go back to the skinned position
    q=simd[g.name]; l=LB[g.name]; bad=0; w=np.zeros(len(q))
    for i,c in enumerate(q):
        h,n,_,d=bb0.find_nearest(Vector(c)); 
        if (Vector(c)-h).dot(n)<-.004 or d>.16 or np.linalg.norm(c-l[i])>(.30 if spec["outfit"]["bottom"]["kind"]=="skirt" else .11): w[i]=1
    e=np.empty(len(g.data.edges)*2,'i'); g.data.edges.foreach_get("vertices",e); e=e.reshape(-1,2)
    for _ in range(14): t=w.copy(); np.maximum.at(t,e[:,0],w[e[:,1]]*.88); np.maximum.at(t,e[:,1],w[e[:,0]]*.88); w=t
    w=w*w*(3-2*w); setV(g,q*(1-w)[:,None]+l*w[:,None]); smooth(g,10,.5,np.clip(w*(1-w)*5+.25*w,0,1)); push_out(g,bb0,.005); say(g.name,"repaired",int((w>.99).sum()))
if sit:
    for g in(pants,shirt): q=V(g); m_=(q[:,1]>-.21)&(q[:,1]<.3)&(q[:,2]<SEAT+.003)&(q[:,2]>SEAT-.13); q[m_,2]=SEAT+.003; setV(g,q)
bb=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
def crease(g,amp,base,gap,under=()):
    smooth(g,3,.45); RESTV[g.name],LB[g.name]=finer(g,RESTV[g.name],LB[g.name]); shade(g); folds(g,RESTV[g.name].astype('d'),LB[g.name].astype('d'),amp,base,sum(map(ord,PID+g.name))); [push_soft(g,u,gp_,30) for u,gp_ in under]; push_soft(g,bb,gap); smooth(g,2,.3); g.data.update()
bk_=bot["kind"]; crease(pants,.0130 if bk_!="skirt" else .010,.0030 if bk_!="skirt" else .0090,.003)
if bk_!="skirt": q=V(pants); nq_=normals(pants); f_=np.clip((RESTV["pants"][:,2]-(waist-.07))/.06,0,1)*.006; setV(pants,q-nq_*f_[:,None]); push_soft(pants,bb,.0015)
pb_=BVHTree.FromObject(pants,bpy.context.evaluated_depsgraph_get()); stiff_={"jacket":.75,"tee":1.0}.get(top["kind"],1.1)*(.3 if spec.get("vest") else 1); crease(shirt,.0140*stiff_,.0042*min(1,stiff_),.004,((pb_,.0035),))
if sit:
    for g in(pants,shirt): q=V(g); m_=(q[:,1]>-.21)&(q[:,1]<.3)&(q[:,2]<SEAT+.003)&(q[:,2]>SEAT-.13); q[m_,2]=SEAT+.003; setV(g,q)
say("folds",len(shirt.data.vertices),len(pants.data.vertices))
if hij:
    collide(shirt); settle(hij,6,.08,(shirt,)); shirt.modifiers.clear(); mv=np.linalg.norm(simd["hijab"]-LB["hijab"],axis=1); setV(hij,np.where((mv<.14)[:,None],simd["hijab"],LB["hijab"])); crease(hij,.0065,.0052,.004,((BVHTree.FromObject(shirt,bpy.context.evaluated_depsgraph_get()),.004),))

# ---------- shoes from the posed feet
sh_s=spec.get("shoes",{"kind":"sneaker","c":(.05,.05,.055)}); bv=V(body); fv=rest
for s,x in(("l",1),("r",-1)):
    idx=np.where((fv[:,2]<ankle.z+(.035 if sh_s["kind"]!="sandal" else .0))&(fv[:,0]*x>0)&(np.arange(len(fv))<30455))[0]; pts=bv[idx]; flo=pts[:,2].min()
    if sh_s["kind"]!="sandal":
        keep=set(idx.tolist()); o=body.copy(); o.data=body.data.copy(); o.name="shoe_"+s; col.objects.link(o); bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.index not in keep],context='VERTS'); bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0); bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); bm.to_mesh(o.data); bm.free(); o.vertex_groups.clear(); setV(o,V(o)+normals(o)*.011)
        r=o.modifiers.new("r",'REMESH'); r.mode='VOXEL'; r.voxel_size=.006; apply_all(o); smooth(o,16,.6); a=V(o); a[:,2]=np.maximum(a[:,2],flo-.012); setV(o,a); o.data.materials.clear(); o.data.materials.append(mat("shoe",tuple(sh_s["c"]),.6,bump="micro_weave_plain_normal",bump_s=.2)); shade(o); props.append(o)
    # sole: hull of the footprint
    P2=pts[pts[:,2]<flo+.03][:,:2]; ctr=P2.mean(0); q_=sorted(map(tuple,P2.tolist())); H_=[]
    for seq in(q_,q_[::-1]):
        c_=[]
        for p_ in seq:
            while len(c_)>1 and (c_[-1][0]-c_[-2][0])*(p_[1]-c_[-2][1])-(c_[-1][1]-c_[-2][1])*(p_[0]-c_[-2][0])<=0: c_.pop()
            c_.append(p_)
        H_+=c_[:-1]
    H_=np.array(H_); nx=np.roll(H_,-1,0); sl_=np.linalg.norm(nx-H_,axis=1); cs=np.r_[0,np.cumsum(sl_)]; hull=[]
    for t_ in np.linspace(0,cs[-1],44,endpoint=False): i_=min(np.searchsorted(cs,t_,'right')-1,len(H_)-1); hull.append(H_[i_]+(nx[i_]-H_[i_])*((t_-cs[i_])/max(sl_[i_],1e-6)))
    hull=np.array(hull); hull=hull+(hull-ctr)/np.linalg.norm(hull-ctr,axis=1)[:,None]*(.011 if sh_s["kind"]!="sandal" else .004)
    for _ in range(2): hull=.5*hull+.25*(np.roll(hull,1,0)+np.roll(hull,-1,0))
    z0,z1=flo-.026,flo-(.004 if sh_s["kind"]=="sandal" else -.004); n=len(hull); vs=[(*p,z0) for p in hull]+[(*p,z1) for p in hull]; fs=[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]+[tuple(range(n,2*n)),tuple(reversed(range(n)))]; so=mesh_obj("sole_"+s,vs,fs); so.data.materials.append(mat("sole",tuple(sh_s.get("sole",(.55,.54,.5))),.8)); props.append(so)
    if sh_s["kind"]=="sandal":   # Y strap of a flip-flop
        toe=np.array(ctr); fd=(hull[np.argmin(hull[:,1])]-ctr); fd/=np.linalg.norm(fd); sd=np.array([-fd[1],fd[0]]); L=((P2-ctr)@fd).max(); cu=bpy.data.curves.new("strap",'CURVE'); cu.dimensions='3D'; cu.bevel_depth=.0045; tb=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
        for sg in(1,-1):
            sp=cu.splines.new('BEZIER'); pp=[ctr+fd*L*.62,ctr+fd*L*.35+sd*sg*.026,ctr-fd*L*.10+sd*sg*.042]; sp.bezier_points.add(2)
            for i,q in enumerate(pp):
                h=tb.ray_cast(Vector((q[0],q[1],flo+.16)),Vector((0,0,-1)))[0]; z=(h.z+.003) if h is not None and i<2 else flo+.004; sp.bezier_points[i].co=(q[0],q[1],z); sp.bezier_points[i].handle_left_type=sp.bezier_points[i].handle_right_type='AUTO'
        o=bpy.data.objects.new("strap_"+s,cu); col.objects.link(o); only(o); bpy.ops.object.convert(target='MESH'); o=bpy.context.object; o.data.materials.append(mat("strap",tuple(sh_s["c"]),.5)); shade(o); props.append(o)

if hij:
    bp_=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get()); rz_=RESTV["hijab"]; cz_=chin_z()[1]-.03; bm=bmesh.new(); bm.from_mesh(hij.data); bm.verts.ensure_lookup_table()
    ed=[e for e in bm.edges if e.is_boundary and all(rz_[v.index][2]>cz_ for v in e.verts)]; x_=bmesh.ops.extrude_edge_only(bm,edges=ed)["geom"]
    for v in x_:
        if isinstance(v,bmesh.types.BMVert): h_,n_,_,_=bp_.find_nearest(v.co); v.co=h_-n_*.003
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); bm.to_mesh(hij.data); bm.free(); shade(hij); say("hijab rim",len(ed))
# ---------- bag on the lap
bg=spec.get("bag")
if bg:
    bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object; o.name="bag"; sx,sy,sz=bg.get("size",(.28,.13,.35)); o.scale=(sx,sy,sz); bpy.ops.object.transform_apply(scale=True); b=o.modifiers.new("b",'BEVEL'); b.width=.05; b.segments=5; r=o.modifiers.new("r",'REMESH'); r.mode='VOXEL'; r.voxel_size=.010; apply_all(o); smooth(o,8)
    a=V(o); rs=np.random.RandomState(rng.randrange(999)); f=lambda p,s: np.sin(p@rs.randn(3)*s+rs.rand()*6); w=sum(f(a,s)/s for s in(14,22,35,50)); a=a+normals(o)*(w*.10)[:,None]; a[:,2]-= (1-np.abs(a[:,0])/sx*1.2)*.018*(a[:,2]>0); setV(o,a)
    if sit: o.rotation_euler=(math.radians(-62 if bg.get("flat") else -6),0,math.radians(jt(3))); o.location=(jt(.01),BAGY if "bag" in p else chest.y-.24*k,SEAT+(.21 if bg.get("flat") else .145+sz*.5))
    elif bg.get("back"): o.rotation_euler=(math.radians(4),0,0); o.location=(0,bv[(np.abs(bv[:,2]-chest.z)<.05)&(np.abs(bv[:,0])<.1)][:,1].max()+sy*.45,chest.z-.10)
    only(o); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); o.data.materials.append(mat("bag",tuple(bg["c"]),.88,bump="micro_weave_plain_normal",bump_s=.4)); shade(o); props.append(o)
    if sit and "bag" in p: 
        a=V(o); 
def ribbon(name,pts,w,m,off=.003,th=.0012,bv_=None):
    """flat strip lying on the shirt front: pts are (x,z), projected along +Y"""
    bv_=bv_ or BVHTree.FromObject(hij or shirt,bpy.context.evaluated_depsgraph_get()); vs=[]; Q=[]
    for (x0,z0),(x1,z1) in zip(pts,pts[1:]):
        n_=max(2,int(math.hypot(x1-x0,z1-z0)/.012)); Q+=[(x0+(x1-x0)*i/n_,z0+(z1-z0)*i/n_) for i in range(n_)]
    Q.append(pts[-1]); last=None; rows=[]
    for i,(x,z) in enumerate(Q):
        a_,b_=Q[max(0,i-1)],Q[min(len(Q)-1,i+1)]; d=math.hypot(b_[0]-a_[0],b_[1]-a_[1]) or 1; nx,nz=-(b_[1]-a_[1])/d,(b_[0]-a_[0])/d; row=[]
        for k_ in(-.5,.5):
            px,pz=x+nx*w*k_,z+nz*w*k_; h_=bv_.ray_cast(Vector((px,-1.5,pz)),Vector((0,1,0)))[0]
            row.append((px,(h_.y if h_ is not None else (last if last is not None else -.1))-off,pz)); last=row[-1][1]
        rows.append(row)
    ys_=np.array([[q[1] for q in r_] for r_ in rows]); 
    for _ in range(3): ys_[1:-1]=np.minimum(ys_[1:-1],(ys_[:-2]+ys_[2:])/2)      # bridges folds instead of dipping into them
    vs=[(q[0],float(ys_[i,j]),q[2]) for i,r_ in enumerate(rows) for j,q in enumerate(r_)]
    o=mesh_obj(name,vs,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(Q)-1)]); so=o.modifiers.new("s",'SOLIDIFY'); so.thickness=th; so.offset=0; apply_all(o); o.data.materials.clear(); o.data.materials.append(m); shade(o); props.append(o); return vs
if top["kind"] in("tee","long") and not hij:
    rz_=RESTV["shirt"]; bm=bmesh.new(); bm.from_mesh(shirt.data); bm.verts.ensure_lookup_table(); ed=[e for e in bm.edges if e.is_boundary and all(rz_[v.index][2]>nk.z-.12 and abs(rz_[v.index][0])<.15 for v in e.verts)]; cen=sum((v.co for e in ed for v in e.verts),Vector())/max(1,2*len(ed))
    for in_,up in((-.001,.004),(.007,.009),(.006,.003),(-.001,-.008)):
        g_=bmesh.ops.extrude_edge_only(bm,edges=ed)["geom"]; ed=[e for e in g_ if isinstance(e,bmesh.types.BMEdge) and all(v in g_ for v in e.verts) and len(e.link_faces)==1]
        for v in [v for v in g_ if isinstance(v,bmesh.types.BMVert)]: d=Vector((cen.x-v.co.x,cen.y-v.co.y,0)).normalized(); v.co+=d*in_+Vector((0,0,up))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); bm.to_mesh(shirt.data); bm.free(); shade(shirt)
SB0=BVHTree.FromObject(hij or shirt,bpy.context.evaluated_depsgraph_get())
hd_=arm.matrix_world@P["neck_01"].matrix.translation; zhem=float(V(shirt)[:,2].min()); zn=hd_.z-.055
if top["kind"] in("shirt","half","polo","jacket","hoodie") and not hij:
    # collar: stand + folded leaf grown from the neckline
    rz_=RESTV["shirt"]; bm=bmesh.new(); bm.from_mesh(shirt.data); bm.verts.ensure_lookup_table(); ed=[e for e in bm.edges if e.is_boundary and all(rz_[v.index][2]>nk.z-.10 and abs(rz_[v.index][0])<.14 for v in e.verts)]
    cen=sum((v.co for e in ed for v in e.verts),Vector())/max(1,2*len(ed)); front=lambda v:abs(math.atan2(v.co.x-cen.x,-(v.co.y-cen.y)))<.16
    if top["kind"]!="hoodie": ed=[e for e in ed if not all(front(v) for v in e.verts)]
    for up,out in {"hoodie":((.022,-.012),(.012,.016),(-.012,.022),(-.034,.012)),"jacket":((.030,-.010),(.022,-.002),(.003,.006),(-.020,.006))}.get(top["kind"],((.026,-.003),(.004,.010),(-.034,.012))):
        g_=bmesh.ops.extrude_edge_only(bm,edges=ed)["geom"]; ed=[e for e in g_ if isinstance(e,bmesh.types.BMEdge) and all(v in g_ for v in e.verts) and len(e.link_faces)==1]
        for v in [v for v in g_ if isinstance(v,bmesh.types.BMVert)]: d=Vector((v.co.x-cen.x,v.co.y-cen.y,0)).normalized(); v.co+=d*out+Vector((0,0,up))
    bm.to_mesh(shirt.data); bm.free(); shade(shirt)
    pc=tuple(min(1,q*1.12) for q in top["c"]); zb=max(zhem+.02,(SEAT+.17) if sit else 0) if top["kind"]!="polo" else zn-.13
    if top["kind"]=="jacket": ribbon("zip",[(0,zn+.02),(0,zb)],.016,mat("zip",(.03,.03,.03),.4),.003)
    if top["kind"] in("shirt","half","polo"): ribbon("placket",[(0,zn),(0,zb)],.030,fabric("placket",{**top,"c":pc}) ,.0025)
    bv_=BVHTree.FromObject(shirt,bpy.context.evaluated_depsgraph_get()); zz=zn-.03
    while zz>zb+.02 and top["kind"] in("shirt","half","polo"):
        h_=bv_.ray_cast(Vector((0,-1.5,zz)),Vector((0,1,0)))[0]
        if h_ is not None: bpy.ops.mesh.primitive_cylinder_add(radius=.0052,depth=.003,vertices=10,location=(0,h_.y-.006,zz),rotation=(math.pi/2,0,0)); o=bpy.context.object; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); o.name="button"; o.data.materials.append(mat("button",(.55,.53,.48),.3)); props.append(o)
        zz-=.085 if top["kind"]!="polo" else .05
if spec.get("vest"):
    rz_=RESTV["shirt"]; nR=len(rz_); bm=bmesh.new(); bm.from_mesh(shirt.data); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table(); orig=[f.index for f in bm.faces if all(v.index<nR for v in f.verts)]
    fr={}; 
    for i in orig:
        f=bm.faces[i]; c=Vector(np.mean([rz_[v.index] for v in f.verts],0)); 
        if abs(c.x)<abs(sh.x)+.012 and not (arm_t(c)>.02 and is_arm(c)) and not (c.y<nk.y-.01 and c.z>nk.z-.17 and abs(c.x)<.012+(c.z-nk.z+.17)*.36): fr[i]=c
    zlo=min(c.z for c in fr.values()); zm=nk.z-.27
    vm=[mat("vest",(.92,.13,.015),.6),mat("vesto",(.60,.80,.03),.6),mat("vestr",(.60,.80,.03),.5)]; V0=normals(shirt); co_=V(shirt); used=sorted({v.index for i in fr for v in bm.faces[i].verts}); ix={q:k_ for k_,q in enumerate(used)}
    vs=[tuple(co_[q]+V0[q]*.010) for q in used]; o=mesh_obj("vest",vs,[[ix[v.index] for v in bm.faces[i].verts] for i in fr]); bm.free(); o.data.materials.clear(); [o.data.materials.append(m) for m in vm]
    mi=[(1 if (c.y<0 and abs(c.x)<.035) or abs(c.x)>abs(sh.x)-.02 and c.z>nk.z-.25 or c.z<zlo+.03 else 2 if abs(c.z-zm)<.026 or abs(c.z-zm+.13)<.026 else 0) for c in fr.values()]
    o.data.polygons.foreach_set("material_index",np.array(mi,'i')); smooth(o,16,.5); push_soft(o,BVHTree.FromObject(shirt,bpy.context.evaluated_depsgraph_get()),.005,20); smooth(o,3,.4); so=o.modifiers.new("s",'SOLIDIFY'); so.thickness=.002; so.offset=1; apply_all(o); shade(o); props.append(o); vb=BVHTree.FromObject(o,bpy.context.evaluated_depsgraph_get())
    def letters(txt,x,z,size,side,bgc=(.02,.07,.36),fg=(.88,.70,.05)):
        cu=bpy.data.curves.new("t",'FONT'); cu.body=txt; cu.size=size; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.resolution_u=2; cu.offset=.0012; t_=bpy.data.objects.new("t",cu); col.objects.link(t_); bpy.context.view_layer.update(); m_=bpy.data.meshes.new_from_object(t_.evaluated_get(bpy.context.evaluated_depsgraph_get())); w_=max(v.co.x for v in m_.vertices)+.012; bpy.data.objects.remove(t_)
        def pj(px,pz,off): h_=vb.ray_cast(Vector((x-px*side,1.5*(-1 if side<0 else 1),z+pz)),Vector((0,1 if side<0 else -1,0)))[0]; return (x-px*side,(h_.y if h_ is not None else 0)+off*side,z+pz)
        def flatten(q): y_=[p_[1] for p_ in q]; e_=(min(y_) if side<0 else max(y_)); return [(p_[0],e_*.7+p_[1]*.3,p_[2]) for p_ in q]
        n_=10; bgv=flatten([pj(-w_+2*w_*i/n_,h2,.004) for h2 in(-size*.55,size*.55) for i in range(n_+1)]); b_=mesh_obj("patch",bgv,[(i,i+1,n_+2+i,n_+1+i) for i in range(n_)]); b_.data.materials.clear(); b_.data.materials.append(mat("patch",bgc,.6)); props.append(b_)
        ys_=[bgv[i][1] for i in range(n_+1)]; xs_=[bgv[i][0] for i in range(n_+1)]; o_=np.argsort(xs_); tv=[(x-v.co.x*side,float(np.interp(x-v.co.x*side,np.array(xs_)[o_],np.array(ys_)[o_]))+.002*side,z+v.co.y) for v in m_.vertices]; q_=mesh_obj("letters",tv,[list(p_.vertices) for p_ in m_.polygons]); q_.data.materials.clear(); q_.data.materials.append(mat("letters",fg,.5)); props.append(q_)
    zc_=hd_.z; letters("SATPAM",.085 if False else -.10,zc_-.20,.026,-1); letters("SATPAM",0,zc_-.19,.075,1)
if spec.get("lanyard"):   # office ID card
    zc_=zn-.27; xs0=.060; m_=mat("lanyard",tuple(spec["lanyard"]),.6); ribbon("lanyard_l",[(xs0+.008,zn+.040),(.004,zc_)],.013,m_,.005,bv_=SB0); q_=ribbon("lanyard_r",[(-xs0-.008,zn+.040),(-.004,zc_)],.013,m_,.005,bv_=SB0); y_=min(v[1] for v in q_[-4:])-.004
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,y_-.003,zc_-.045)); o=bpy.context.object; o.scale=(.056,.003,.088); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); o.name="idcard"; o.data.materials.append(mat("idcard",(.62,.64,.66),.25)); props.append(o)
if spec.get("cap") and not hij:   # peci (songkok) or baseball cap, built on the resting skull then carried by the head bone
    cp=spec["cap"]; hb=arm.data.bones["head"]; T=arm.matrix_world@P["head"].matrix@hb.matrix_local.inverted(); tz=float(rest[:,2].max()); hz=joints["head"].z; peci=cp["kind"]=="peci"; rim=hz+(tz-hz)*(.60 if peci else .64); tilt=.10 if peci else .16
    sk=rest[30455:42432]; N_=40; ang=np.linspace(0,2*math.pi,N_,endpoint=False); cy_=joints["head"].y; cy_=float((sk[np.abs(sk[:,2]-rim)<.01][:,1].max()+sk[np.abs(sk[:,2]-rim)<.01][:,1].min())/2)
    def ringr(z):
        q=sk[np.abs(sk[:,2]-z)<.008]; q=q[np.abs(q[:,0])<.088] if len(q) else sk[sk[:,2]>tz-.01]; an=np.arctan2(q[:,1]-cy_,q[:,0]); rr=np.hypot(q[:,0],q[:,1]-cy_); return np.array([rr[np.abs(np.angle(np.exp(1j*(an-a_))))<.25].max() if (np.abs(np.angle(np.exp(1j*(an-a_))))<.25).any() else rr.max() for a_ in ang])
    r0=ringr(rim); r0=np.convolve(np.r_[r0[-3:],r0,r0[:3]],np.ones(7)/7,'valid')+(.011 if peci else .013); vs=[]; fs=[]
    lv_=[(0,1.0),(.03,1.0),(.065,.985),(.086,.965),(.090,.93),(.086,.5),(.085,.02)] if peci else [(0,1.0),(.02,.995),(.042,.955),(.062,.86),(.078,.70),(.088,.45),(.092,.05)]
    for h_,k_ in lv_:
        for a_,rr in zip(ang,r0): vs.append((rr*k_*math.cos(a_),cy_+rr*k_*math.sin(a_),rim+h_-tilt*rr*k_*math.sin(a_)))
    fs=[(i*N_+j,i*N_+(j+1)%N_,(i+1)*N_+(j+1)%N_,(i+1)*N_+j) for i in range(len(lv_)-1) for j in range(N_)]
    if not peci:   # brim
        b0=len(vs); M_=13
        for t_ in(0,.35,.7,1):
            for q in range(M_):
                a_=-math.pi/2+(q/(M_-1)-.5)*2.1; rr=float(np.interp(a_%(2*math.pi),np.r_[ang,2*math.pi],np.r_[r0,r0[0]])); f_=math.cos((q/(M_-1)-.5)*math.pi)**.5; e_=.072*t_*f_; vs.append(((rr+e_*.25)*math.cos(a_),cy_+(rr)*math.sin(a_)-e_,rim-tilt*rr*math.sin(a_)-.016*t_*f_-.10*abs(math.cos(a_))**2*e_))
        fs+=[(b0+i*M_+j,b0+i*M_+j+1,b0+(i+1)*M_+j+1,b0+(i+1)*M_+j) for i in range(3) for j in range(M_-1)]
    o=mesh_obj("cap",[T@Vector(v) for v in vs],fs); so=o.modifiers.new("s",'SOLIDIFY'); so.thickness=.0025; apply_all(o); bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); bm.to_mesh(o.data); bm.free(); o.data.materials.clear(); o.data.materials.append(mat("cap",tuple(cp["c"]),.95 if peci else .8,bump="micro_weave_plain_normal",bump_s=.3)); shade(o); props.append(o)
    Ti=T.inverted()   # hair that would stick through the cap goes
    for h in hairs:
        if h.name.startswith("hair"):
            bm=bmesh.new(); bm.from_mesh(h.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if (lambda c:c.z>rim+.012-tilt*(c.y-cy_))(Ti@f.calc_center_median())],context='FACES'); bm.to_mesh(h.data); bm.free()
for n_ in("base","collider"): bpy.data.objects.remove(bpy.data.objects[n_])
shade(body)
# drop hidden geometry: lash shells, teeth, and skin well under clothes
bm=bmesh.new(); bm.from_mesh(body.data); bm.faces.ensure_lookup_table(); rmv=[]
fv=rest; cov=[BVHTree.FromObject(g,bpy.context.evaluated_depsgraph_get()) for g in(shirt,pants)]; solid=sh_s["kind"]!="sandal"
for f in bm.faces:
    pt=part[f.index]; c=f.calc_center_median()
    if pt in(2,4): rmv.append(f); continue
    if pt==0 and c.z>1e9: continue
    if solid and all(fv[v.index,2]<ankle.z+.01 for v in f.verts): rmv.append(f); continue
    hid=False
    for cb in cov:
        h=cb.ray_cast(c+f.normal*.0005,f.normal,.07)[0]
        if h is not None:
            t1=f.normal.orthogonal().normalized(); t2=f.normal.cross(t1); 
            if all(cb.ray_cast(c+f.normal*.0005,(f.normal+d*.9).normalized(),.12)[0] is not None for d in(t1,-t1,t2,-t2)): hid=True; break
    if hid: rmv.append(f)
bmesh.ops.delete(bm,geom=rmv,context='FACES'); bm.to_mesh(body.data); bm.free()
for a_ in list(bpy.data.actions): bpy.data.actions.remove(a_)
bpy.data.objects.remove(arm); lo=min(V(o)[:,2].min() for o in bpy.data.objects if o.name.startswith("sole")); 
for o in bpy.data.objects:
    if o.type=='MESH': 
        o.vertex_groups.clear(); a=V(o); a[:,2]-=lo; setV(o,a)
sc.frame_set(1); os.makedirs(OUTD,exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=f"{OUTD}/{PID}.blend",compress=True); say("saved","drop",round(lo,3),{o.name:len(o.data.polygons) for o in bpy.data.objects if o.type=='MESH'})
