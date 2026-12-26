"""Finishing pass on a built passenger: real eyelash cards, natural hairline, better eyes.
blender -b cast2/<id>.blend -P face_fix.py -- <scratch> <outdir>"""
import bpy, sys, os, json, re, math, numpy as np
from mathutils import Vector
S,OUT=sys.argv[sys.argv.index("--")+1:][:2]; O=S+"/out"; PID=os.path.basename(bpy.data.filepath)[:-6]
spec={p["id"]:p for p in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"cast.json")))}[PID]; drop=float(re.search(r"drop (-?[\d.]+)",open(f"{S}/cast2/{PID}.log").read()).group(1)); rng=np.random.RandomState(sum(map(ord,PID)))
def px(im): a=np.empty(im.size[0]*im.size[1]*4,'f'); im.pixels.foreach_get(a); return a.reshape(im.size[1],im.size[0],4)
def blur(m,r):
    k=np.exp(-.5*(np.arange(-3*r,3*r+1)/r)**2); k/=k.sum()
    for ax in(0,1): m=np.apply_along_axis(lambda v:np.convolve(np.pad(v,3*r,'edge'),k,'valid'),ax,m)
    return m
# hairline: recover the painted mask, soften it, break it into follicles
fi=bpy.data.images[PID+"_face"]
if spec.get("hair") and not spec.get("hijab"):
    a=np.fromfile(f"{O}/people/{spec['who']}/tone{spec.get('tone',0)}.f32",'f').reshape(1024,1024,3)[::-1].copy(); lum=a.mean(2,keepdims=True); a=lum+(a-lum)*.82; a*=np.array([.93,1.0,.98],'f')*spec.get("skin",1.0)
    p=px(fi); k=np.array(spec.get("hairc",(.012,.009,.008)),'f')*1.2; d=(a-k); m=np.clip(((a-p[...,:3])*d).sum(2)/(.88*(d*d).sum(2)).clip(1e-6),0,1); m=np.where(m>.03,m,0)
    ms=blur(np.minimum(m,1),9); n=rng.rand(1024,1024); n=(n+np.roll(n,1,0)+np.roll(n,2,0))/3; n=(n-n.mean())/n.std(); edge=np.clip(1-np.abs(ms-.5)*2,0,1); m2=np.clip((ms-.30)/.55,0,1); grey=float(np.mean(k))>.08; m2=np.clip(m2*(1+.45*n*edge),0,1)*(.42 if grey else .80); k=k*(.35 if grey else 1)
    p[...,:3]=a*(1-m2[...,None])+k*1.6*m2[...,None]; fi.pixels.foreach_set(p.ravel().astype('f')); fi.update(); fi.pack()
