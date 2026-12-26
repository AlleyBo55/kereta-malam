"""Path-traced still of the assembled carriage: blender -b carriage.blend -P view.py -- castdir out.png samples cam(x,y,z) target(x,y,z) lens"""
import bpy,sys,os,json,math; from mathutils import Vector
a=sys.argv[sys.argv.index("--")+1:]; D,out,sp=a[0],a[1],int(a[2]); cam=eval(a[3]); tg=eval(a[4]); lens=float(a[5]); sc=bpy.context.scene
P=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"cast.json"))); n=0
for p in P:
    f=f"{D}/{p['id']}.blend"
    if not os.path.exists(f): continue
    with bpy.data.libraries.load(f) as (s,d): d.objects=s.objects
    e=bpy.data.objects.new(p["id"],None); sc.collection.objects.link(e); e.location=(*p["pos"],0); e.rotation_euler=(0,0,math.radians(p["rot"])); n+=1
    for o in d.objects: sc.collection.objects.link(o); o.parent=e
print("KRL people",n)
sc.render.engine='CYCLES'; pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices(); [setattr(d,'use',d.type=='METAL') for d in pr.devices]; sc.cycles.device='GPU'; sc.cycles.samples=sp; sc.cycles.use_denoising=True; sc.cycles.transparent_max_bounces=48; sc.cycles.max_bounces=6; sc.render.resolution_x=1200; sc.render.resolution_y=880; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=float(os.environ.get("EXPO","0"))
c=bpy.data.objects.new("c",bpy.data.cameras.new("c")); sc.collection.objects.link(c); sc.camera=c; c.data.lens=lens; c.data.clip_start=.02; c.location=cam; c.rotation_euler=(Vector(tg)-c.location).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=out; bpy.ops.render.render(write_still=True)
