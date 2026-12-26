"""Stage the supplied FBX in metres, preserving its UV seams and embedded materials.
Run from the game root using Blender -b --factory-startup --disable-autoexec -P.
"""
from pathlib import Path
import zipfile
import sys
import numpy as np
import bpy

root=Path.cwd()
out=root/'.work/hood'
out.mkdir(exist_ok=True,parents=True)
with zipfile.ZipFile(root/'Rani/Source/stylized-hooded-girl.zip') as z:
    path=out/'hooded girl.fbx'
    path.write_bytes(z.read('source/hooded girl.fbx'))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(path),use_image_search=False,use_anim=False)
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
meshes={'身体':'skin','眼睛':'eyes','牙齿（上）':'tooth','牙齿（下）':'bottom','舌头':'tongue',
        '头发（内）':'cap','头发（外）':'hair','外套':'jacket','外套-带子':'cord','短袖':'tee',
        '短裤':'shorts','鞋子':'boot'}
images={'皮肤-颜色':'skin','皮肤-法线':'skin-n','头发-颜色':'hair','头发-底色':'cap','头发-透明':'alpha',
        '外套-颜色3':'jacket','外套-法线':'jacket-n','短袖-颜色':'tee','短袖-法线':'tee-n',
        '裤子-颜色':'shorts','裤子-法线':'shorts-n','靴子-颜色':'boot','靴子-法线':'boot-n'}
for key,tag in images.items():
    img=next(im for im in bpy.data.images if im.name.startswith(key+'.webp'))
    (out/(tag+'.webp')).write_bytes(img.packed_file.data)

def read(values,attribute,n,dtype='f4'):
    a=np.empty(len(values)*n,dtype)
    values.foreach_get(attribute,a)
    return a.reshape(len(values),n)

def coords(obj):
    p=read(obj.data.vertices,'co',3)
    M=np.array(obj.matrix_world)
    return ((p@M[:3,:3].T+M[:3,3])[:,[0,2,1]]*[1,1,-1]).astype('f4')

bind={name:coords(bpy.data.objects[name]) for name in meshes}
sys.path.insert(0,str(root/'tools/blender'))
def export(kind):
    for pb in rig.pose.bones: pb.matrix_basis.identity()
    rig.data.pose_position='REST' if kind=='rest' else 'POSE'
    if kind!='rest':
        from hooded_pose import pose
        pose(rig,kind)
    bpy.context.view_layer.update()
    deps=bpy.context.evaluated_depsgraph_get()
    objects={name:bpy.data.objects[name].evaluated_get(deps) for name in meshes}
    posed={name:coords(ob) for name,ob in objects.items()}
    floor=posed['鞋子'][:,1].min()
    scale=1.705/(posed['头发（外）'][:,1].max()-floor)
    centre=(posed['鞋子'][:,0].max()+posed['鞋子'][:,0].min())*.5
    print('FIT',kind,scale,centre,floor)
    for name,tag in meshes.items():
        ob=objects[name]
        data=ob.data
        assert len(data.vertices)==len(bind[name])
        p=(posed[name]-[centre,floor,0])*scale
        data.calc_loop_triangles()
        f=read(data.loop_triangles,'vertices',3,'i4')
        loop=read(data.loop_triangles,'loops',3,'i4')
        uv=read(data.uv_layers.active.data,'uv',2)[loop]
        mat=read(data.loop_triangles,'material_index',1,'i4')[:,0]
        arm=np.zeros(len(p),'i1')
        if tag=='skin':
            for v in data.vertices:
                if not v.groups:continue
                g=ob.vertex_groups[max(v.groups,key=lambda q:q.weight).group].name
                if 'Arm' in g or 'Hand' in g or 'Shoulder' in g:arm[v.index]=1 if 'Left' in g else -1
        np.savez(out/(kind+'-'+tag+'.npz'),p=p,f=f,uv=uv,bind=bind[name],mat=mat,arm=arm)
        print(kind,tag,p.min(0).round(3),p.max(0).round(3),uv.min(),uv.max())
export('rest')
if (root/'tools/blender/hooded_pose.py').exists():
    export('ghost')
    export('guide')