# frame of the posed head
from mathutils.bvhtree import BVHTree
OB=bpy.data.objects; body=[o for o in OB if "FullBody" in o.name][0]; bm_=body.data; mats=[m.name.split(".")[0] for m in bm_.materials]; mi=np.empty(len(bm_.polygons),'i'); bm_.polygons.foreach_get("material_index",mi); co=np.empty(len(bm_.vertices)*3,'f'); bm_.vertices.foreach_get("co",co); co=co.reshape(-1,3)
fpoly=[p for p in bm_.polygons if mats[p.material_index]==PID+"_face"]; FB=BVHTree.FromPolygons([tuple(q) for q in co],[tuple(p.vertices) for p in fpoly]); rg=np.load(f"{S}/rig/{PID}.npz"); EY=rg["eyes"]-[0,0,drop]; la=EY[0]-EY[1]; la=la/np.linalg.norm(la); hv=co[np.unique([v for p in fpoly for v in p.vertices])]; c0=EY.mean(0); ball=hv[np.linalg.norm(hv-c0,axis=1)<.128]; EAR=[ball[((ball-c0)@la*sd).argmax()] for sd in(1,-1)]; hm=(EAR[0]+EAR[1])/2; fw=c0-hm; fw-=la*fw.dot(la); up=np.cross(fw,la); up/=np.linalg.norm(up); up*=np.sign(up[2]) or 1; fw=np.cross(la,up); fw/=np.linalg.norm(fw); fw*=np.sign(fw.dot(c0-hm)) or 1
def verts(o): a=np.empty(len(o.data.vertices)*3,'f'); o.data.vertices.foreach_get("co",a); return a.reshape(-1,3)
def setv(o,a): o.data.vertices.foreach_set("co",a.astype('f').ravel()); o.data.update()
# brows: short hairs growing out of the skin under the cards
bo=OB.get("brows")
if bo and not spec.get("nobrow"):
    from mathutils.interpolate import poly_3d_calc
    uvl=bm_.uv_layers[0].data; d=np.zeros((1024,1024)); bv=verts(bo)
    for q in bv:
        h=FB.find_nearest(Vector(q))
        if h[0] is None or h[3]>.012: continue
        p=fpoly[h[2]]; w=poly_3d_calc([Vector(co[i]) for i in p.vertices],h[0]); u=sum((uvl[l].uv*w_ for l,w_ in zip(p.loop_indices,w)),Vector((0,0))); d[int(u[1]*1023)%1024,int(u[0]*1023)%1024]+=1
    d=blur(d,5); d=np.clip(d/max(np.percentile(d[d>1e-4],80),1e-6),0,1); st=rng.rand(1024,1024); st=(st+np.roll(np.roll(st,1,0),1,1)+np.roll(np.roll(st,2,0),2,1))/3; st=(st-st.mean())/st.std(); m=np.clip(d**1.3*(.44+.20*st),0,.72)[...,None]; p=px(fi); bc=np.array([.022,.015,.011])
    if np.mean(spec.get("hairc",(.012,)))>.08: bc=np.array([.12,.11,.10])
    p[...,:3]=p[...,:3]*(1-m)+bc*m; fi.pixels.foreach_set(p.ravel().astype('f')); fi.update(); fi.pack()
# collar: both ends meet over the top button instead of leaving a square gap
pk,sh=OB.get("placket"),OB.get("shirt")
if pk and sh:
    v=verts(sh); pv=verts(pk); zp=pv[:,2].max(); f=pv[pv[:,2]>zp-.01].mean(0); ring=v[(v[:,2]>zp+.004)&(np.hypot(v[:,0]-f[0],v[:,1]-f[1])<.21)]
    if len(ring)>50:
        cen=(ring.min(0)+ring.max(0))/2; a0=np.arctan2(f[0]-cen[0],-(f[1]-cen[1])); A=np.arctan2(v[:,0]-cen[0],-(v[:,1]-cen[1]))-a0; A=np.arctan2(np.sin(A),np.cos(A)); R=np.hypot(v[:,0]-cen[0],v[:,1]-cen[1]); RM=max(.16,1.35*float(np.hypot(f[0]-cen[0],f[1]-cen[1]))); near=(R<RM)&(v[:,2]>zp-.014); hi=(R<RM)&(v[:,2]>zp+.010)&(np.abs(A)<.9); ah=np.sort(np.abs(A[hi])); g=float(ah[min(len(ah)-1,3)]) if len(ah) else 0; tops=[round(float(np.sort(np.abs(A[(R<RM)&(v[:,2]>zp+d)]))[0]),3) if ((R<RM)&(v[:,2]>zp+d)).any() else None for d in(.004,.01,.016,.022,.03)]; print('KRL gaps',tops,'RM',round(RM,3))
        if g<=.05 and tops[3] and tops[3]>.05: g=tops[3]
        if g>.05:
            E1=.95; tip=ss_=np.clip((zp+.016-v[:,2])/.02,0,1); lo=.018+.11*tip; B=np.abs(A); T_=np.where((B>g*.93)&(B<E1),lo+(B-g)/(E1-g)*(E1-lo),B); w=np.clip((v[:,2]-(zp-.014))/.010,0,1)*near; B2=B+(np.maximum(T_,lo)-B)*w*(B<E1)*(B>g*.93); ang=a0+np.sign(A)*B2; n_=v.copy(); n_[:,0]=cen[0]+np.sin(ang)*R; n_[:,1]=cen[1]-np.cos(ang)*R; setv(sh,n_); print("KRL collar gap",round(float(g),3))
