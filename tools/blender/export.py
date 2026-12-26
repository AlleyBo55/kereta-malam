"""Raw arrays for the web packer. blender -b [carriage.blend] -P export.py -- people|car|env <args>"""
import bpy, sys, os, json, math, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
a=sys.argv[sys.argv.index("--")+1:]; mode=a[0]; OUT=a[1]; os.makedirs(OUT,exist_ok=True)
def geo(o,uvn,world=True,extra=None,colors=None,sel=None):
    """indexed triangles with split vertices, three.js axes (x, z, -y)"""
    me=o.data; me.calc_loop_triangles(); nt=len(me.loop_triangles); tl=np.empty(nt*3,'i'); me.loop_triangles.foreach_get("loops",tl)
    if sel is not None: mi=np.empty(nt,'i'); me.loop_triangles.foreach_get("material_index",mi); tl=tl.reshape(-1,3)[np.isin(mi,sel)].ravel()
    lv=np.empty(len(me.loops),'i'); me.loops.foreach_get("vertex_index",lv); co=np.empty(len(me.vertices)*3,'f'); me.vertices.foreach_get("co",co); co=co.reshape(-1,3); no=np.empty(len(me.loops)*3,'f'); me.corner_normals.foreach_get("vector",no); no=no.reshape(-1,3)
    if world: M=np.array(o.matrix_world); co=co@M[:3,:3].T+M[:3,3]; no=no@np.linalg.inv(M[:3,:3])
    cols=[co[lv[tl]],no[tl]]; w=[3,3]
    for u in uvn: q=np.empty(len(me.loops)*2,'f'); me.uv_layers[u].data.foreach_get("uv",q); cols.append(q.reshape(-1,2)[tl]); w.append(2)
    if colors is not None: cols.append(colors[lv[tl]]); w.append(3)
    A=np.hstack(cols).astype('f'); key=np.round(A*np.r_[np.full(3,2e4),np.full(3,60),np.full(A.shape[1]-6,8192)]).astype('i8'); _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); V=A[first]; inv=inv.ravel().astype('u4')
    p=V[:,:3]; n=V[:,3:6]; V=V.copy(); V[:,:3]=np.c_[p[:,0],p[:,2],-p[:,1]]; n=np.c_[n[:,0],n[:,2],-n[:,1]]; V[:,3:6]=n/np.linalg.norm(n,axis=1,keepdims=True).clip(1e-6); return V.astype('f4'),inv
