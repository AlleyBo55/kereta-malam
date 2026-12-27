"""Build local editable Kereta Malam studio portraits with Blender 5.1.
From the project root use Blender --factory-startup -b -P tools/portrait/build.py -- guide"""
from pathlib import Path
import sys,os,math,argparse
import bpy,bmesh
import numpy as np
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
from mesh import WORK,ROOT,piece,skin
import face

args=argparse.ArgumentParser()
args.add_argument('role',choices=['guide','visitor'])
args.add_argument('--test',action='store_true')
args.add_argument('--frame',type=int,default=144)
args.add_argument('--width',type=int,default=640)
args.add_argument('--samples',type=int,default=6)
args.add_argument('--save',action='store_true')
args.add_argument('--render',action='store_true')
opts=args.parse_args(sys.argv[sys.argv.index('--')+1:])
ghost=opts.role=='visitor'
name='Visitor' if ghost else 'Guide'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.name='Kereta Malam | '+name
sc.render.engine='CYCLES'
sc.render.fps=24
sc.frame_start,sc.frame_end=1,361
sc.render.resolution_x,sc.render.resolution_y=1440,1800
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.use_persistent_data=True
sc.cycles.samples=96
sc.cycles.max_bounces=7
sc.cycles.diffuse_bounces=2
sc.cycles.glossy_bounces=3
sc.cycles.transmission_bounces=5
sc.cycles.use_denoising=True
sc.cycles.denoiser='OPENIMAGEDENOISE'
sc.cycles.sample_clamp_indirect=3.
sc.unit_settings.system='METRIC'
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.world=bpy.data.worlds.new('Studio ambient')
sc.world.use_nodes=True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.065,.084,.097,1) if ghost else (.13,.13,.15,1)
sc.render.filepath='//frames/'+name+'-'
sc['provenance']='Car 3 rig and textures. florah (CC BY-NC 4.0). Guide skirt adapted from lizhiqiang (CC BY 4.0). Private working file.'
def add(name,data=None):
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    return obj
def base_mat(title,rgb,rough=.5):
    mat=bpy.data.materials.new(title)
    mat.use_nodes=True
    p=mat.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*rgb,1)
    p.inputs['Roughness'].default_value=rough
    return mat,p
def weave(name,rgb,scale):
    m,p=base_mat(name,rgb,.7)
    p.inputs['Sheen Weight'].default_value=.27
    t=m.node_tree; nodes=t.nodes
    uv=nodes.new('ShaderNodeTexCoord')
    uv.location=(-1070,200)
    wave=nodes.new('ShaderNodeTexWave')
    wave.location=(-830,50)
    wave.inputs['Scale'].default_value=scale*.53
    wave.inputs['Distortion'].default_value=.35
    wave.inputs['Detail Scale'].default_value=16.
    t.links.new(uv.outputs['Object'],wave.inputs[0])
    noise=nodes.new('ShaderNodeTexNoise')
    noise.location=(-830,-300)
    noise.inputs['Scale'].default_value=1600.
    t.links.new(uv.outputs['Object'],noise.inputs[0])
    combine=nodes.new('ShaderNodeMath')
    combine.operation='MULTIPLY_ADD'
    combine.location=(-540,0)
    t.links.new(noise.outputs['Fac'],combine.inputs[0])
    combine.inputs[1].default_value=1.8
    t.links.new(wave.outputs[0],combine.inputs[2])
    bump=nodes.new('ShaderNodeBump')
    bump.location=(-300,0)
    bump.inputs['Strength'].default_value=.58
    bump.inputs['Distance'].default_value=.00024
    t.links.new(combine.outputs[0],bump.inputs['Height'])
    t.links.new(bump.outputs[0],p.inputs['Normal'])
    # Bind-space artwork curves with the cloth, exactly like the game.
    if name=='Ivory jersey':
        mapping=nodes.new('ShaderNodeVectorMath')
        mapping.operation='MULTIPLY_ADD'
        mapping.location=(-800,460)
        t.links.new(uv.outputs['Object'],mapping.inputs[0])
        mapping.inputs[1].default_value=(1/.235,1/.1175,0)
        mapping.inputs[2].default_value=(.5+.012/.235,.5-.52/.1175,0)
        ink=nodes.new('ShaderNodeTexImage')
        ink.extension='EXTEND'
        ink.location=(-530,480)
        ink.image=bpy.data.images.load(str(WORK/'print.png'))
        t.links.new(mapping.outputs[0],ink.inputs[0])
        tint=nodes.new('ShaderNodeMixRGB')
        tint.blend_type='MULTIPLY'
        tint.inputs[0].default_value=.955
        tint.inputs[1].default_value=(*rgb,1.)
        tint.location=(-230,490)
        t.links.new(ink.outputs[0],tint.inputs[2])
        t.links.new(tint.outputs[0],p.inputs['Base Color'])
    return m