# peci: a hand's width high, sitting lower on the forehead
cp=OB.get("cap")
if cp and spec.get("cap",{}).get("kind")=="peci":
    v=verts(cp); b_=v[:40].mean(0); t_=v[160:200].mean(0); ax=t_-b_; L=np.linalg.norm(ax); ax/=L; t=(v-b_)@ax; setv(cp,v-ax*(np.clip(t,0,None)*.20+.009)[:,None]); hr=OB.get("hair")
    if hr: h=verts(hr); b1=b_-ax*.009; t=(h-b1)@ax; c_=b1+t[:,None]*ax; k_=1-.12*np.clip(t/.012,0,1); setv(hr,c_+(h-c_)*k_[:,None])
def tube(name,pts,rad,mat_,closed=False):
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; sp=cu.splines.new('POLY'); sp.points.add(len(pts)-1); [setattr(sp.points[i],"co",(*q,1)) for i,q in enumerate(pts)]; sp.use_cyclic_u=closed; cu.bevel_depth=rad; cu.bevel_resolution=1; tmp=bpy.data.objects.new("t",cu); bpy.context.scene.collection.objects.link(tmp); bpy.context.view_layer.update(); m_=bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(tmp); m_.materials.clear(); m_.materials.append(mat_); m_.polygons.foreach_set("use_smooth",np.ones(len(m_.polygons),bool)); o=bpy.data.objects.new(name,m_); bpy.context.scene.collection.objects.link(o); return o
def plain(n,c,ro=.6):
    m=bpy.data.materials.new(PID+"_"+n); m.use_nodes=True; b=m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value=(*c,1); b.inputs["Roughness"].default_value=ro; return m
def base_col(o): b=o.data.materials[0].node_tree.nodes["Principled BSDF"].inputs["Base Color"]; return np.array(b.default_value[:3])
# the skull stays inside the cap
if cp:
    v=verts(cp); b_=v[:40].mean(0); ax=v[160:200].mean(0)-b_; L=np.linalg.norm(ax); ax/=L; hvi=np.unique([q for p in fpoly for q in p.vertices]); q=co[hvi]; t=(q-b_)@ax; rd=np.linalg.norm(q-b_-t[:,None]*ax,axis=1); on=(t>.004)&(rd<.13); c_=b_+(t[:,None]*np.where(t>.004,.62,1)[:,None])*ax; k_=1-.10*np.clip(t/.012,0,1); q2=np.where(on[:,None],c_+(q-b_-t[:,None]*ax)*k_[:,None],q); co[hvi]=q2; setv(body,co)
