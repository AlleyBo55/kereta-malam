"""(run fix_normals.py once first) Lightmaps for the carriage (light only, colour stays in crisp tiled textures) + a panorama for reflections.
blender -b carriage.blend -P bake_car.py -- lowdir outdir part      part: big | rest | env"""
import sys, os, time; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, math, scene
a=sys.argv[sys.argv.index("--")+1:]; low,out,part=a[:3]; T=time.time(); os.makedirs(out,exist_ok=True); SP=int(os.environ.get("SPP","128")); R=scene.setup(low,SP); sc=bpy.context.scene
if os.environ.get("NIGHT"):   # no sun, no sky: only the tubes
    [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.type=='LIGHT' and o.data.type=='SUN']; w=sc.world.node_tree; [setattr(n.inputs["Strength"],"default_value",0.) for n in w.nodes if n.type=='BACKGROUND']
GROUP={"big":["floor","wall","ceil"],"rest":["moquette","grey","board","tan","white","blind","print","yellow","red","bagblack","bagblue","bagbrown","bagred","black","rubber"]}
def only(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
if part=="env":
    c=bpy.data.objects.new("c",bpy.data.cameras.new("c")); sc.collection.objects.link(c); sc.camera=c; c.data.type='PANO'; c.data.panorama_type='EQUIRECTANGULAR'; c.location=(0,-3.2,1.35); c.rotation_euler=(math.pi/2,0,0); sc.render.resolution_x=1024; sc.render.resolution_y=512; sc.cycles.use_denoising=True; sc.render.image_settings.file_format='HDR'; sc.render.filepath=out+"/env.hdr"; bpy.ops.render.render(write_still=True); print("KRL env",round(time.time()-T,1)); sys.exit()
obs=[]
for o in list(bpy.data.objects):
    if o.type!='MESH' or "__" not in o.name or o.name.startswith("inst"): continue
    if o.name.split("__")[0] in GROUP[part]: obs.append(o)
dens={"floor":2.0,"wall":1.0,"ceil":.75,"moquette":1.7,"board":1,"print":.5,"black":.25,"rubber":.25,"grey":.7,"white":.8}
import bmesh
from mathutils import Vector
for o in obs:   # long surfaces become tiles so the light map can pack them tightly
    if o.name.split("__")[0] in("floor","wall","ceil","moquette"):
        bm=bmesh.new(); bm.from_mesh(o.data); st=2.44
        for k in range(-3,4):
            r=bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=Vector((0,k*st,0)),plane_no=Vector((0,1,0))); bmesh.ops.split_edges(bm,edges=[e for e in r["geom_cut"] if isinstance(e,bmesh.types.BMEdge)])
        bm.to_mesh(o.data); bm.free()
for o in obs:
    me=o.data; uv=me.uv_layers.new(name="Light"); me.uv_layers.active=uv; only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=0); bpy.ops.object.mode_set(mode='OBJECT')
    n=len(me.loops); q=np.empty(n*2,'f'); me.uv_layers["Light"].data.foreach_get("uv",q); q=q.reshape(-1,2); A=np.empty(len(me.polygons),'f'); me.polygons.foreach_get("area",A); me.calc_loop_triangles(); t=np.empty(len(me.loop_triangles)*3,'i'); me.loop_triangles.foreach_get("loops",t); p=q[t.reshape(-1,3)]; B=np.abs(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])).sum()/2
    q*=math.sqrt(A.sum()/max(B,1e-9))*dens.get(o.name.split("__")[0],.6); me.uv_layers["Light"].data.foreach_set("uv",q.ravel())
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active=obs[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=.0012); bpy.ops.object.mode_set(mode='OBJECT')
RES=2048; img=bpy.data.images.new("lm",RES,RES,float_buffer=True); 
for m in {m for o in obs for m in o.data.materials}: n=m.node_tree.nodes.new("ShaderNodeTexImage"); n.image=img; m.node_tree.nodes.active=n
b=sc.render.bake; b.margin=4; b.use_clear=True; print("KRL uv",round(time.time()-T,1),flush=True)
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=4,use_clear=True); q=np.empty(RES*RES*4,'f'); img.pixels.foreach_get(q); q=q.reshape(RES,RES,4)[...,:3]; np.save(f"{out}/lm_{part}.npy",q.astype('f2'))
bpy.data.libraries.write(f"{out}/geo_{part}.blend",set(obs),fake_user=True,compress=True); print("KRL lm",part,round(time.time()-T,1),"mean",q[q.sum(2)>0].mean(0),"filled",round(float((q.sum(2)>0).mean()),2),flush=True)
