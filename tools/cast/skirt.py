"""Extract the denim skirt and round off its low polygon silhouette (run in Blender)."""
import bpy,numpy as np
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath='.work/floral/mini/scene.gltf')
o=next(o for o in bpy.context.scene.objects if o.type=='MESH' and o.name.startswith('Jeans')); bpy.context.view_layer.objects.active=o
w=o.modifiers.new('w','WELD'); w.merge_threshold=.01
m=o.modifiers.new('s','SUBSURF'); m.levels=2; m.uv_smooth='PRESERVE_BOUNDARIES'; o.modifiers.new('t','TRIANGULATE')
e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; p=np.array([o.matrix_world@v.co for v in e.vertices],float)[:,[0,2,1]]*[.01,.01,-.01]
v=np.array([l.vertex_index for l in e.loops]); uv=np.array([l.uv for l in e.uv_layers.active.data]); u,i=np.unique(np.c_[v,np.rint(uv*30000)].astype(int),axis=0,return_inverse=True)
np.savez('.work/cast/skirt.npz',p=p[u[:,0]],uv=u[:,1:]/30000,tri=i.reshape(-1,3)); print('skirt',len(u),len(v)//3)