# backpack details: front pocket, zips, grab handle
bg=OB.get("bag")
if bg:
    v=verts(bg); sg=1 if v[:,1].mean()>co[:,1].mean()+.02 else -1; lo,hi=v.min(0),v.max(0); c=(lo+hi)/2; h=(hi-lo)/2; bc=base_col(bg); zm=plain("bagzip",tuple(bc*.12+.012),.45); BB=BVHTree.FromPolygons([tuple(q) for q in v],[tuple(p.vertices) for p in bg.data.polygons])
    def onb(x,z,off):
        q=BB.ray_cast(Vector((c[0]+x*h[0],(hi[1]+.2 if sg>0 else lo[1]-.2),c[2]+z*h[2])),Vector((0,-sg,0)),.6); return None if q[0] is None else np.array(q[0])+np.array([0,sg*off,0])
    def arc(cz,rx,rz,z0,off,n=40): return [q for q in (onb(np.sign(np.cos(a))*abs(np.cos(a))**.45*rx,z0 if np.sin(a)<0 else cz+np.sin(a)**.45*rz,off) for a in np.linspace(0,math.pi,n)) if q is not None]
    P1=arc(-.35,.66,.38,-.78,.011); G=[]; nx,nz=17,11
    for j in range(nz):
        for i in range(nx):
            a,b=-1+2*i/(nx-1),-1+2*j/(nz-1); ed=min(1,(1-abs(a))/.16)*min(1,(1-abs(b))/.2); q=onb(a*.66,-.40+b*.38,-.002+.016*ed**.5); G.append(q)
    if all(q is not None for q in G):
        me=bpy.data.meshes.new("bagpocket"); me.from_pydata([tuple(q) for q in G],[],[(j*nx+i,j*nx+i+1,(j+1)*nx+i+1,(j+1)*nx+i) for j in range(nz-1) for i in range(nx-1)]); me.materials.append(bg.data.materials[0]); me.polygons.foreach_set("use_smooth",np.ones(len(me.polygons),bool)); me.update(); bpy.context.scene.collection.objects.link(bpy.data.objects.new("bagpocket",me)); tube("bagzip",[q for q in (onb(x*.60,-.10+.0*x,.0155) for x in np.linspace(-1,1,20)) if q is not None],.0022,zm)
    A_=arc(.35,.80,.42,.1,.001)
    if len(A_)>8: tube("bagzip2",A_,.0026,zm)
    tp=c+np.array([0,0,h[2]*.93]); tube("baghandle",[tp+np.array([math.cos(a)*.032,0,math.sin(a)*.030]) for a in np.linspace(0,math.pi,12)],.0052,zm)
# laces, tongue line and toe seam on shoes
for sd in("shoe_l","shoe_r"):
    so_=OB.get(sd)
    if not so_: continue
    v=verts(so_); lo=v[v[:,2]<np.percentile(v[:,2],45)]; m0=lo.mean(0); u_=np.linalg.svd((lo-m0)[:,:2],full_matrices=False)[2][0]; d_=np.array([u_[0],u_[1],0]); ank=v[v[:,2]>np.percentile(v[:,2],92)].mean(0); d_*=-1 if (ank-m0)@d_>0 else 1; sx=np.array([-d_[1],d_[0],0]); s_=(v-m0)@d_; s0,s1=s_.min(),s_.max(); SB=BVHTree.FromPolygons([tuple(q) for q in v],[tuple(p.vertices) for p in so_.data.polygons]); sc_=base_col(so_); lc=plain("lace",(.62,.62,.60) if sc_.mean()<.35 else tuple(sc_*.55),.8); dk=plain("seam",tuple(sc_*.35),.7); wd=np.percentile(np.abs((v-m0)@sx),98)
    def ons(a,b,off): 
        p_=m0+d_*(s0+(s1-s0)*a)+sx*b; q=SB.ray_cast(Vector((p_[0],p_[1],v[:,2].max()+.1)),Vector((0,0,-1)),.6); return None if q[0] is None else np.array(q[0])+np.array(q[1])*off
    n_=0
    for a in(.50,.555,.61,.665,.72):
        for sl in(.022,-.022):
            L_=[q for q in (ons(a+sl*(t/.5),t*wd*.95,.0016) for t in np.linspace(-.5,.5,7)) if q is not None]
            if len(L_)==7: tube("shoelace",L_,.0019,lc); n_+=1
    for a,rg_ in((.80,.92),):
        L_=[q for q in (ons(a-.05*abs(t)**2,t*wd*rg_,.0006) for t in np.linspace(-1,1,15)) if q is not None]
        if len(L_)>9: tube("shoeseam",L_,.0011,dk)
    print("KRL laces",sd,n_)
