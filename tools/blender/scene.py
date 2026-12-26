"""Shared: load carriage + every light web mesh, Cycles on the GPU."""
import bpy, os, json, math
D=os.path.dirname(os.path.abspath(__file__)); P=json.load(open(D+"/cast.json"))
def setup(lowdir,samples):
    sc=bpy.context.scene; r={}
    for p in P:
        f=f"{lowdir}/{p['id']}.blend"
        if not os.path.exists(f): continue
        with bpy.data.libraries.load(f) as (s,d): d.objects=[n for n in s.objects if n in(p["id"],p["id"]+"_hair")]
        for o in d.objects: sc.collection.objects.link(o); o.location=(*p["pos"],0); o.rotation_euler=(0,0,math.radians(p["rot"])); r[o.name]=o
    one={}   # everyone shares a single copy of each skin, hair and cloth picture
    for im in list(bpy.data.images):
        if im.source!='FILE' or not im.filepath or im.packed_file: continue
        k=(os.path.realpath(bpy.path.abspath(im.filepath)),im.colorspace_settings.name,im.alpha_mode)
        if k in one: im.user_remap(one[k]); bpy.data.images.remove(im)
        else: one[k]=im
    sc.render.engine='CYCLES'; pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices(); [setattr(d,'use',d.type=='METAL') for d in pr.devices]
    sc.cycles.device='GPU'; sc.cycles.samples=samples; sc.cycles.transparent_max_bounces=48; sc.cycles.max_bounces=6; sc.cycles.diffuse_bounces=5; sc.cycles.sample_clamp_indirect=4; sc.cycles.use_denoising=False; bpy.context.view_layer.update(); return r
def denoise(img,out,scale,w,h):
    """OIDN through the compositor-free route: save float, let the caller encode"""
    import numpy as np
    a=np.empty(w*h*4,'f'); img.pixels.foreach_get(a); a=a.reshape(h,w,4); np.save(out,a.astype('f2')); return a
