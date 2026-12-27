"""Run inside Blender on a saved and re-opened portrait."""
import bpy
from math import isfinite
import numpy as np
sc=bpy.context.scene
assert sc.render.engine=='CYCLES' and sc.camera.data.lens==85
assert sc.frame_start==1 and sc.frame_end==361 and sc.render.fps==24
hair=next(o for o in sc.objects if o.type=='CURVES')
assert len(hair.data.curves)==80000 and len(hair.data.points)==1840000
points=np.empty(len(hair.data.points)*3,'f4')
hair.data.position_data.foreach_get('vector',points)
assert np.isfinite(points).all()
radius=np.empty(len(hair.data.points),'f4')
hair.data.attributes['radius'].data.foreach_get('value',radius)
assert np.all(radius>0.) and np.all(radius.reshape(80000,-1)[:,0]>radius.reshape(80000,-1)[:,-1])
assert all(im.packed_file for im in bpy.data.images if im.source=='FILE' and im.users)
assert len([obj for obj in sc.objects if obj.type=='MESH' and obj.data.shape_keys])>=10
for frame in (1,27,53,144,196,208,220,361):
    sc.frame_set(frame)
    for obj in sc.objects:
        if obj.type!='MESH' or not obj.data.shape_keys:continue
        assert all(isfinite(k.value) for k in obj.data.shape_keys.key_blocks)
print('Verified',sc.name,len(hair.data.curves),'curves',len(hair.data.points),'points',len(sc.objects),'objects')