if cp:
    x=cp.modifiers.new("ss",'SUBSURF'); x.levels=1; bpy.context.view_layer.objects.active=cp; [q.select_set(q==cp) for q in OB]; bpy.ops.object.modifier_apply(modifier="ss")
# cloth: a scarf lies smooth over the head and falls in broad folds; small lumps leave shirts and scarves alike
def drape(o,lam,it,keep=None,gap=.004):
    v=verts(o).astype('d'); n=len(v); e=np.empty(len(o.data.edges)*2,'i'); o.data.edges.foreach_get("vertices",e); e=e.reshape(-1,2); i=np.r_[e[:,0],e[:,1]]; j=np.r_[e[:,1],e[:,0]]; dg=np.maximum(np.bincount(i,minlength=n),1)[:,None]; av=lambda a:np.stack([np.bincount(i,a[j,k],n) for k in range(3)],1)/dg
    for t in range(it):
        v+=(av(v)-v)*lam; 
        if t%3!=2: v-=(av(v)-v)*lam*(1.03 if keep is None else keep)
        if BD and (t%12==11 or t==it-1):
            for q in range(n):
                if lam[q,0]<.02: continue
                h=BD.find_nearest(Vector(v[q]),.03)
                if h[0] is None: continue
                s_=(Vector(v[q])-h[0]).dot(h[1])
                if s_<gap: v[q]+=np.array(h[1])*(gap-s_)
    setv(o,v)
