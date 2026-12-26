"""Woven, knitted and printed cloth for every passenger, laid along each sleeve and leg the way sewn garments are.
fabric.dress(object, id): adds a per-corner 'cloth' map in metres and swaps plain garment colours for real textiles."""
import bpy, os, re, json, zlib, numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
D=os.path.dirname(os.path.abspath(__file__)); CAST={p["id"]:p for p in json.load(open(D+"/cast.json"))}; S=os.environ.get("KRL_S",D+"/../../.work"); N=640
# id: (cloth of the top, extra colours) ; anything not listed stays as cast.json says
TOP={"a01":("stripe",(.80,.82,.84)),"a03":("rib",),"a05":("breton",(.05,.07,.14)),"b01":("stripe",(.72,.60,.44)),"b02":("breton",(.52,.50,.46)),"b03":("heather",),"b05":("floral",(.10,.16,.30)),"b06":("knit",),
"c02":("floral",(.62,.42,.34)),"c03":("flannel",(.02,.03,.05),(.55,.42,.20)),"c05":("breton",(.16,.05,.05)),"c06":("heather",),"c07":("breton",(.62,.60,.55)),"d01":("linen",),"d02":("linen",),"d03":("heather",),"d04":("knit",),"d06":("flannel",(.05,.10,.08),(.62,.60,.50)),"d07":("breton",(.32,.06,.07)),
"e01":("heather",),"e02":("floral",(.66,.58,.40)),"e03":("flannel",(.03,.06,.14),(.70,.68,.62)),"e04":("breton",(.06,.10,.09)),"e05":("denim",),"e07":("heather",),"e08":("floral",(.24,.08,.22)),"a07":("cord",),"b07":("rib",),
"s01":("gingham",(.08,.16,.36)),"s02":("flannel",(.04,.07,.12),(.66,.60,.50)),"s03":("knit",),"s04":("stripe",(.30,.08,.10)),"s05":("stripe",(.16,.20,.30)),"s06":("cord",),"s07":("heather",),"s08":("flannel",(.02,.05,.08),(.50,.20,.12)),"s09":("flannel",(.015,.02,.02),(.52,.40,.10)),"s10":("gingham",(.22,.10,.16)),"s11":("flannel",(.05,.08,.20),(.60,.12,.08)),"s12":("rib",),"s13":("knit",),"s14":("denim",),"s16":("heather",),"s17":("floral",(.72,.50,.44))}
COL={"a01":(.20,.32,.50),"b01":(.46,.17,.02),"b02":(.045,.06,.16),"b03":(.42,.29,.03),"d04":(.46,.33,.17),"d06":(.22,.30,.22),"s01":(.58,.61,.64),"s04":(.52,.36,.34),"s06":(.36,.15,.055),"s11":(.30,.36,.44),"s12":(.34,.25,.17),"s17":(.17,.045,.07),"a03":(.46,.19,.21),"e08":(.40,.33,.46),"s13":(.17,.18,.20),"e03":(.26,.36,.42),"s02":(.20,.32,.38),"a05":(.54,.51,.46),"d07":(.55,.52,.50),"c07":(.03,.055,.12),"a07":(.045,.040,.036),"b07":(.20,.23,.12)}
def per(n,sg,r,ax=None):   # periodic smooth noise, unit deviation
    x=r.standard_normal((n,n) if ax is None else n); f=np.fft.fftfreq(n); g=np.exp(-2*(np.pi*f*sg)**2)
    x=np.fft.ifft2(np.fft.fft2(x)*g[:,None]*g[None]).real if ax is None else np.fft.ifft(np.fft.fft(x)*g).real; return (x-x.mean())/x.std()
