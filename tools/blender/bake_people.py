"""Bakes path-traced light+colour into each passenger's own texture: blender -b carriage.blend -P bake_people.py -- lowdir outdir i/n [ids]"""
import sys, os, time; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, math, scene
a=sys.argv[sys.argv.index("--")+1:]; low,out=a[0],a[1]; I,N=map(int,a[2].split("/")); T=time.time(); os.makedirs(out,exist_ok=True); SP=int(os.environ.get("SPP","160")); RES=int(os.environ.get('RES','1024'))
R=scene.setup(low,SP); sc=bpy.context.scene; 
if os.environ.get("NIGHT"):   # no sun, no sky: only the tubes
    [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.type=='LIGHT' and o.data.type=='SUN']; w_=sc.world.node_tree; [setattr(n.inputs["Strength"],"default_value",0.) for n in w_.nodes if n.type=='BACKGROUND']
ids=a[3:] or [p["id"] for p in scene.P][I::N]; import fabric, skin; [(fabric.dress(R[q],q),skin.paint(R[q],q)) for q in list(R) if not q.endswith("_hair")]; print("KRL scene",round(time.time()-T,1),flush=True)
def only(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
sc.render.bake.margin=RES//170; sc.render.bake.use_clear=True
# living skin: light scattering under the surface, pores, fine mottling; cloth: weave shadows
def add(nt,t,**k):
    n=nt.nodes.new(t); [n.inputs[q].__setattr__("default_value",v) for q,v in k.items()]; return n
for m in bpy.data.materials:
    if not m.use_nodes or m.name.count("_")!=1 or "Principled BSDF" not in m.node_tree.nodes or m.get("live"): continue
    m["live"]=1; nt=m.node_tree; B=nt.nodes["Principled BSDF"]; kind=m.name.split("_")[1].split(".")[0]; L=nt.links
    if kind in("face","skin"):
        B.inputs["Subsurface Weight"].default_value=.55 if kind=="face" else .4; B.inputs["Subsurface Radius"].default_value=(1,.32,.16); B.inputs["Subsurface Scale"].default_value=.0055
        tc=nt.nodes.new("ShaderNodeTexCoord"); po=add(nt,"ShaderNodeTexVoronoi",Scale=850.0); fi=add(nt,"ShaderNodeTexNoise",Scale=260.0,Detail=4.0); mu=nt.nodes.new("ShaderNodeMath"); mu.operation='MULTIPLY_ADD'; mu.inputs[1].default_value=.6
        for n in(po,fi): L.new(tc.outputs["Object"],n.inputs["Vector"])
        L.new(po.outputs["Distance"],mu.inputs[0]); L.new(fi.outputs["Fac"],mu.inputs[2]); bu=add(nt,"ShaderNodeBump",Strength=.32,Distance=.0007); L.new(mu.outputs[0],bu.inputs["Height"]); L.new(bu.outputs[0],B.inputs["Normal"])
        src=B.inputs["Base Color"].links[0].from_socket; mo=add(nt,"ShaderNodeTexNoise",Scale=38.0,Detail=6.0); L.new(tc.outputs["Object"],mo.inputs["Vector"]); mr=nt.nodes.new("ShaderNodeMapRange"); mr.inputs[1].default_value=.3; mr.inputs[2].default_value=.7; mr.inputs[3].default_value=.90; mr.inputs[4].default_value=1.09; L.new(mo.outputs["Fac"],mr.inputs[0]); mx=nt.nodes.new("ShaderNodeMix"); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; L.new(src,mx.inputs[6]); L.new(mr.outputs[0],mx.inputs[7]); L.new(mx.outputs[2],B.inputs["Base Color"])
    if kind in("vest","vesto","vestr"):   # crisp safety stripes by position, not by triangle
        tc=nt.nodes.new("ShaderNodeTexCoord"); sp=nt.nodes.new("ShaderNodeSeparateXYZ"); L.new(tc.outputs["Object"],sp.inputs[0])
        def M(op,x,y,z=None):
            n=nt.nodes.new("ShaderNodeMath"); n.operation=op
            for i,v in enumerate((x,y,z)):
                if v is None: continue
                if isinstance(v,(int,float)): n.inputs[i].default_value=v
                else: L.new(v,n.inputs[i])
            return n.outputs[0]
        X,Z=sp.outputs[0],sp.outputs[2]; f=M('MAXIMUM',M('COMPARE',Z,1.00,.028),M('MAXIMUM',M('COMPARE',Z,1.15,.028),M('MULTIPLY',M('COMPARE',M('ABSOLUTE',X,0),.115,.024),M('GREATER_THAN',Z,1.17)))); mx=nt.nodes.new("ShaderNodeMix"); mx.data_type='RGBA'; mx.inputs[6].default_value=(.92,.13,.015,1); mx.inputs[7].default_value=(.60,.80,.03,1); L.new(f,mx.inputs[0]); [L.remove(l) for l in list(B.inputs["Base Color"].links)]; L.new(mx.outputs[2],B.inputs["Base Color"])
# guard uniform: vest panels, sewn border and cap badge are laid on by position (see uniform.py, uniform/art.py)
def vest(o):
    D=os.path.join(os.path.dirname(os.path.abspath(__file__)),"uniform")
    for m in o.data.materials:
        kd=m.name.split("_")[1].split(".")[0]
        if kd not in("shirt","cap"): continue
        nt=m.node_tree; L=nt.links; B=nt.nodes["Principled BSDF"]
        def M(op,x,y=0.,z=None):
            n=nt.nodes.new("ShaderNodeMath"); n.operation=op
            for i,v in enumerate((x,y,z)):
                if v is None: continue
                (n.inputs[i].__setattr__("default_value",v) if isinstance(v,(int,float)) else L.new(v,n.inputs[i]))
            return n.outputs[0]
        def mix(f,a,b):
            x=nt.nodes.new("ShaderNodeMix"); x.data_type='RGBA'; L.new(f,x.inputs[0])
            for i,v in((6,a),(7,b)): (x.inputs[i].__setattr__("default_value",(*v,1)) if isinstance(v,tuple) else L.new(v,x.inputs[i]))
            return x.outputs[2]
        at=nt.nodes.new("ShaderNodeAttribute"); at.attribute_name="uni"; sp=nt.nodes.new("ShaderNodeSeparateXYZ"); L.new(at.outputs["Vector"],sp.inputs[0]); X,Z,W=sp.outputs
        def art(f,u,v):
            c=nt.nodes.new("ShaderNodeCombineXYZ"); L.new(u,c.inputs[0]); L.new(v,c.inputs[1]); t=nt.nodes.new("ShaderNodeTexImage"); t.image=bpy.data.images.load(f"{D}/{f}.png",check_existing=True); t.extension='EXTEND'; L.new(c.outputs[0],t.inputs[0]); return t.outputs[0]
        old=B.inputs["Base Color"].links[0].from_socket if B.inputs["Base Color"].links else tuple(B.inputs["Base Color"].default_value)[:3]
        if kd=="cap": c=mix(M('GREATER_THAN',W,.5),(.022,.015,.012),art("cap_front",M('MULTIPLY_ADD',X,5.,.5),M('MULTIPLY_ADD',Z,1/.12,.01/.12))); L.new(c,B.inputs["Base Color"]); continue
        v=M('MULTIPLY_ADD',Z,1/.8,-.74/.8); c=mix(M('GREATER_THAN',W,.5),art("vest_back",M('MULTIPLY_ADD',X,-1/.56,.5),v),art("vest_front",M('MULTIPLY_ADD',X,1/.56,.5),v))
        a2=nt.nodes.new("ShaderNodeAttribute"); a2.attribute_name="vest"; f=a2.outputs["Fac"]; c=mix(M('LESS_THAN',f,.0075),c,(.60,.075,.010)); L.new(mix(M('GREATER_THAN',f,0.),old,c),B.inputs["Base Color"])
for o in R.values():
    if "uni" in o.data.attributes: vest(o)
# hair lets most light through for others, so heads aren't black underneath
for o in R.values():
    if o.name.endswith("_hair"):
        for m in o.data.materials:
            nt=m.node_tree
            if "lp" in nt.nodes: continue
            om=nt.nodes["Material Output"]; src=om.inputs[0].links[0].from_socket; lp=nt.nodes.new("ShaderNodeLightPath"); lp.name="lp"; tr=nt.nodes.new("ShaderNodeBsdfTransparent"); mx=nt.nodes.new("ShaderNodeMixShader"); mt=nt.nodes.new("ShaderNodeMath"); mt.operation='MULTIPLY'; mt.inputs[1].default_value=.55; nt.links.new(lp.outputs["Is Shadow Ray"],mt.inputs[0]); nt.links.new(mt.outputs[0],mx.inputs[0]); nt.links.new(src,mx.inputs[1]); nt.links.new(tr.outputs[0],mx.inputs[2]); nt.links.new(mx.outputs[0],om.inputs[0])
for id in ids:
    if id not in R or os.path.exists(f"{out}/{id}.npy"): continue
    t=time.time(); o=R[id]; only(o); o.data.uv_layers.active=o.data.uv_layers["Bake"]; img=bpy.data.images.new("bk",RES,RES,float_buffer=True,alpha=True)
    for m in o.data.materials:
        n=m.node_tree.nodes.new("ShaderNodeTexImage"); n.image=img; m.node_tree.nodes.active=n
    b=sc.render.bake; b.use_pass_direct=b.use_pass_indirect=b.use_pass_diffuse=b.use_pass_emit=True; b.use_pass_glossy=b.use_pass_transmission=False
    bpy.ops.object.bake(type='COMBINED',pass_filter={'DIRECT','INDIRECT','DIFFUSE','EMIT'},margin=RES//170,use_clear=True); q=np.empty(RES*RES*4,'f'); img.pixels.foreach_get(q); q=q.reshape(RES,RES,4)[...,:3]; np.save(f"{out}/{id}.npy",q.astype('f2'))
    hid=[x for x in bpy.data.objects if x!=o and x.type=='MESH' and not x.hide_render]; [setattr(x,'hide_render',True) for x in hid]   # own colour needs nobody else loaded
    sc.cycles.samples=16; bpy.ops.object.bake(type='DIFFUSE',pass_filter={'COLOR'},margin=RES//170,use_clear=True); [setattr(x,'hide_render',False) for x in hid]; w=np.empty(RES*RES*4,'f'); img.pixels.foreach_get(w); np.save(f"{out}/{id}_alb.npy",w.reshape(RES,RES,4)[...,:3].astype('f2')); sc.cycles.samples=SP; bpy.data.images.remove(img)
    h=R.get(id+"_hair")
    if h:   # hair: light only, per vertex
        only(h); sv=list(h.data.materials); wm=bpy.data.materials.get("hairlight")
        if not wm:
            wm=bpy.data.materials.new("hairlight"); wm.use_nodes=True; nt=wm.node_tree; [nt.nodes.remove(x) for x in list(nt.nodes) if x.type!='OUTPUT_MATERIAL']; om=[x for x in nt.nodes if x.type=='OUTPUT_MATERIAL'][0]; df=nt.nodes.new("ShaderNodeBsdfDiffuse"); df.inputs[0].default_value=(.5,.5,.5,1); tr=nt.nodes.new("ShaderNodeBsdfTransparent"); lp=nt.nodes.new("ShaderNodeLightPath"); mx=nt.nodes.new("ShaderNodeMixShader"); mt=nt.nodes.new("ShaderNodeMath"); mt.operation='MULTIPLY'; mt.inputs[1].default_value=.93; nt.links.new(lp.outputs["Is Shadow Ray"],mt.inputs[0]); nt.links.new(mt.outputs[0],mx.inputs[0]); nt.links.new(df.outputs[0],mx.inputs[1]); nt.links.new(tr.outputs[0],mx.inputs[2]); nt.links.new(mx.outputs[0],om.inputs[0])
        for i in range(len(sv)): h.data.materials[i]=wm
        h.data.color_attributes.active_color=h.data.color_attributes["Light"]; bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},target='VERTEX_COLORS',use_clear=True)
        c=np.empty(len(h.data.vertices)*4,'f'); h.data.color_attributes["Light"].data.foreach_get("color",c); np.save(f"{out}/{id}_hair.npy",c.reshape(-1,4)[:,:3].astype('f2'))
        for i,m in enumerate(sv): h.data.materials[i]=m
    print("KRL baked",id,round(time.time()-t,1),"mean",np.round(q[q.sum(2)>0].mean(0),3),"p99",round(float(np.percentile(q[q.sum(2)>0],99)),2),flush=True)