ey=[i for i,m in enumerate(mats) if m.endswith(("_eye","_teeth"))]; BD=BVHTree.FromPolygons([tuple(q) for q in co],[tuple(p.vertices) for p in bm_.polygons if p.material_index not in ey])
hj=OB.get("hijab")
if hj: h=(verts(hj)-c0)@up; t=np.clip((h+.135)/.075,0,1); t=t*t*(3-2*t); drape(hj,(.10+.45*t)[:,None],72,keep=(1-.75*t)[:,None],gap=.0035)
if sh and not spec.get("vest"): BD0=BD; BD=None; v_=verts(sh); zq=pk or OB.get('zip'); zt=float(verts(zq)[:,2].max()) if zq else float(v_[:,2].max())-.03; drape(sh,(.33*np.clip((zt-.012-v_[:,2])/.03,0,1))[:,None],14); BD=BD0
pn=OB.get("pants")
if pn: BD0=BD; BD=None; drape(pn,np.full((len(pn.data.vertices),1),.33),12); BD=BD0
# surgical mask: clean edge, pleats and ear loops
mk=OB.get("mask")
if mk:
    import bmesh
    bm=bmesh.new(); bm.from_mesh(mk.data); bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=1e-5); bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
    be=[e for e in bm.edges if e.is_boundary]; seen=set(); loops=[]
    for e in be:
        if e in seen: continue
        st=[e]; seen.add(e); lp=[]
        while st:
            x=st.pop(); lp.append(x)
            for v in x.verts:
                for y in v.link_edges:
                    if y.is_boundary and y not in seen: seen.add(y); st.append(y)
        loops.append(lp)
    loops.sort(key=len); print("KRL mask loops",[len(l) for l in loops])
    for lp in loops[:-1]: bmesh.ops.triangle_fill(bm,edges=lp,use_beauty=True) if len(lp)>2 else None
    for _ in range(40):
        q={v:(sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary),Vector())/max(1,sum(e.is_boundary for e in v.link_edges))) for v in bm.verts if v.is_boundary}
        for v,c in q.items(): v.co=v.co.lerp(c,.5)
        q={v:sum((e.other_vert(v).co for e in v.link_edges),Vector())/len(v.link_edges) for v in bm.verts if not v.is_boundary and v.link_edges}
        for v,c in q.items(): v.co=v.co.lerp(c,.22)
    for _ in range(110):
        q={v:sum((e.other_vert(v).co for e in v.link_edges),Vector())/len(v.link_edges) for v in bm.verts if not v.is_boundary and v.link_edges}
        for v,c in q.items(): v.co=v.co.lerp(c,.5)
        if _%5==4:
            for v in q:
                hit=FB.find_nearest(v.co); s_=(v.co-hit[0]).dot(hit[1])
                if s_<.0025: v.co+=hit[1]*(.0025-s_)
    bmesh.ops.subdivide_edges(bm,edges=bm.edges[:],cuts=1,use_grid_fill=True,smooth=.6); bm.normal_update(); vs=np.array([v.co for v in bm.verts]); H=vs@up; h0,h1=H.min(),H.max(); lat=np.abs((vs-c0)@la); lm=lat.max()
    for v,h,l in zip(bm.verts,H,lat):
        n=v.normal if v.normal.dot(Vector(fw))>-.2 else -v.normal; t=(h-h0)/(h1-h0); k=min(1,max(0,(t-.22)/.1))*min(1,max(0,(.78-t)/.1))*min(1,max(0,(.86-l/lm)/.2)); ph=(t*7)%1; hit=FB.find_nearest(v.co); s_=(v.co-hit[0]).dot(hit[1]) if hit[0] else 1; v.co+=n*(k*.0030*(ph if ph<.85 else (1-ph)*5.6)); 
        if s_<.002: v.co+=hit[1]*(.0025-s_)
        if l<.036:   # the nose always stays behind the cloth
            F_=Vector(fw); q=FB.ray_cast(v.co+F_*.09,-F_,.13)
            if q[0] and (q[0]-v.co).dot(F_)>-.0022: v.co=q[0]+F_*.0024
    bm.to_mesh(mk.data); bm.free(); mk.data.polygons.foreach_set("use_smooth",np.ones(len(mk.data.polygons),bool)); mk.data.update(); vs=verts(mk)
    MB=BVHTree.FromPolygons([tuple(q) for q in vs],[tuple(p.vertices) for p in mk.data.polygons]); F_=Vector(fw); mv=0; co2=verts(body)
    for i in np.unique([v for p in fpoly for v in p.vertices]):   # what the cloth covers stays behind it
        p_=Vector(co2[i])
        if (co2[i]-c0)@fw<-.05: continue
        q=MB.ray_cast(p_+F_*.09,-F_,.14)
        if q[0] and (p_-q[0]).dot(F_)>-.0015: co2[i]=np.array(q[0]-F_*.0018); mv+=1
    setv(body,co2); print("KRL tucked",mv)
    wm=bpy.data.materials.new(PID+"_loop"); wm.use_nodes=True; wm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value=(.72,.73,.74,1)
    for sd in(1,-1):
        L_=((vs-c0)@la)*sd; side=vs[L_>np.percentile(L_,90)]; hs=side@up; T0=side[hs.argmax()]; B0=side[hs.argmin()]; E=EAR[0 if sd>0 else 1]
        for a_,b_ in((T0,E+up*.018+fw*.004-la*sd*.008),(B0,E-up*.026+fw*.004-la*sd*.010)):
            P_=[]
            for t in np.linspace(0,1,12):
                q=Vector(a_*(1-t)+b_*t); h=FB.find_nearest(q); s_=(q-h[0]).dot(h[1]); P_.append(q+h[1]*max(0,.0016-s_))
            cu=bpy.data.curves.new("loop",'CURVE'); cu.dimensions='3D'; sp=cu.splines.new('POLY'); sp.points.add(11); [setattr(sp.points[i],"co",(*q,1)) for i,q in enumerate(P_)]; cu.bevel_depth=.0013; cu.bevel_resolution=1; tmp=bpy.data.objects.new("t",cu); bpy.context.scene.collection.objects.link(tmp); bpy.context.view_layer.update(); m_=bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(tmp); m_.materials.clear(); m_.materials.append(wm); bpy.context.scene.collection.objects.link(bpy.data.objects.new("mask_loop",m_))