def tile(kind,c,extra,seed):
    """returns albedo (n,n,3), height (n,n), size of the tile in metres"""
    r=np.random.RandomState(seed); n=N; c=np.array(c,float); y,x=np.mgrid[0:n,0:n]/n; T=.16; tau=2*np.pi
    yarn=1+.09*per(n,1.2,r,0)[None,:]+.09*per(n,1.2,r,0)[:,None]+.05*per(n,.8,r)+.05*per(n,30,r); h=np.zeros((n,n))+.5; k=1.
    lines=lambda t,q: (np.sin(tau*t*q)*.5+.5)
    if kind in("flannel","gingham","stripe","breton"):
        e=[np.array(q,float) for q in extra]
        def bands(t):
            if kind=="flannel":
                o=np.repeat(c[None],n,0); o=np.where(((t%.5<.17))[:,None],e[0],o); o=np.where(((t%.5>.30)&(t%.5<.33))[:,None],c*.45+e[0]*.35,o); o=np.where((np.abs(t%.5-.395)<.009)[:,None],e[1],o); return o
            if kind=="gingham": return np.where((((t*14)%1)<.5)[:,None],e[0],c)
            if kind=="stripe": return np.where((((t*22)%1)<.20)[:,None],e[0],c)
            return np.where((((t*7)%1)<.36)[:,None],e[0],c)
        b=bands(np.arange(n)/n); warp=b[None,:,:]; weft=b[:,None,:]
        if kind=="stripe": a=np.repeat(warp,n,0)
        elif kind=="breton": a=np.repeat(weft,n,1)
        else: tw=(np.sin(tau*(x+y)*80)*.5+.5)[...,None]; m=.30+.40*tw; a=warp*m+weft*(1-m)
        h=lines(x+y,80) if kind=="flannel" else lines(x,107)*lines(y,107); k=.35 if kind!="flannel" else .5; yarn=yarn+(.10*per(n,3,r) if kind=="flannel" else 0)
    elif kind=="cord": q=x*34; p=np.abs(np.sin(np.pi*q+.10*per(n,14,r))); p=p**.6; a=c*(.34+.80*p)[...,None]; h=p; k=1.6
    elif kind=="rib": q=x*24; p=np.clip(np.sin(tau*q+.12*per(n,16,r))*.9+.55,0,1); st=lines(y+np.abs((q%1)-.5)*.010,64); a=c*(.42+.66*p*(.82+.18*st))[...,None]; h=p*.8+st*.2; k=1.7
    elif kind=="knit":
        q=x*26; f=np.abs((q%1)-.5)*2; v=(y*34+f*.62+.05*per(n,10,r)); loop=np.sin(np.pi*(v%1))**.7*np.clip(1.25-f**4,0,1)*np.clip(f*5,.35,1); a=c*(.36+.78*loop)[...,None]; h=loop; k=1.9
    elif kind=="heather": m=per(n,1.0,r)*.6+per(n,2.2,r,0)[:,None]*.5; a=c[None,None]*(1+.0*x[...,None])+np.clip(m,-1.6,1.6)[...,None]*(c*.20+.018); h=lines(x,96)*.5+lines(y,96)*.5; k=.4
    elif kind=="linen": a=np.repeat(np.repeat(c[None,None],n,0),n,1); yarn=1+.13*per(n,1.6,r,0)[None,:]+.13*per(n,1.6,r,0)[:,None]+.05*per(n,.8,r); h=np.clip(yarn-.6,0,1); k=.6
    elif kind=="denim": tw=lines(x+y,88); s=.22*per(n,1.1,r,0)[None,:]+.12*per(n,.9,r); a=c*(.62+.62*np.clip(tw+s,0,1.3))[...,None]+.05*np.clip(1-tw+s,0,1)[...,None]; h=tw; k=.7
    elif kind=="floral":
        T=.26; a=np.repeat(np.repeat(c[None,None],n,0),n,1).copy(); e=np.array(extra[0],float); leaf=np.array([.10,.17,.07])*.6+c*.35
        for i in range(74):
            px,py,rad,t0=r.rand(),r.rand(),r.uniform(.014,.034),r.rand()*6.3; dx=(x-px+.5)%1-.5; dy=(y-py+.5)%1-.5; R_=np.hypot(dx,dy)
            if R_.min()>1: continue
            th=np.arctan2(dy,dx)+t0; pt=rad*(.62+.38*np.abs(np.cos(2.5*th)))
            lx=dx*np.cos(t0)+dy*np.sin(t0); ly=-dx*np.sin(t0)+dy*np.cos(t0); lf=((lx-rad*1.5)/(rad*1.1))**2+(ly/(rad*.30))**2<1; a[lf]=leaf*r.uniform(.8,1.2); on=R_<pt; a[on]=e*r.uniform(.75,1.15)*(.72+.38*(R_[on]/rad))[:,None]; a[R_<rad*.20]=np.array([.52,.34,.08])
        h=lines(x,150)*lines(y,150); k=.2
    else: a=np.repeat(np.repeat(c[None,None],n,0),n,1); h=lines(x+y,90); k=.4   # fine twill
    q={'knit':.22,'rib':.22,'cord':.25,'crepe':.16,'twill':.35,'heather':.35,'floral':.45}.get(kind,1.); yarn=1+(yarn-1)*q
    if kind=='denim': yarn=1+.07*per(n,1.6,r,0)[None,:]+.05*per(n,1.0,r)+.06*per(n,26,r)
    return np.clip(a*yarn[...,None],.002,.9),h,T,k
def image(name,a):
    n=a.shape[0]; q=np.ones((n,n,4),'f'); col=a.ndim==3; q[...,:3]=np.where(a<.0031308,a*12.92,1.055*np.clip(a,1e-6,1)**(1/2.4)-.055) if col else np.clip(a,0,1)[...,None]; im=bpy.data.images.new(name,n,n); im.colorspace_settings.name='sRGB' if col else 'Non-Color'; im.pixels.foreach_set(q[::-1].ravel()); im.update(); im.pack(); return im
