"""High-detail passenger -> one light web mesh (~12k tris) + hair cards. blender -b cast/<id>.blend -P low.py -- <outdir>"""
import bpy, bmesh, sys, os, time, math, numpy as np
OUT=sys.argv[sys.argv.index("--")+1]; PID=os.path.basename(bpy.data.filepath)[:-6]; T=time.time(); col=bpy.context.scene.collection
def only(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
def tris(o): o.data.calc_loop_triangles(); return len(o.data.loop_triangles)
GO={"shirt":8000,"pants":4200,"hijab":5600,"shoe":420,"bag":800,"vest":2600,"mask":600,"strap":260,"hair":12600,"lash":2700,"mustache":900,"goatee":900,"brows":900,"lanyard":120,"placket":120,"cap":1700,"bagpocket":400,"bagzip":160,"baghandle":120,"shoelace":44,"shoeseam":90}; QF=float(os.environ.get("KRL_Q","1")); GO={k:int(v*(QF if k not in("shoelace","shoeseam","bagzip","baghandle") else 1)) for k,v in GO.items()}
obs=[o for o in bpy.data.objects if o.type=='MESH']; hair=[]; body=[]
def keepn(o):
    """take the detailed surface's shading, except where the lookup landed on the inside of a fold"""
    me=o.data; n=len(me.loops); g=lambda: (lambda a:(me.corner_normals.foreach_get("vector",a),a.reshape(-1,3))[1])(np.empty(n*3,'f')).copy()
    me.polygons.foreach_set("use_smooth",np.ones(len(me.polygons),bool)); me.update(); own=g(); bpy.ops.object.modifier_apply(modifier="n"); me=o.data; new=g()
    fn=np.empty(len(me.polygons)*3,'f'); me.polygons.foreach_get("normal",fn); lt=np.empty(len(me.polygons),'i'); me.polygons.foreach_get("loop_total",lt); fn=np.repeat(fn.reshape(-1,3),lt,0)
    bad=((new*own).sum(1)<.55)|((new*fn).sum(1)<.25); new[bad]=own[bad]; me.normals_split_custom_set(new.tolist())
for o in obs:
    if "FullBody" in o.name:
        bm=bmesh.new(); bm.from_mesh(o.data); seen=set(); kill=[]
        for f in bm.faces:
            if f in seen: continue
            st=[f]; seen.add(f); c=[]
            while st:
                q=st.pop(); c.append(q)
                for e in q.edges:
                    for g in e.link_faces:
                        if g not in seen: seen.add(g); st.append(g)
            if len(c)<160 and not any(o.data.materials[q.material_index].name.endswith("_eye") for q in c): kill+=c
        bmesh.ops.delete(bm,geom=kill,context='FACES'); bm.to_mesh(o.data); bm.free(); print("KRL crumbs",len(kill))
for o in obs:
    only(o); 
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    n=o.name; isb="FullBody" in n; ish=n.split(".")[0] in("hair","mustache","goatee","brows","lash")
    key="body" if isb else next((k for k in sorted(GO,key=len,reverse=True) if n.startswith(k)),None); goal=int(9500*QF) if isb else GO.get(key,10**9); t=tris(o)
    if ish and t>goal:   # drop whole strand cards, widen the ones that stay
        pass
    if t>goal*1.05:
        hi=o.copy(); hi.data=o.data.copy(); col.objects.link(hi)
        if isb:
            g=o.vertex_groups.new(name="dec"); w=np.ones(len(o.data.vertices)); 
            for p in o.data.polygons:
                nm=o.data.materials[p.material_index].name
                if nm.endswith("_face"): 
                    for v in p.vertices: w[v]=.22
                elif nm.endswith("_eye"):
                    for v in p.vertices: w[v]=.5
            [g.add([i],float(x),'REPLACE') for i,x in enumerate(w)]
        d=o.modifiers.new("d",'DECIMATE'); d.ratio=goal/t; d.use_collapse_triangulate=True
        if isb: d.vertex_group="dec"; d.vertex_group_factor=1
        only(o); bpy.ops.object.modifier_apply(modifier="d")
        if not ish: x=o.modifiers.new("n",'DATA_TRANSFER'); x.object=hi; x.use_loop_data=True; x.data_types_loops={'CUSTOM_NORMAL'}; x.loop_mapping='POLYINTERP_NEAREST'; keepn(o)
        bpy.data.objects.remove(hi)
    (hair if ish else body).append(o)
cnt={}
def area_scale(o,sel,uv,w):
    me=o.data; n=len(me.polygons); L=len(me.loops); sel=np.asarray(sel,bool); a=np.empty(n,'f'); me.polygons.foreach_get("area",a); lt=np.empty(n,'i'); me.polygons.foreach_get("loop_total",lt); st=np.empty(n,'i'); me.polygons.foreach_get("loop_start",st); q=np.empty(L*2,'f'); uv.data.foreach_get("uv",q); q=q.reshape(-1,2)
    nx=np.arange(L)+1; nx[st+lt-1]=st; own=np.repeat(np.arange(n),lt); cr=(q[:,0]*q[nx,1]-q[nx,0]*q[:,1]).astype('d'); B=np.abs(np.bincount(own,cr,n))[sel].sum()/2; k=math.sqrt(float(a[sel].sum())/max(B,1e-12))*w; q[sel[own]]*=k; uv.data.foreach_set("uv",q.ravel())
for o in body:
    me=o.data; cnt[o.name.split("_Full")[0]]=tris(o)
    if "DiffuseUV" not in me.uv_layers: 
        while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        me.uv_layers.new(name="DiffuseUV")
    uv=me.uv_layers.new(name="Bake"); me.uv_layers.active=uv; uv.active_render=False
    nm=[me.materials[p.material_index].name if me.materials else "" for p in me.polygons]; face=[n.endswith("_face") for n in nm]; skin=[n.endswith("_skin") for n in nm]
    only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.object.mode_set(mode='OBJECT')
    cloth=o.name.split(".")[0] in("shirt","pants","hijab","vest"); sv=None
    if cloth:   # cut the pattern on a ironed-flat copy: a few large pieces like real tailoring, never one scrap per wrinkle
        sv=np.empty(len(me.vertices)*3,'f'); me.vertices.foreach_get("co",sv); x=o.modifiers.new("iron",'SMOOTH'); x.factor=.6; x.iterations=60; dg=bpy.context.evaluated_depsgraph_get(); e_=o.evaluated_get(dg).to_mesh(); q_=np.empty(len(me.vertices)*3,'f'); e_.vertices.foreach_get("co",q_); o.modifiers.remove(x); me.vertices.foreach_set("co",q_); me.update()
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(80 if cloth else 72),island_margin=0,area_weight=.8 if cloth else .6); bpy.ops.object.mode_set(mode='OBJECT'); uv=me.uv_layers["Bake"]
    if cloth: me.vertices.foreach_set("co",sv); me.update()
    if any(face):
        d=me.uv_layers["DiffuseUV"]
        lt=np.empty(len(me.polygons),'i'); me.polygons.foreach_get("loop_total",lt); part=np.repeat(np.where(face,10,np.where(skin,20,0)),lt); q=np.empty(len(me.loops)*2,'f'); r=q.copy(); uv.data.foreach_get("uv",q); d.data.foreach_get("uv",r); q=q.reshape(-1,2); q[part>0]=r.reshape(-1,2)[part>0]; uv.data.foreach_set("uv",q.ravel())
        area_scale(o,face,uv,3.3); eye=[n.endswith("_eye") for n in nm]; area_scale(o,eye,uv,3); area_scale(o,skin,uv,1.5)
        r=np.empty(len(me.loops)*2,'f'); uv.data.foreach_get("uv",r); r=r.reshape(-1,2); r[:,0]+=part; uv.data.foreach_set("uv",r.ravel())   # keep face, skin and eyes apart so islands never touch before packing
    else: area_scale(o,[True]*len(me.polygons),uv,{"idcard":1.5,"letters":1.6,"phone":1,"screen":1.6,"mask":1.6}.get(o.name.split(".")[0],1))
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in body]; b=[o for o in body if "FullBody" in o.name][0]; bpy.context.view_layer.objects.active=b; bpy.ops.object.join(); b.name=PID; b.data.name=PID
b.data.uv_layers.active=b.data.uv_layers["Bake"]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=.0035); bpy.ops.object.mode_set(mode='OBJECT')
if hair:
    bpy.ops.object.select_all(action='DESELECT')
    for h in hair:
        # tag each card set with its atlas so the browser can pick the texture
        h.select_set(True)
        for m in h.data.materials: m["atlas"]=[n.image.name for n in m.node_tree.nodes if n.bl_idname=="ShaderNodeTexImage"][0]
        if len(h.data.color_attributes)==0: h.data.color_attributes.new("Light",'FLOAT_COLOR','POINT')
        cnt[h.name]=tris(h)
    bpy.context.view_layer.objects.active=hair[0]; bpy.ops.object.join() if len(hair)>1 else None; hair[0].name=PID+"_hair"
b.vertex_groups.clear(); os.makedirs(OUT,exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/{PID}.blend",compress=True); print("KRL low",PID,round(time.time()-T,1),"tris",tris(b),"hair",tris(hair[0]) if hair else 0,cnt)