# eyes: fibrous brown iris, soft dark limbal ring, off-white sclera with faint vessels, pinker toward the corners
n=512; ei=bpy.data.images[PID+"_eye"]; ei.scale(n,n); yy,xx=np.mgrid[0:n,0:n]; X=(xx+.5-n/2)/n; Y=(yy+.5-n/2)/n; r=np.hypot(X,Y); t=np.arctan2(Y,X); ss=lambda a,b,x:(lambda q:q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1))
nz=np.repeat(rng.rand(1,720),n//2,0); nz=(nz+np.roll(nz,1,1)*.6)/1.6; ti=((t+np.pi)/(2*np.pi)*719).astype(int); fb=nz[np.clip((r*n).astype(int),0,n//2-1),ti]; wob=.5+.5*np.sin(t*23+rng.rand()*6)*np.sin(t*9)
ir=np.array([.075,.034,.015])*(.55+.9*fb)[...,None]*(1+.7*ss(.115,.06,r)*wob)[...,None]; sc=np.array([.56,.50,.455])*np.ones((n,n,3)); sc*=(1-np.array([.10,.32,.34])*ss(.17,.46,r)[...,None]); ve=np.zeros((n,n))
for _ in range(26):
    q=rng.rand()*6.283; rr=.47; 
    for _ in range(170):
        i,j=int((.5+np.sin(q)*rr)*n),int((.5+np.cos(q)*rr)*n)
        if 0<=i<n and 0<=j<n: ve[i,j]=1
        rr-=.0013; q+=rng.randn()*.035
ve=blur(ve,1)*1.3; sc*=1-np.clip(ve,0,.5)[...,None]*np.array([.12,.5,.5])*ss(.18,.34,r)[...,None]
lim=ss(.150,.128,r)[...,None]; col=sc*(1-lim)+ir*lim; col*=(1-.70*np.exp(-((r-.137)/.011)**2))[...,None]; col=col*(1-ss(.056,.048,r))[...,None]+.0015; ei.pixels.foreach_set(np.dstack([col,np.ones((n,n))]).astype('f').ravel()); ei.update(); ei.pack()
# lashes: MetaHuman's own cards, already in this person's pose
tp=np.load(S+"/lash_topo.npz"); v=np.load(f"{S}/rig/{PID}.npz")["v"].copy(); v[:,2]-=drop; b0=int(tp["t"].min()); T=tp["t"]-b0; V=v[b0:]; me=bpy.data.meshes.new("lash"); me.from_pydata([tuple(q) for q in V],[],T.tolist()); u=me.uv_layers.new(name="HairUV"); u.data.foreach_set("uv",tp["uv"].astype('f').ravel()); me.polygons.foreach_set("use_smooth",np.ones(len(me.polygons),bool)); me.update()
o=bpy.data.objects.new("lash",me); bpy.context.scene.collection.objects.link(o); at=("LashF" if spec["sex"]=="f" else "LashM")+"_CardsAtlas_Attribute.png"; im=bpy.data.images.load(f"{O}/hair/{at}",check_existing=True); im.colorspace_settings.name='Non-Color'
mt=bpy.data.materials.new(PID+"_lash"); mt.use_nodes=True; nt=mt.node_tree; b=nt.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value=(.010,.007,.006,1); b.inputs["Roughness"].default_value=.6; x=nt.nodes.new("ShaderNodeTexImage"); x.image=im; uv=nt.nodes.new("ShaderNodeUVMap"); uv.uv_map="HairUV"; nt.links.new(uv.outputs[0],x.inputs[0]); s=nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(x.outputs[0],s.inputs[0]); nt.links.new(s.outputs[0],b.inputs["Alpha"]); me.materials.append(mt)
os.makedirs(OUT,exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/{PID}.blend",compress=True); print("KRL face",PID)