from mathutils.kdtree import KDTree
from mathutils import Vector
def skin(V,mats,cat,rg,drop):
    """4 bones per vertex from the full MetaHuman weights; clothing only listens to the bones it should"""
    N=[str(n) for n in rg["names"]]; W=rg["w"].astype('f'); P=rg["v"]-[0,0,drop]; nb=len(N); B=lambda *k:np.array([any(n==q or n.startswith(q+"_") for q in k) for n in N])
    torso=B("pelvis","spine_01","spine_03","spine_05"); arms=B("clavicle","upperarm","lowerarm"); legs=B("thigh","calf"); rule={"pants":B("pelvis","spine_01")|legs,"hijab":B("head","neck_01","spine_05","spine_03","clavicle"),"shoe":B("foot","ball"),"boot":B("calf","foot"),"sole":B("foot","ball"),"strap":B("foot","ball"),"hair":B("head","neck_01","spine_05")}
    for k in("shirt","placket","button","zip","vest","vesto","vestr","lanyard","letters","patch","idcard","collar","tee","pin","pinw"): rule[k]=torso|arms|B("neck_01")
    for k in("mask","cap","brows","mustache","goatee","lash","loop"): rule[k]=B("head")
    for k in("lace","seam"): rule[k]=B("foot","ball")
    pos=np.c_[V[:,0],-V[:,2],V[:,1]]; w=np.zeros((len(V),nb+4),'f'); hands={s:P[W[:,N.index("hand_"+s)]>.5].mean(0) for s in "lr"}
    for k in set(cat):
        ix=np.where(cat==k)[0]
        if k in("phone","screen"): c=pos[ix].mean(0); s_=min("lr",key=lambda q:np.linalg.norm(hands[q]-c)); w[ix,N.index("hand_"+s_)]=1; continue
        if k in("bag","bagzip"): w[ix,N.index("spine_03")]=1; continue
        if k=="eye":
            for q in(0,1): j=ix[(np.linalg.norm(pos[ix]-(rg["eyes"][q]-[0,0,drop]),axis=1)<.03)]; w[j,nb+q]=1
            continue
        al=rule.get(k,np.ones(nb,bool)); score=W[:,al].sum(1); src=np.where(score>.35)[0]; kd=KDTree(len(src)); [kd.insert(P[i],int(i)) for i in src]; kd.balance()
        for i in ix:
            for c,j,d in kd.find_n(Vector(pos[i]),4 if k not in("face","skin") else 2): w[i,:nb]+=W[j]*al/(d+.0015)
    w/=w.sum(1,keepdims=True).clip(1e-6)
    H=rg["headrot"]; up=H@[0,0,1]; fw=H@[0,-1,0]; la=H@[1,0,0]; fc=np.where(cat=="face")[0]
    for q in(0,1):
        d=pos[fc]-(rg["eyes"][q]-[0,0,drop]); u=d@up; f=d@fw; l=np.abs(d@la); on=(l<.019)&(f>.002)&(u>.0008)&(u<.0155)&(np.linalg.norm(d,axis=1)<.024); k_=np.clip((.0155-u)/.0075,0,1)*np.clip((.019-l)/.006,0,1)*on; w[fc]*=(1-k_)[:,None]; w[fc,nb+2+q]+=k_*w[fc].sum(1).clip(1e-6)*0+k_
        w[fc]=np.where((k_>0)[:,None],w[fc]/np.maximum(w[fc].sum(1,keepdims=True),1e-6),w[fc])
    lx=np.where(cat=="lash")[0]   # upper lashes ride on the eyelids when blinking
    if len(lx):
        for q in(0,1): d=pos[lx]-(rg["eyes"][q]-[0,0,drop]); k_=np.clip((d@up+.001)/.0025,0,1)*(np.abs(d@la)<.03); w[lx]*=(1-k_)[:,None]; w[lx,nb+2+q]+=k_
    # lids: rescale so the lid share survives normalising
    w/=w.sum(1,keepdims=True).clip(1e-6); o=np.argsort(-w,axis=1)[:,:4]; ww=np.take_along_axis(w,o,1); ww/=ww.sum(1,keepdims=True).clip(1e-6); return np.hstack([o.astype('f'),ww]).astype('f4')
def catof(o,V,I,uvn):
    """material family of each split vertex"""
    me=o.data; me.calc_loop_triangles(); mi=np.empty(len(me.loop_triangles),'i'); me.loop_triangles.foreach_get("material_index",mi); nm=np.array([m.name.split("_")[1].split(".")[0] for m in me.materials]); c=np.empty(len(V),dtype='U12'); c[I]=np.repeat(nm[mi],3); return c
