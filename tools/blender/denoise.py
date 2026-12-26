"""OIDN denoise of baked maps, guided by their clean albedo: blender -b -P denoise.py -- dir names..."""
import bpy, sys, os, time, numpy as np
a=sys.argv[sys.argv.index("--")+1:]; D=a[0]; T=time.time(); sc=bpy.context.scene
ng=bpy.data.node_groups.new("c","CompositorNodeTree"); sc.compositing_node_group=ng; ng.interface.new_socket("Image",in_out='OUTPUT',socket_type='NodeSocketColor'); go=ng.nodes.new("NodeGroupOutput"); im=ng.nodes.new("CompositorNodeImage"); al=ng.nodes.new("CompositorNodeImage"); dn=ng.nodes.new("CompositorNodeDenoise"); print([i.name for i in dn.inputs])
ng.links.new(im.outputs[0],dn.inputs["Image"]); ng.links.new(dn.outputs[0],go.inputs[0]); 
for k in("HDR","Use HDR"):
    if k in dn.inputs: dn.inputs[k].default_value=True
sc.render.engine='BLENDER_WORKBENCH'; sc.render.use_compositing=True; sc.render.image_settings.file_format='OPEN_EXR'; sc.render.image_settings.color_depth='16'; sc.view_settings.view_transform='Raw'
if not sc.camera: c=bpy.data.objects.new("c",bpy.data.cameras.new("c")); sc.collection.objects.link(c); sc.camera=c
def mk(n,q): h,w=q.shape[:2]; i=bpy.data.images.new(n,w,h,float_buffer=True); i.colorspace_settings.name='Linear Rec.709'; i.pixels.foreach_set(np.dstack([q,np.ones((h,w))]).astype('f').ravel()); i.filepath_raw=f"{D}/_{n}.exr"; i.file_format='OPEN_EXR'; i.save(); bpy.data.images.remove(i); return bpy.data.images.load(f"{D}/_{n}.exr")
for n in a[1:]:
    q=np.load(f"{D}/{n}.npy").astype('f'); h,w=q.shape[:2]; im.image=mk(n+"_i",q); f=f"{D}/{n}_alb.npy"
    for l in list(dn.inputs["Albedo"].links): ng.links.remove(l)
    if os.path.exists(f): al.image=mk(n+"_a",np.load(f).astype('f')); ng.links.new(al.outputs[0],dn.inputs["Albedo"])
    sc.render.resolution_x=w; sc.render.resolution_y=h; sc.render.resolution_percentage=100; sc.render.filepath=f"{D}/{n}_dn.exr"; bpy.ops.render.render(write_still=True)
    r=bpy.data.images.load(f"{D}/{n}_dn.exr"); o=np.empty(w*h*4,'f'); r.pixels.foreach_get(o); o=o.reshape(h,w,4)[...,:3]; np.save(f"{D}/{n}_dn.npy",o.astype('f2')); print("KRL dn",n,round(time.time()-T,1),"noise",round(float(np.abs(np.diff(q,axis=1)).mean()),4),"->",round(float(np.abs(np.diff(o,axis=1)).mean()),4),"mean",round(float(q.mean()),4),round(float(o.mean()),4),flush=True)
    for x in list(bpy.data.images): bpy.data.images.remove(x)
    [os.remove(f"{D}/_{n}_{k}.exr") for k in "ia" if os.path.exists(f"{D}/_{n}_{k}.exr")]; os.remove(f"{D}/{n}_dn.exr")