def hair_material():
    # Melanin variation per fibre with damp ghost locks.
    m=bpy.data.materials.new('Night black · damp' if ghost else 'Dark chestnut · cuticle')
    m.use_nodes=True
    t=m.node_tree;t.nodes.clear()
    hair=t.nodes.new('ShaderNodeBsdfHairPrincipled')
    hair.parametrization='MELANIN'
    hair.inputs['Melanin'].default_value=.92 if ghost else .86
    hair.inputs['Melanin Redness'].default_value=.24 if ghost else .46
    hair.inputs['Random Color'].default_value=.13 if ghost else .24
    hair.inputs['Roughness'].default_value=.23 if ghost else .34
    hair.inputs['Random Roughness'].default_value=.15
    output=t.nodes.new('ShaderNodeOutputMaterial')
    output.location=(390,0)
    t.links.new(hair.outputs[0],output.inputs[0])
    return m
def hair(parent):
    d=np.load(WORK/(opts.role+'-groom.npz'))
    points=d['points'];r=d['radii']
    assert len(points)==80000 and points.shape[:2]==r.shape
    if opts.test:points=points[::5];r=r[::5]
    data=bpy.data.hair_curves.new(name+' | hand-parted locks')
    data.add_curves([points.shape[1]]*len(points))
    data.position_data.foreach_set('vector',np.ascontiguousarray(points).ravel())
    radius=data.attributes.new('radius','FLOAT','POINT')
    radius.data.foreach_set('value',np.ascontiguousarray(r).ravel())
    data.set_types(type='CATMULL_ROM')
    obj=add('Hair · '+str(len(points))+' curves',data)
    obj.parent=parent
    obj['points_per_curve']=points.shape[1]
    obj['bundle_count']=len(d['bundles'])
    obj.data.materials.append(hair_material())
    print('GROOM',len(obj.data.curves),len(obj.data.points),flush=True)
    return obj
rig=add('Performance · pivot')
rig.location=(0,.62,-.04)
rig.empty_display_size=.04
root=add('Wardrobe · head')
root.parent=rig
root.location=-rig.location
root.empty_display_size=.035
head=skin(ghost)
head.parent=root
if hasattr(face,'setup'):
    face.setup(head,ghost)
elif opts.test:
    pts=face.point_cloud(head)
    face.complexion(head,pts,ghost)
    face.expressions(head,pts,ghost)
else:raise RuntimeError('Missing face.setup')
coat=piece(ghost,1 if ghost else 2,'Cotton · nightdress' if ghost else 'Ribbed jersey · Pulang')
coat.parent=root
coat.data.materials.append(weave('Unbleached cotton' if ghost else 'Ivory jersey',(.39,.405,.33) if ghost else (.62,.68,.665),266))
# Give the crew neck a slightly darker, tightly knit rib.
data=np.load(WORK/(opts.role+'.npz'))
which=data['mat']==(1 if ghost else 2)
tags=np.median(data['tag'][data['tri'][which]],1)
band=base_mat('Neck binding',(.31,.322,.26) if ghost else (.42,.465,.459),.72)[0]
coat.data.materials.append(band)
coat.data.polygons.foreach_set('material_index',(tags==1).astype('i4'))
sub=coat.modifiers.new('Smooth sewn edges','SUBSURF')
sub.levels=1
sub.render_levels=1
hem=coat.modifiers.new('Folded fabric edge','SOLIDIFY')
hem.thickness=.0014
hem.offset=-.7
if not ghost:
    skirt=piece(False,3,'Denim')
    skirt.parent=root
    skirt.data.materials.append(weave('Denim',(.072,.14,.185),375))
cap=piece(ghost,4,'Undercoat · low sheen')
cap.parent=root
if not ghost:
    for v in cap.data.vertices:
        x,y,z=v.co
        # A few millimetres back from the temple on the parting side.
        if x<0 and z>.04:
            v.co.x-=.003*math.exp(-((y-.804)/.038)**2-((x+.05)/.043)**2)*min(1.,(z-.04)/.05)
