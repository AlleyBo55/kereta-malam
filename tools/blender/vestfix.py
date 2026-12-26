"""The guard's safety vest becomes part of the shirt surface: a smooth armhole at the real shoulder joint, clean hem and neck. blender -b low/g01.blend -P vestfix.py -- <S>"""
import bpy,bmesh,sys,re,numpy as np
from mathutils.kdtree import KDTree
S=sys.argv[sys.argv.index("--")+1]; pid="g01"; o=bpy.data.objects[pid]; me=o.data; mi=np.empty(len(me.polygons),'i'); me.polygons.foreach_get("material_index",mi); K=[m.name.split("_")[1].split(".")[0] for m in me.materials]
n=len(me.vertices); co=np.empty(n*3,'f'); me.vertices.foreach_get("co",co); co=co.reshape(-1,3); kind=np.array([K[i] for i in mi]); used=lambda *k: sorted({v for p in me.polygons if kind[p.index] in k for v in p.vertices})
vv=used("vest","vesto","vestr"); sv=used("shirt"); tr=KDTree(len(vv)); [tr.insert(co[i],i) for i in vv]; tr.balance()
rg=np.load(f"{S}/rig/{pid}.npz"); drop=float(re.search(r"drop (-?[\d.]+)",open(f"{S}/cast2/{pid}.log").read()).group(1)); N=[str(x) for x in rg["names"]]; P=rg["v"]-[0,0,drop]; W=rg["w"]; arm=W[:,[i for i,x in enumerate(N) if x.startswith(("upperarm","lowerarm","hand"))]].sum(1); tb=KDTree(len(P)); [tb.insert(p,i) for i,p in enumerate(P)]; tb.balance()
a=np.zeros(n,'f'); zlo=float(np.percentile(co[vv][:,2],1.5))+.015
for i in sv:
    near=tr.find(co[i])[2]; aw=np.mean([arm[k] for _,k,_ in tb.find_n(co[i],4)]); a[i]=min(1. if near<.022 else 0., np.clip((.62-aw)/.3,0,1), np.clip((co[i,2]-zlo)/.02+.5,0,1))
E=np.empty(len(me.edges)*2,'i'); me.edges.foreach_get("vertices",E); E=E.reshape(-1,2); m=np.zeros(n,bool); m[sv]=1
# corners of the shirt that share a place are smoothed together
key=np.unique(np.round(co*20000).astype('i'),axis=0,return_inverse=True)[1].ravel(); k=key.max()+1; E=E[m[E].all(1)]; E=key[E]; v=np.zeros(k); np.maximum.at(v,key[sv],a[sv]); deg=np.bincount(E.ravel(),minlength=k).clip(1)
for _ in range(9): s=np.bincount(E[:,0],v[E[:,1]],k)+np.bincount(E[:,1],v[E[:,0]],k); v=np.where(deg>1,.4*v+.6*s/deg,v)
a=np.where(m,v[key],0.).astype('f'); at=me.attributes.new("vest",'FLOAT','POINT'); at.data.foreach_set("value",a)
nr=np.empty(n*3,'f'); me.vertices.foreach_get("normal",nr); t=np.clip((a-.42)/.16,0,1); co=co+nr.reshape(-1,3)*(t*t*(3-2*t))[:,None]*.006
kill=[p.index for p in me.polygons if K[mi[p.index]] in("vest","vesto","vestr") or (K[mi[p.index]] in("placket","button") and tr.find(p.center)[2]<.018)]
me.vertices.foreach_set("co",co.astype('f').ravel()); bm=bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[bm.faces[i] for i in kill],context='FACES'); bm.to_mesh(me); bm.free(); me.update(); print("KRL vest",len(vv),"killed",len(kill),"covered",round(float((a[sv]>.5).mean()),2)); bpy.ops.wm.save_mainfile(compress=True)
