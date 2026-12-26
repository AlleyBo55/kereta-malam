"""Fit the user's two Sketchfab outfits to the actor baked by floral.py.
Run with Blender --background --factory-startup --disable-autoexec --python
tools/blender/wardrobe.py -- /path/ghost-woman-a-pose.zip /path/woman_mini_skirt.zip
then node tools/web/pack-floral.mjs. Only the source FBX supplies a skeleton.
"""
from pathlib import Path
import sys,zipfile,json
import bpy
import numpy as np

out=Path('.work/floral')
ghost,guide=sys.argv[sys.argv.index('--')+1:]
def extract(archive,src,dest):
    path=out/dest
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(archive.read(src))
with zipfile.ZipFile(ghost) as z:
    extract(z,'source/invocacaodomal.glb','gown.glb')
    # The separate JPEG in this distribution has a different UV layout.
    b=(out/'gown.glb').read_bytes()
    size=int.from_bytes(b[12:16],'little')
    gltf=json.loads(b[20:20+size])
    image=gltf['textures'][gltf['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']
    view=gltf['bufferViews'][gltf['images'][image]['bufferView']]
    start=28+size+view['byteOffset']
    (out/'gown.jpeg').write_bytes(b[start:start+view['byteLength']])
with zipfile.ZipFile(guide) as z:
    for src in ('scene.bin','scene.gltf','textures/M_JeansMiniSkirt_baseColor.png',
                'textures/M_JeansMiniSkirt_normal.png','textures/M_Tshirt_women_baseColor.jpeg',
                'textures/M_Tshirt_women_normal.png'):
        extract(z,src,'mini/'+src)

def smooth(x,lo,hi):
    v=np.clip((x-lo)/(hi-lo),0,1)
    return v*v*(3-2*v)
def compact(raw,faces):
    keep,new=np.unique(faces.ravel(),return_inverse=True)
    return raw[keep],new.reshape(-1,3)
def skin(q,material):
    # The arms have their own material-space sleeve boundaries. Blend across
    # shoulder and elbow pivots, but never split a skirt along the leg seam.
    x,y,z=q.T
    ax=np.abs(x)
    w=np.zeros((len(x),52))
    for i in range(5):
        w[:,i]=np.interp(y,[.145,.246,.36,.504,.673],np.eye(5)[i])
    if material!=3:
        upper=7
        arm=smooth(ax,.121,.181)*smooth(y,.11,.23)*(1-smooth(y,.594,.677))
        arm=np.maximum(arm,smooth(ax,.184,.221)*smooth(y,.10,.195))
        if material==1:
            arm*=smooth(ax,.151,.194)*smooth(y,.153,.201)
        else:
            arm*=smooth(y,.355,.414)
        elbow=smooth(.35-y,.0,.102)
        shoulder=smooth(y,.49,.635)*.55
        w*=1-arm[:,None]
        for sign,index in [(1,upper),(-1,upper+19)]:
            part=arm*(x*sign>0)
            w[:,index-1]=part*shoulder
            w[:,index]=part*(1-elbow-shoulder)
            w[:,index+1]=part*elbow
    # Keep the cloth outside the forward knee during the hip shift. Share
    # both leg influences at the centre so the front panel stays continuous.
    if material in (1,3):
        lift=smooth(-y,-.089,.155)*(.87 if material==3 else .35)
        left=smooth(x,-.12,.12)
        w*=1-lift[:,None]
        w[:,44]=left*lift
        w[:,48]=(1-left)*lift
    ids=np.argsort(-w,axis=1)[:,:4]
    weights=np.take_along_axis(w,ids,axis=1)
    weights=np.rint(weights/weights.sum(1)[:,None]*255).astype(int)
    weights[:,0]+=255-weights.sum(1)
    # Upper two bits are the material. The rig has only 52 joints.
    ids[:,0]+=material*64
    return ids.astype('u1'),weights.astype('u1')

def garment(o,material):
    # Subdivide the low-poly denim and cotton without moving the UV seams.
    bpy.context.view_layer.objects.active=o
    if material!=1:
        mod=o.modifiers.new('Garment silhouette','SUBSURF')
        mod.levels=1 if material==2 else 2
        mod.subdivision_type='CATMULL_CLARK'
        mod.uv_smooth='PRESERVE_BOUNDARIES'
    mod=o.modifiers.new('Runtime triangles','TRIANGULATE')
    mesh=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    p=np.array([o.matrix_world@v.co for v in mesh.vertices],dtype=float)[:,[0,2,1]]*[1,1,-1]
    v=np.array([l.vertex_index for l in mesh.loops])
    uv=np.array([l.uv for l in mesh.uv_layers.active.data])
    assert len(v)==3*len(mesh.polygons)
    if material==1:
        x,y,z=p.T
        ax=np.abs(x)
        sleeve=(ax>.19)&(y>.118)
        keep=(y>-.737)&(y<.634)&~((ax<.088)&(y>.59))&~(sleeve&(ax-y>.086))&(ax<.389)&~((y<.162)&(ax>.285))
        # Match the A-pose to the relaxed angle of the Mixamo shoulders.
        a=smooth(ax,.129,.208)*smooth(y,.11,.21)
        p[:,0]=(x+.005)* (1-.17*a*smooth(.64-y,.02,.37))
        p[:,2]+=a*.004-.017*(1-a)*smooth(y,.22,.58)
        p[:,1]+=.039*smooth(y,.405,.594)-.022*a
        p[:,0]-=.024*np.sign(p[:,0])*smooth(ax,.205,.3)*smooth(.515-y,0,.206)
        p[:,2]+=.007*a
        # Tuck the old fused hair geometry inside the collar.
        collar=smooth(y,.479,.563)*(1-smooth(ax,.103,.141))*smooth(z,-.056,-.012)
        # Roll the original neckline into the neck. The border passes
        # just under the skin so it also stays clean during the head tilt.
        cap=.086-.67*(y-.52)-.026*(ax/.123)**2
        cap-=.041*smooth(y,.571,.616)
        p[:,2]+=(cap-z)*collar*.96
        p[:,1]-=.012*collar
        p[:,0]+=.043*smooth(-y,.235,.646)
    else:
        p*=.01
        p[:,1]-=.93
        x,y,z=p.T
        p[:,2]+=.022
        if material==2:
            p[:,0]*=1+.046*smooth(np.abs(x),.13,.20)
            p[:,1]+=.039*smooth(y,.397,.608)
            tuck=1-smooth(y,.135,.192)
            p[:,2]-=.015*tuck
            p[:,2]*=1-.117*tuck
            p[:,2]+=.012*smooth(z,.012,.098)
        else:
            p[:,0]*=1+.063*smooth(-y,.01,.18)
            p[:,1]-=.038*smooth(-y,.03,.215)
            p[:,2]+=.018*smooth(z,-.02,.11)*smooth(y,.012,.137)
            p[:,2]+=.016*smooth(z,-.025,.051)*smooth(-y,.011,.172)
            p[:,2]-=.049*(1-smooth(z,-.073,-.011))*smooth(-y,.012,.184)
        keep=np.ones(len(p),bool)
    idx=v.reshape(-1,3)
    tris=idx[keep[idx].all(1)]
    normals=np.zeros_like(p)
    a,b,c=p[tris].transpose(1,0,2)
    cross=np.cross(b-a,c-a)
    for i in range(3):
        np.add.at(normals,tris[:,i],cross)
    normals/=np.maximum(1e-8,np.linalg.norm(normals,axis=1))[:,None]
    ids,w=skin(p,material)
    corners,faces=np.unique(np.c_[v,np.rint(uv*30000)].astype(int),axis=0,return_inverse=True)
    sel=corners[:,0]
    arr=np.c_[p[sel]*30000,normals[sel]*32000,corners[:,1:]]
    assert np.abs(arr).max()<32768
    raw=np.c_[np.rint(arr).astype('<i2').view('u1'),ids[sel],w[sel]]
    return compact(raw,faces.reshape(-1,3)[keep[idx].all(1)])

def actor(suffix,visitor,materials):
    raw=np.fromfile(out/('mesh'+suffix+'.raw'),'u1').reshape(-1,24)
    triangles=np.fromfile(out/('tris'+suffix+'.raw'),'<u4').reshape(-1,3)
    x,y,z=raw.view('<i2')[:,:3].T/30000
    ax=np.abs(x)
    joint=raw[:,16]
    # Keep the head, hair, neck, hands and exposed limbs. Remove the entire
    # original dress, including the flared underskirt and shoulder straps.
    # Preserve the dark strands that hang in front of the left shoulder.
    # Peel off the old shoulder straps rather than recolouring them as hair.
    image=bpy.data.images.load(str((out/'Image_0.jpeg').resolve()),check_existing=True)
    wid,h=image.size
    rgba=np.empty(wid*h*4,dtype=np.float32)
    image.pixels.foreach_get(rgba)
    tex=np.rint((raw.view('<i2')[:,6:8]/30000)*[wid-1,h-1]).astype(int)
    hair=(y>.363)&(ax<.195)&(rgba.reshape(-1,4)[tex[:,1]*wid+tex[:,0],0]<.565)
    mask=(y>.656)&(ax<.16)
    mask|=(y>.524)&(ax<.128)&(z>-.133)
    mask|=hair
    arm=(joint>=7)&(joint<=43)&(ax>.143)&(y<(.345 if visitor else .516))
    # Recess the cut edges inside their new neckline and sleeves.
    xyz=raw.view('<i2')[:,:3]
    neck=smooth(.671-y,.0,.079)*(~hair)*(ax<.13)*(y>.51)
    xyz[:,1]-=np.rint(1080*neck*smooth(ax,.068,.116)).astype('i2')
    xyz[:,2]=np.rint((z-neck*(.009+.019*smooth(.615-y,.0,.054)))*30000)
    xyz[:,0]=np.rint(x*(1.-.116*neck)*30000)
    high=arm*smooth(y,.249 if visitor else .404,.34 if visitor else .497)
    center=np.sign(x)*np.interp(y,[.22,.31,.43,.52],[.271,.233,.201,.176])
    xyz[:,0]=np.rint((x+(center-x)*.33*high)*30000)
    xyz[:,2]=np.rint((xyz[:,2]/30000+(-.049-z)*.38*high)*30000)
    # Let the hair lie over the larger sleeves and the shirt's ribbed collar.
    drape=hair*smooth(.672-y,.0,.162)
    lock=drape*smooth(z,-.012,.03)
    xyz[:,2]+=np.rint(30000*(lock*.062-drape*.012)).astype('i2')
    xyz[:,0]+=np.rint(370*lock).astype('i2')
    mask|=arm
    mask|=(y<(-.61 if visitor else -.194))
    raw,faces=compact(raw,triangles[mask[triangles].all(1)])
    if not visitor:
        # Keep the top of the thigh under the curved skirt even when the
        # weight moves to one leg.
        xyz=raw.view('<i2')[:,:3]
        yy=xyz[:,1]/30000
        thigh=(yy<-.18)*smooth(yy,-.34,-.216)
        xyz[:,1]+=np.rint(1200*thigh).astype('i2')
        xyz[:,0]=np.rint(xyz[:,0]*(1-.10*thigh))
    for a,t in materials:
        faces=np.vstack((faces,t+len(raw)))
        raw=np.vstack((raw,a))
    name=('visitor' if visitor else 'guide')+suffix
    raw.tofile(out/(name+'.raw'))
    faces.astype('<u4').tofile(out/(name+'.tri'))
    print(name,len(raw),len(faces))
for visitor in [True,False]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str((out/('gown.glb' if visitor else 'mini/scene.gltf')).resolve()))
    materials=[garment(o,1 if visitor else 2 if o.name.startswith('Tshirt') else 3)
        for o in bpy.context.scene.objects if o.type=='MESH']
    for suffix in ('','-s'):
        actor(suffix,visitor,materials)