def srgb(q): return np.where(q<=.0031308,q*12.92,1.055*np.clip(q,1e-9,None)**(1/2.4)-.055)
def png(path,q,K): h,w=q.shape[:2]; i=bpy.data.images.new("x",w,h); i.pixels.foreach_set(np.dstack([srgb(np.clip(q/K,0,1)),np.ones((h,w))]).astype('f').ravel()); i.filepath_raw=path; i.file_format='PNG'; i.save(); bpy.data.images.remove(i)
def relight(q,a,V=None,I=None,cat=None):
    """clean up baked light: folds that baked black take the light around them, and shade is lifted a little like a video camera does"""
    E=np.clip(q/(a+.004),0,5); g=E.mean(2); f=(a.sum(2)>.003)&(g>.035)
    if V is not None:   # dark folds borrow the light of the nearest visible cloth
        n=g.shape[0]; T=I.reshape(-1,3); T=T[np.isin(cat[T[:,0]],["shirt","hijab","pants","vest","vesto","vestr","bag","cap","shoe"])]; P=V[:,:3][T]; c=P.mean(1); uv=V[:,6:8][T]*n; nn=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); nn/=np.linalg.norm(nn,axis=1,keepdims=True).clip(1e-12); smp=np.concatenate([uv.mean(1)[:,None],uv*.75+uv.mean(1)[:,None]*.25],1).astype(int).clip(0,n-1); e=E[smp[...,1],smp[...,0]]; md=np.median(e.mean(2),1); lab=np.arange(len(V))
        for _ in range(400):
            m_=lab[T].min(1); l2=lab.copy(); [np.minimum.at(l2,T[:,z],m_) for z in range(3)]; l2=l2[l2]
            if (l2==lab).all(): break
            lab=l2
        ar=np.abs((uv[:,1,0]-uv[:,0,0])*(uv[:,2,1]-uv[:,0,1])-(uv[:,2,0]-uv[:,0,0])*(uv[:,1,1]-uv[:,0,1]))/2; isl=np.bincount(lab[T[:,0]],weights=ar,minlength=len(V))[lab[T[:,0]]]; tiny=isl<900*(n/1024)**2
        lt=np.where((md>.10)&~tiny)[0]; low=np.arange(len(T))
        if len(lt)>8 and len(low):
            kd=KDTree(len(lt)); [kd.insert(c[i],int(i)) for i in lt]; kd.balance(); em=np.median(e,1); E=E.copy(); base=E.copy()
            for i in low:
                nb=[j for _,j,d in kd.find_n(Vector(c[i]),16) if d<.055 and nn[i]@nn[j]>.25 and j!=i]
                if len(nb)<5: nb=[j for _,j,d in kd.find_n(Vector(c[i]),14) if d<.07 and j!=i]
                if len(nb)<4: continue
                x=np.median(em[nb],0); w=1.
                if not tiny[i] and md[i]>.22*x.mean(): continue
                t=uv[i]; lo=np.floor(t.min(0)-1).astype(int).clip(0,n-1); hi=np.ceil(t.max(0)+1).astype(int).clip(0,n-1); gx,gy=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1)); d0=t[1]-t[0]; d1=t[2]-t[0]; D=d0[0]*d1[1]-d0[1]*d1[0]
                if abs(D)<1e-6: continue
                px=gx+.5-t[0,0]; py=gy+.5-t[0,1]; b1=(px*d1[1]-py*d1[0])/D; b2=(d0[0]*py-d0[1]*px)/D; m=1.2/max(abs(D)**.5,1); on=(b1>-m)&(b2>-m)&(b1+b2<1+m); E[gy[on],gx[on]]=x*.98 if tiny[i] else np.maximum(base[gy[on],gx[on]],x*.95); g[gy[on],gx[on]]=np.maximum(g[gy[on],gx[on]],float((x/w).mean())*.85); f[gy[on],gx[on]]=True
    lv=[(E*f[...,None],f.astype('f'))]
    while lv[-1][1].shape[0]>4: e,w=lv[-1]; h=w.shape[0]//2; lv.append((e.reshape(h,2,h,2,3).sum((1,3)),w.reshape(h,2,h,2).sum((1,3))))
    cur=lv[-1][0]/lv[-1][1].clip(1e-6)[...,None]
    for e,w in lv[-2::-1]:
        up=cur.repeat(2,0).repeat(2,1); up=(up+np.roll(up,1,0)+np.roll(up,1,1)+np.roll(np.roll(up,1,0),1,1))/4; k=np.clip(w,0,1)[...,None]; cur=np.where(w[...,None]>0,e/w.clip(1e-6)[...,None],0)*k+up*(1-k)
    if V is not None and "hijab" in set(cat):   # the luggage rack throws a hard line over a headscarf: let it fall softly
        n=g.shape[0]; T=I.reshape(-1,3); T=T[cat[T[:,0]]=="hijab"]; u=V[:,6:8][T]*n; M=np.zeros((n,n),'f'); lo=np.floor(u.min(1)).astype(int).clip(0,n-1); hi=np.ceil(u.max(1)).astype(int).clip(0,n-1)
        for a_,b_ in zip(lo,hi): M[a_[1]:b_[1]+1,a_[0]:b_[0]+1]=1
        k=n//64; w=M*f; sm=(E*w[...,None]).reshape(64,k,64,k,3).sum((1,3)); sw=w.reshape(64,k,64,k).sum((1,3))
        for _ in range(2): sm=sum(np.roll(sm,(y,x),(0,1)) for y in(-1,0,1) for x in(-1,0,1)); sw=sum(np.roll(sw,(y,x),(0,1)) for y in(-1,0,1) for x in(-1,0,1))
        c_=sm/np.maximum(sw,1e-3)[...,None]; yx=(np.arange(n)+.5)/k-.5; i0=np.floor(yx).astype(int); fr=(yx-i0).astype('f'); i1=(i0+1).clip(0,63); i0=i0.clip(0,63); B=c_[i0]*(1-fr)[:,None,None]+c_[i1]*fr[:,None,None]; B=B[:,i0]*(1-fr)[None,:,None]+B[:,i1]*fr[None,:,None]; q_=(M*.62)[...,None]; E=E*(1-q_)+B*q_
        T=I.reshape(-1,3); T=T[cat[T[:,0]]=='face']; u=V[:,6:8][T]*n; lo=u.reshape(-1,2).min(0).astype(int).clip(0,n-1); hi=u.reshape(-1,2).max(0).astype(int).clip(0,n-1); E[lo[1]:hi[1]+1,lo[0]:hi[0]+1]*=1.45   # the hood keeps too much light from the face
    t=np.clip((g-.02)/.07,0,1)[...,None]; o=E*t+cur*.85*(1-t); m=o.mean(2,keepdims=True).clip(1e-4); return a*o*(np.maximum(m,.10)/m)**.6*(m**-.16)*.98, g