# Weld split UVs on the untextured undercoat, then soften the jagged
# skin boundary. Keep the outside silhouette and flyaway curves intact.
bm=bmesh.new()
bm.from_mesh(cap.data)
bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000012)
boundary=[v for v in bm.verts if v.is_boundary and v.co.z>-.04 and v.co.y>.56]
for _ in range(4):
    bmesh.ops.smooth_vert(bm,verts=boundary,factor=.74,use_axis_x=True,use_axis_y=True,use_axis_z=True)
bm.normal_update()
bm.to_mesh(cap.data)
bm.free()
mat,bs=base_mat('Undercoat · black',(.006,.008,.009) if ghost else (.021,.010,.006),.58)
bs.inputs['Specular IOR Level'].default_value=.19
cap.data.materials.append(mat)
follow=add('Hair · follow through')
follow.empty_display_size=.028
follow.parent=root
follow.location=(0,.885,0)
fibres=hair(follow)
fibres.location=-follow.location
# The camera stays still. The subtle delay on the lengths follows the head
# turn, strongest on the downstroke of each laugh.
for frame,pitch,yaw,roll in [(1,0,-1,0),(39,.4,-1.4,1),(65,-1,-4,.5),(90,.1,.7,0),(125,1.2,.9,-1.4),(160,.8,1,-1.7),(183,-1.8,2,-2),(196,-3.6,3,-2.2),(208,1.7,3,-2.4),(220,-2.7,2,-2.2),(235,1.6,1,-1.8),(246,-1.7,1,-1.5),(265,1.6,.9,-1),(296,.45,.4,-1.4),(330,-.2,.3,-1.1),(361,.35,0,-.72)]:
    if ghost:pitch,yaw,roll=4+frame*.003,-2+frame*.004,-7-frame*.008
    rig.rotation_euler=tuple(math.radians(v) for v in (pitch,yaw,roll))
    rig.keyframe_insert(data_path='rotation_euler',frame=frame)
    follow.rotation_euler=(0,0,0) if ghost else tuple(math.radians(v) for v in (-.12*pitch,.13*yaw,.2*roll))
    follow.keyframe_insert(data_path='rotation_euler',frame=frame+3)
for f,title in ((1,'Still'),(53,'Glance'),(95,'Recognition'),(144,'Smile'),(196,'Laugh'),(220,'Breath'),(310,'Settle')):
    sc.timeline_markers.new(title,frame=f)
# 85 mm portrait with generous distance from the grey sweep.
cam=add('Portrait · 85 mm',bpy.data.cameras.new('85 mm'))
sc.camera=cam
cam.location=(.012,.8,1.32)
cam.rotation_euler=(-.063,.0113,0)  # Y up in the actor's coordinate system
cam.data.lens=85
cam.data.clip_start=.025
cam.data.dof.use_dof=True
cam.data.dof.focus_distance=(Vector((0,.802,.095))-cam.location).length
cam.data.dof.aperture_fstop=9
cam.data.dof.aperture_blades=9
bpy.ops.mesh.primitive_plane_add(size=8,location=(0,.78,-.78))
wall=bpy.context.object
wall.name='Studio · grey sweep'
wall.data.materials.append(base_mat('Warm grey',(.28,.265,.255) if not ghost else (.035,.073,.077),.91)[0])
def area(name,pos,power,size,color):
    light=bpy.data.lights.new(name,'AREA')
    light.energy=power
    light.color=color
    light.shape='DISK';light.size=size
    obj=add(name,light);obj.location=pos
    obj.rotation_euler=(Vector((0,.785,.03))-obj.location).to_track_quat('-Z','Y').to_euler()
area('Flash · diffusion',(-.28,1.105,1.03),5 if ghost else 13.5,.45,(.56,.85,.91) if ghost else (1,.908,.818))
area('Window · fill',(.7,.87,.53),1.45 if ghost else 4.2,.86,(.72,.87,1.))
area('Car light · rim',(.31,1.27,-.3),11 if ghost else 9,.42,(.53,1.,.91) if ghost else (1.,.89,.78))
area('Backplate · soft edge',(-.57,.94,-.22),4 if ghost else 5,.41,(.66,.83,.94))
sc.frame_set(opts.frame)
if opts.save:
    assert not opts.test
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK/(name+'.blend')),compress=True)
if opts.render:
    from render import render
    render(opts.width,opts.samples,opts.frame)
