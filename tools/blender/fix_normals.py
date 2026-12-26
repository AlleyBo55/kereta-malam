"""Turn inside-out carriage surfaces towards the cabin. blender -b carriage.blend -P fix_normals.py"""
import bpy
for o in bpy.data.objects:
    if o.type!='MESH': continue
    n=0
    if o.name.startswith("moquette"):
        if sum(p.area*p.normal.z for p in o.data.polygons)<0: [p.flip() for p in o.data.polygons if len(p.vertices)==4 and abs(p.normal.y)<.9]; n=1
    elif o.name in("wall__ends","steel__ends"):
        for p in o.data.polygons:
            if abs(p.normal.y)>.9 and abs(p.center.y)>9 and p.normal.y*p.center.y>0: p.flip(); n+=1
    if n: o.data.update(); print("KRL fixed",o.name,n)
bpy.ops.wm.save_mainfile(compress=True)