def seen(V,I,cat,g,rg=None,drop=0):
    """drop triangles that never receive light: skin under clothes, inner layers"""
    n=g.shape[0]; T=I.reshape(-1,3); uv=V[:,6:8]; p=[uv[T].mean(1)]+[uv[T[:,i]]*.8+uv[T].mean(1)*.2 for i in range(3)]+[(uv[T[:,i]]+uv[T[:,(i+1)%3]])/2 for i in range(3)]; E=np.stack([g[(q[:,1]*n).astype(int).clip(0,n-1),(q[:,0]*n).astype(int).clip(0,n-1)] for q in p]); hid=E.max(0)<.012; sk=np.isin(cat[T[:,0]],["skin","face"]); hid|=sk&(E.max(0)<.02)&(np.median(E,0)<.012)
    key=np.unique(np.round(V[:,:3]*4000).astype('i8'),axis=0,return_inverse=True)[1].ravel(); lit=np.zeros(key.max()+1,bool); lit[key[T[~hid]].ravel()]=True; edge=lit[key[T]].any(1)&~sk; keep=~hid|edge
    if rg is not None:   # collar, neckline and lanyard lie on top of each other: leave them whole
        hz=float(rg["eyes"].mean(0)[2]-drop); cy=V[:,1][T].mean(1); keep|=np.isin(cat[T[:,0]],["shirt","collar","placket","lanyard","tee"])&(hz-cy>.06)&(hz-cy<.34)
    # overlapping cloth: where a dark inner fold pokes through a lit outer one, keep only the lit one
    P=V[:,:3][T]; c=P.mean(1); nn=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); nn/=np.linalg.norm(nn,axis=1,keepdims=True).clip(1e-12); md=np.median(E,0); ct=cat[T[:,0]]; cl=np.isin(ct,["shirt","hijab","pants","vest","vesto","vestr"]); lt=np.where(keep&cl&(md>.09))[0]
    if len(lt)>8:
        kd=KDTree(len(lt)); [kd.insert(c[i],int(i)) for i in lt]; kd.balance(); hj="hijab" in set(ct); H=rg["headrot"]@[0,-1,0] if rg is not None else None; hc=(rg["eyes"].mean(0)-[0,0,drop]) if rg is not None else None
        for i in np.where(keep)[0]:
            if sk[i] and hj and hc is not None:
                q=np.array([c[i][0],-c[i][2],c[i][1]])-hc
                if q[2]<-.24 or q@H>-.035: continue
                R,k=.05,-2
            elif sk[i] and md[i]<.10: R,k=.016,.2
            else: continue
            for _,j,d in kd.find_range(Vector(c[i]),R):
                if j!=i and nn[i]@nn[j]>k: keep[i]=False; break
    return T[keep].ravel().astype('u4')
