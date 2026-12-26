"""Bake the supplied Standing Idle FBX's own skeleton, weights and six-second
loop for the game. Run Blender --background --factory-startup --disable-autoexec
--python tools/blender/floral.py -- /absolute/path/to/beautiful-young-woman-wearing-a-floral-dress.zip
then run wardrobe.py and node tools/web/pack-floral.mjs. No edits to the source archive.
"""
from pathlib import Path
import json, sys, zipfile
import bpy
import numpy as np

out=Path('.work/floral')
out.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(sys.argv[sys.argv.index('--')+1]) as archive:
    for src in ('source/Standing Idle.fbx','textures/Image_0.jpeg','textures/Image_2.jpeg'):
        (out/Path(src).name).write_bytes(archive.read(src))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(out.resolve()/'Standing Idle.fbx'),use_image_search=False,use_anim=True)
s=bpy.context.scene
o=next(o for o in s.objects if o.type=='MESH')
r=next(o for o in s.objects if o.type=='ARMATURE')
names=[g.name for g in o.vertex_groups]
assert len(names)<=56
# Keep geometry in the FBX's own bind frame for facial landmarks. Map every
# sampled bone matrix to Y-up, with feet level and 1.68 m crown height.
R=np.array([[1,0,0,0],[0,0,1,0],[0,-1,0,0],[0,0,0,1]],float)
P=np.eye(4)
P[:3,:3]*=.887
P[:3,3]=[-.069,.007,-.016]
bind=R@np.array(r.matrix_world)
pivots=np.array([(bind@np.append(r.data.bones[name].head_local,1))[:3] for name in names])
restInv=np.linalg.inv(np.array([bind@np.array(r.data.bones[name].matrix_local) for name in names]))
frames=[]
for frame in range(1,182,3):
    s.frame_set(frame)
    joint=P@R@np.array(r.matrix_world)
    mats=joint@np.array([np.array(r.pose.bones[name].matrix) for name in names])@restInv
    frames.append(mats[:,:3])
assert np.abs(frames[0]-frames[-1]).max()<.003
np.array(frames,dtype='<f4').tofile(out/'motion.raw')
(out/'rig.json').write_text(json.dumps(dict(names=[name.split(':')[-1] for name in names],pivots=pivots.round(6).tolist(),frames=len(frames)),separators=(',',':')))
print('rig',len(names),'bones',len(frames),'frames')
r.data.pose_position='REST'
s.frame_set(1)
# Densest detail on hands, eyelids and lips. Share the one mesh and clip
# between both appearances, with a smaller geometry for compact devices.
mask=o.vertex_groups.new(name='silhouette')
mask.add([v.index for v in o.data.vertices if v.co.z>.677 and abs(v.co.x)<.082 and v.co.y<-.034],1,'REPLACE')
modifier=o.modifiers.new('Dress LOD','DECIMATE')
modifier.vertex_group=mask.name
modifier.vertex_group_factor=1.1
modifier.invert_vertex_group=True
modifier.use_collapse_triangulate=True
def values(items,attr,k,t='f4'):
    raw=np.empty(len(items)*k,t)
    items.foreach_get(attr,raw)
    return raw.reshape(-1,k)
for suffix,ratio in [('',.38),('-s',.175)]:
    modifier.ratio=ratio
    bpy.context.view_layer.update()
    mesh=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    M=R@np.array(o.matrix_world)
    xyz=values(mesh.vertices,'co',3)@M[:3,:3].T+M[:3,3]
    norm=values(mesh.vertices,'normal',3)@M[:3,:3].T
    v=values(mesh.loops,'vertex_index',1,'i4').ravel()
    uv=values(mesh.uv_layers.active.data,'uv',2)
    assert len(mesh.polygons)*3==len(v) and np.isfinite(uv).all()
    ids=np.zeros((len(mesh.vertices),4),dtype='u1')
    weights=np.zeros_like(ids)
    for row,vert in enumerate(mesh.vertices):
        groups=sorted(((g.weight,g.group) for g in vert.groups if g.group<len(names) and g.weight>0),reverse=True)[:4]
        assert groups
        total=sum(g[0] for g in groups)
        for j,(w,bone) in enumerate(groups):
            ids[row,j]=bone
            weights[row,j]=round(w*255/total)
        weights[row,0]=int(weights[row,0])+255-int(weights[row].sum())
    # Weld UV corners, keep four normalized influences. 24 bytes per vertex.
    uv=np.rint(uv*30000)
    assert np.abs(uv).max()<32768
    unique,tri=np.unique(np.c_[v,uv].astype('i4'),axis=0,return_inverse=True)
    idx=unique[:,0]
    packed=np.c_[xyz[idx]*30000,norm[idx]*32000,unique[:,1:]]
    assert np.abs(packed).max()<32768
    raw=np.c_[np.rint(packed).astype('<i2').view('u1'),ids[idx],weights[idx]]
    raw.tofile(out/('mesh'+suffix+'.raw'))
    tri.astype('<u4').tofile(out/('tris'+suffix+'.raw'))
    print(suffix,len(mesh.vertices),len(idx),len(v)//3,xyz.min(0),xyz.max(0))
