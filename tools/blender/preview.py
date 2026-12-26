"""Quick look at finished people: blender -b file.blend -P preview.py -- out.png"""
import bpy,sys,math; from mathutils import Vector
out=sys.argv[-1]; sc=bpy.context.scene; sc.render.engine='CYCLES'; p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices(); [setattr(d,'use',d.type=='METAL') for d in p.devices]; sc.cycles.device='GPU'; sc.cycles.samples=32; sc.cycles.transparent_max_bounces=64; sc.cycles.use_denoising=True; sc.render.resolution_x=520; sc.render.resolution_y=700
w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True; w.node_tree.nodes["Background"].inputs[0].default_value=(.8,.85,.9,1); w.node_tree.nodes["Background"].inputs[1].default_value=.35
for x in(-.6,.6): l=bpy.data.objects.new("l",bpy.data.lights.new("l","AREA")); l.data.shape='RECTANGLE'; l.data.size=.2; l.data.size_y=4; l.data.energy=45; l.location=(x,-.6,2.3); sc.collection.objects.link(l)
bpy.ops.mesh.primitive_plane_add(size=6); H=max(v.co.z for o in bpy.data.objects if o.name.startswith("Aoi") or o.type=='MESH' for v in o.data.vertices)
c=bpy.data.objects.new("c",bpy.data.cameras.new("c")); sc.collection.objects.link(c); sc.camera=c; c.data.lens=50
for i,(loc,tg,ln) in enumerate((((.9,-2.1,1.45),(0,-.15,H*.5),42),((.35,-1.0,H-.02),(0,-.12,H-.14),70))):
    c.location=loc; c.data.lens=ln; c.rotation_euler=(Vector(tg)-c.location).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=out.replace(".png",f"_{i}.png"); bpy.ops.render.render(write_still=True)