def put(name,V,I): V.tofile(f"{OUT}/{name}.v"); I.tofile(f"{OUT}/{name}.i"); return dict(n=len(V),s=V.shape[1],t=len(I)//3)
if mode=="people":
    low,bk,rig=a[2:5]; import re; cast={p["id"]:p for p in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"cast.json")))}; man={}
    for f in sorted(os.listdir(low)):
        if not f.endswith(".blend"): continue
        id=f[:-6]; 
        if not os.path.exists(f"{bk}/{id}_dn.npy") or not os.path.exists(f"{rig}/{id}.npz"): continue
        rg=dict(np.load(f"{rig}/{id}.npz")); drop=float(re.search(r"drop (-?[\d.]+)",open(f"{low}/../{os.environ.get('KRL_CAST_DIR','cast')}/{id}.log").read()).group(1)); q_=np.load(f"{bk}/{id}_dn.npy").astype('f'); a_=np.load(f"{bk}/{id}_alb.npy").astype('f'); gE=np.clip(q_/(a_+.004),0,5).mean(2)
        with bpy.data.libraries.load(f"{low}/{f}") as (s,d): d.objects=[n for n in s.objects if n in(id,id+"_hair")]
        o={x.name:x for x in d.objects}; b=o[id]; V,I=geo(b,["Bake"],world=False); ct=catof(b,V,I,None); I=seen(V,I,ct,gE,rg,drop); hh=o.get(id+"_hair")
        if hh:   # scalp under the hair takes the hair's shade
            hv=[hh.data.vertices[q].co.copy() for p in hh.data.polygons if "Hair" in hh.data.materials[p.material_index].name or hh.data.materials[p.material_index].name.split("_")[1].startswith("hair") for q in p.vertices][::3]
            if len(hv)>50:
                kh=KDTree(len(hv)); [kh.insert(q,n_) for n_,q in enumerate(hv)]; kh.balance(); T_=I.reshape(-1,3); T_=T_[ct[T_[:,0]]=="face"]; ec=rg["eyes"].mean(0)-[0,0,drop]; Hf=rg["headrot"]@[0,-1,0]; sh=np.ones(a_.shape[:2],'f')
                for t_ in T_:
                    q=V[t_,:3].mean(0); q=np.array([q[0],-q[2],q[1]])
                    if (q-ec)@Hf>-.03: continue
                    k_=len(kh.find_range(Vector(q),.014))
                    if k_>=3: N_=a_.shape[0]; u_=V[t_,6:8]*N_; lo=np.floor(u_.min(0)).astype(int).clip(0,N_-1); hi=np.ceil(u_.max(0)).astype(int).clip(0,N_-1); sh[lo[1]:hi[1]+1,lo[0]:hi[0]+1]=np.minimum(sh[lo[1]:hi[1]+1,lo[0]:hi[0]+1],1-.72*min(1,k_/9))
                for _ in range(4*N_//1024 if len(T_) else 4): sh=(sh*2+np.roll(sh,1,0)+np.roll(sh,-1,0)+np.roll(sh,1,1)+np.roll(sh,-1,1))/6
                a_=a_*sh[...,None]; q_=q_*sh[...,None]
        lit,_=relight(q_,a_,V,I,ct); png(f"{OUT}/{id}{os.environ.get('SFX','')}.png",lit,2.0)
        if os.environ.get("LIGHTONLY"):   # the mesh is the same: only the light, and how it falls on the hair, are new
            if hh: C=np.load(f"{bk}/{id}_hair.npy").astype('f'); print("KRL night",id,"hair light",round(float(C.mean()),4))
            [bpy.data.objects.remove(x) for x in d.objects]; continue
        V=np.hstack([V,skin(V,None,ct,rg,drop)]); face=[i for i,m in enumerate(b.data.materials) if m.name.endswith("_face")]; Fv,_=geo(b,["Bake"],world=False,sel=face); top=Fv[:,1].max(); hc=Fv[Fv[:,1]>top-.22]
        m=dict(body=put(id,V,I),head=[float(x) for x in (hc[:,0].mean(),top-.235,hc[:,2].mean())],pos=cast[id]["pos"],rot=cast[id]["rot"],stand=cast[id]["pose"].startswith("stand"),grip="grip" in cast[id])
        J=np.vstack([rg["j"],rg["eyes"],rg["eyes"]])-[0,0,drop]; hi=[str(n) for n in rg["names"]].index("head"); m["bones"]=[str(n) for n in rg["names"]]+["eye_l","eye_r","lid_l","lid_r"]; m["par"]=[int(x) for x in rg["par"]]+[hi]*4; m["joints"]=[[round(float(c),5) for c in(q[0],q[2],-q[1])] for q in J]; m["dirs"]=[[round(float(c),4) for c in(q[0],q[2],-q[1])] for q in rg["dir"]]; H=rg["headrot"]; m["face"]=[[round(float(c),4) for c in(q[0],q[2],-q[1])] for q in(H@[0,-1,0],H@[1,0,0])]
        fu=Fv[:,6:8]; m["faceUV"]=[float(x) for x in(fu[:,0].min(),fu[:,1].min(),fu[:,0].max(),fu[:,1].max())]
        h=o.get(id+"_hair")
        if h:
            C=np.load(f"{os.environ.get('HAIRBK',bk)}/{id}_hair.npy").astype('f'); m["hair"]=[]
            for i,mt in enumerate(h.data.materials):
                V,I=geo(h,["HairUV"],world=False,colors=C,sel=[i]); 
                if not len(I): continue
                V=np.hstack([V,skin(V,None,np.full(len(V),mt.name.split("_")[1].split(".")[0]),rg,drop)])
                img=[n.image for n in mt.node_tree.nodes if n.bl_idname=="ShaderNodeTexImage" and n.image and "Atlas" in n.image.name][0]; c=mt.node_tree.nodes["Principled BSDF"].inputs["Base Color"]; q=dict(put(f"{id}_h{len(m['hair'])}",V,I),atlas=img.name.split(".")[0],color=list(cast[id].get("hairc",[.012,.009,.008])) if not mt.name.split("_")[1].startswith("brows") else [.022,.015,.011]); m["hair"].append(q)
        m["pose"]=cast[id]["pose"]; man[id]=m; [bpy.data.objects.remove(x) for x in d.objects]
    if not os.environ.get("LIGHTONLY"): json.dump(man,open(OUT+"/people.json","w"))
    print("KRL people",len(man),"tris",sum(m["body"]["t"]+sum(h["t"] for h in m.get("hair",[])) for m in man.values()))
elif mode=="car":
    bk=a[2]; man={}; done=set()
    for part in("big","rest"):
        png(f"{OUT}/lm_{part}.png",np.load(f"{bk}/lm_{part}_dn.npy").astype("f"),6.0)
        if len(a)>3: png(f"{OUT}/lm_{part}_e.png",np.load(f"{a[3]}/lm_{part}_dn.npy").astype("f"),6.0)   # same light with empty seats
        if len(a)>5: png(f"{OUT}/lm_{part}_p.png",np.load(f"{a[5]}/lm_{part}_dn.npy").astype("f"),6.0)   # by night with people
        if len(a)>4: png(f"{OUT}/lm_{part}_n.png",np.load(f"{a[4]}/lm_{part}_dn.npy").astype("f"),6.0)   # by night
    for part in("big","rest"):
        with bpy.data.libraries.load(f"{bk}/geo_{part}.blend") as (s,d): d.objects=[n for n in s.objects if "__" in n]
        g={}
        for o in d.objects: g.setdefault(o.name.split("__")[0],[]).append(o)
        for mt,l in g.items():
            Vs=[];Is=[];k=0
            for o in l: V,I=geo(o,["UVMap","Light"]); Vs.append(V); Is.append(I+k); k+=len(V)
            man[mt]=dict(put("car_"+mt,np.vstack(Vs),np.concatenate(Is)),lm=part); done.add(mt)
    import bmesh   # leftovers that end in mid-air: empty advert frames and rack struts across the windows
    for o in list(bpy.data.objects):
        if o.library is None and o.name.startswith("alu__cove"): bpy.data.objects.remove(o)
        elif o.library is None and o.name.startswith("chrome__pipes"):
            bm=bmesh.new(); bm.from_mesh(o.data); kill=[]
            for f in bm.faces:
                c=[v.co for v in f.verts]; z=[q.z for q in c]; y=[q.y for q in c]
                if min(abs(q.x) for q in c)>.98 and max(y)-min(y)<.03 and min(z)>1.64 and min(z)<1.733: kill.append(f)
            bmesh.ops.delete(bm,geom=kill,context='FACES'); bm.to_mesh(o.data); bm.free(); print("KRL struts",len(kill))
    g={}
    for o in bpy.data.objects:
        if o.type=='MESH' and "__" in o.name and not o.name.startswith("inst") and o.library is None:
            mt=o.name.split("__")[0].split(".")[0]
            if mt not in done: g.setdefault(mt,[]).append(o)
    for mt,l in g.items():
        Vs=[];Is=[];k=0
        for o in l: V,I=geo(o,["UVMap"]); Vs.append(V); Is.append(I+k); k+=len(V)
        man[mt]=put("car_"+mt,np.vstack(Vs),np.concatenate(Is))
    for me in bpy.data.meshes:
        if me.name.startswith("proto_"): 
            if not me.uv_layers: me.uv_layers.new(name="UVMap")
            o=bpy.data.objects.new("p",me); V,I=geo(o,[me.uv_layers[0].name]); man[me.name]=put("car_"+me.name,V,I)
    json.dump(man,open(OUT+"/car.json","w")); print("KRL car",{k:v["t"] for k,v in man.items()})