def lay(o,pid):
    """per-corner (across, along) in metres around the torso, sleeve or leg each face belongs to"""
    rg=np.load(f"{S}/rig/{pid}.npz"); drop=float(re.search(r"drop (-?[\d.]+)",open(f"{S}/{os.environ.get('KRL_CAST_DIR','cast2')}/{pid}.log").read()).group(1)); nm=[str(q) for q in rg["names"]]; W=rg["w"].astype('f'); P=rg["v"]-[0,0,drop]; J={q:rg["j"][i]-np.array([0,0,drop]) for i,q in enumerate(nm)}
    if J["pelvis"].shape!=(3,): J={q:(rg["j"][i][:3,3]-np.array([0,0,drop])) for i,q in enumerate(nm)}
    segs=[("pelvis","neck_01",("pelvis","spine","neck","head","clavicle"),.155)]+[(a+s,b+s,(a+s,)+((b+s,) if a=="lowerarm" else ()),r_) for s in("_l","_r") for a,b,r_ in(("upperarm","lowerarm",.062),("lowerarm","hand",.050),("thigh","calf",.095),("calf","foot",.070))]
    nseg=[np.array([any(q==k or q.startswith(k+"_") for k in ks) for q in nm]) for _,_,ks,_ in segs]; ws=np.stack([W[:,m].sum(1) for m in nseg],1); own=ws.argmax(1)
    me=o.data; nv=len(me.vertices); co=np.empty(nv*3,'f'); me.vertices.foreach_get("co",co); co=co.reshape(-1,3); kd=KDTree(len(P)); [kd.insert(q,i) for i,q in enumerate(P)]; kd.balance()
    mi=np.empty(len(me.polygons),'i'); me.polygons.foreach_get("material_index",mi); fam=[m.name.split("_",1)[1].split(".")[0] if m else "" for m in me.materials]; ls=np.empty(len(me.polygons),'i'); lt=ls.copy(); me.polygons.foreach_get("loop_start",ls); me.polygons.foreach_get("loop_total",lt); lv=np.empty(len(me.loops),'i'); me.loops.foreach_get("vertex_index",lv)
    use=np.isin(np.array(fam)[mi],["shirt","pants","placket"]); vi=np.unique(np.concatenate([lv[ls[f]:ls[f]+lt[f]] for f in np.where(use)[0]])); vs=np.zeros(nv,'i'); vs[vi]=[own[kd.find(Vector(co[i]))[1]] for i in vi]
    fr=[]; ref={}
    for a,b,_,r_ in segs:
        p=J[a]; ax=J[b]-p; L=np.linalg.norm(ax); ax/=L; side=a[-2:]; f=ref.get((side,b[0]!='c' and a[0] in "ul")); f=np.array([0,-1.,0]) if f is None or a[0]in"tp" else f; f=f-ax*(f@ax); f/=np.linalg.norm(f)+1e-9; ref[(side,b[0]!='c' and a[0] in "ul")]=f; fr.append((p,ax,f,np.cross(ax,f),r_,L))
    out=np.zeros((len(lv),2),'f'); wear=np.zeros(len(lv),'f')
    for f in np.where(use)[0]:
        l=np.arange(ls[f],ls[f]+lt[f]); v=lv[l]; s=np.bincount(vs[v],minlength=9).argmax(); 
        if fam[mi[f]]=="pants" and s==0: s=0
        p,ax,e1,e2,r_,L=fr[s]; d=co[v]-p; t=np.arctan2(d@e2,d@e1); t=t[0]+(t-t[0]+np.pi)%(2*np.pi)-np.pi; al=d@ax; off=L if False else {0:0,1:0,5:0}.get(s,0); out[l,0]=t*r_; out[l,1]=al+(fr[s-1][5] if s in(2,4,6,8) else 0)
        if s==0 and fam[mi[f]]!="pants":   # front and back panels are cut flat; only the sides turn the corner
            x=d@e2; fx=d@e1; mx_=x.mean(); side=abs(mx_)>.150 and al.mean()<L*.80; out[l,0]=np.sign(mx_)*(.150+.10-fx) if side else (x if fx.mean()>0 else .5-x)
        if s in(3,7): wear[l]=np.exp(-((al/L-.42)/.26)**2)*np.clip(np.cos(t)*.9+.25,0,1)
        if s in(4,8): wear[l]=.7*np.exp(-((al/L-.02)/.12)**2)*np.clip(np.cos(t)+.1,0,1)
    u=me.uv_layers.new(name="cloth",do_init=False); u.data.foreach_set("uv",out.ravel()); w=me.attributes.new("wear",'FLOAT','CORNER'); w.data.foreach_set("value",wear)
    return fam
def weave(m,kind,c,extra,seed,fade=0,strength=1.):
    nt=m.node_tree; X=nt.nodes; L=nt.links; B=X["Principled BSDF"]; a,h,T,k=tile(kind,c,extra,seed); uv=X.new("ShaderNodeUVMap"); uv.uv_map="cloth"; mp=X.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value=(1/T,1/T,1); L.new(uv.outputs[0],mp.inputs[0])
    t=X.new("ShaderNodeTexImage"); t.image=image(m.name+"_w",a); q=X.new("ShaderNodeTexImage"); q.image=image(m.name+"_h",h); [L.new(mp.outputs[0],z.inputs[0]) for z in(t,q)]; src=t.outputs[0]
    # uneven wash and creases, in the garment's own space
    tc=X.new("ShaderNodeTexCoord"); ns=X.new("ShaderNodeTexNoise"); ns.inputs["Scale"].default_value=9; ns.inputs["Detail"].default_value=7; L.new(tc.outputs["Object"],ns.inputs["Vector"]); mr=X.new("ShaderNodeMapRange"); mr.inputs[1].default_value=.25; mr.inputs[2].default_value=.75; mr.inputs[3].default_value=.80; mr.inputs[4].default_value=1.14; L.new(ns.outputs["Fac"],mr.inputs[0]); mx=X.new("ShaderNodeMix"); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; L.new(src,mx.inputs[6]); L.new(mr.outputs[0],mx.inputs[7]); src=mx.outputs[2]
    if fade: at=X.new("ShaderNodeAttribute"); at.attribute_name="wear"; f=X.new("ShaderNodeMath"); f.operation='MULTIPLY'; f.inputs[1].default_value=fade; L.new(at.outputs["Fac"],f.inputs[0]); m2=X.new("ShaderNodeMix"); m2.data_type='RGBA'; L.new(f.outputs[0],m2.inputs[0]); L.new(src,m2.inputs[6]); m2.inputs[7].default_value=(*(np.array(c)*1.5+.13),1); src=m2.outputs[2]
    L.new(src,B.inputs["Base Color"]); cr=X.new("ShaderNodeTexNoise"); cr.inputs["Scale"].default_value=26; cr.inputs["Detail"].default_value=3; cr.inputs["Distortion"].default_value=1.2; L.new(tc.outputs["Object"],cr.inputs["Vector"]); b1=X.new("ShaderNodeBump"); b1.inputs["Strength"].default_value=.55; b1.inputs["Distance"].default_value=.0035; L.new(cr.outputs["Fac"],b1.inputs["Height"])
    b2=X.new("ShaderNodeBump"); b2.inputs["Strength"].default_value=min(1,.75*strength); b2.inputs["Distance"].default_value=.0009*k; L.new(q.outputs[0],b2.inputs["Height"]); L.new(b1.outputs[0],b2.inputs["Normal"]); L.new(b2.outputs[0],B.inputs["Normal"]); B.inputs["Roughness"].default_value=.92
def dress(o,pid):
    p=CAST[pid]; fam=lay(o,pid); sd=zlib.crc32(pid.encode())%99991; top=TOP.get(pid); t=p["outfit"]["top"]; b=p["outfit"]["bottom"]
    for m,f in zip(o.data.materials,fam):
        if f in("shirt","placket") and top: weave(m,top[0],COL.get(pid,t["c"]),top[1:],sd,.0)
        elif f=="shirt" and t.get("p") in("kawung","parang"):   # batik follows the sleeve too
            nt=m.node_tree
            for n in nt.nodes:
                if n.type=='TEX_IMAGE' and n.projection=='BOX' and n.projection_blend<.28: n.projection='FLAT'; mp=n.inputs[0].links[0].from_node; uv=nt.nodes.new("ShaderNodeUVMap"); uv.uv_map="cloth"; nt.links.new(uv.outputs[0],mp.inputs[0])
        elif f=="pants" and b["kind"] in("jeans","trousers"):
            c=b["c"]
            if b["kind"]=="jeans": weave(m,"denim",[q*.92 for q in c],(),sd+1,.42 if max(c)>.05 else .16)
            elif c[0]>.1: weave(m,"cord" if pid in("b02","c07") else "twill",[q*.8 for q in c],(),sd+1,.10)
            else: weave(m,"twill",c,(),sd+1,.05)
        elif f=="pants": weave(m,"crepe",[q*.95 for q in b["c"]],(),sd+1)
        elif f=="hijab" and pid in("c02","e02","b07","s12","a02","e06"): pass
