"""Local portrait geometry. The in-game bind space is Y up and faces +Z."""
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[2]
WORK=ROOT/'.work/portrait'
def unpack(actor):
    read=lambda k,t:np.fromfile(WORK/(actor+'.'+k),t)
    v=read('vertices','u1').reshape(-1,36)
    geo=v.view('<i2')
    tri=read('tris','<u4').reshape(-1,3)
    p=geo[:,:3].astype('f4')/30000
    normal=geo[:,3:6].astype('f4')/32000
    uv=geo[:,6:8].astype('f4')/30000
    material=v[:,16]>>6
    material[(material==0)&(v[:,24]>114)]=4
    mat=np.median(material[tri],1).astype('u1')
    uv[(material==1)|(material==2)]*=8.
    print(actor,len(p),np.bincount(mat),p.min(0),p.max(0))
    np.savez(WORK/(actor+'.npz'),p=p,normal=normal,uv=uv,tri=tri,mat=mat,
             tag=v[:,24],joint=v[:,16:20]&63,weight=v[:,20:24]/255.,clip=read('clip','<f4').reshape(-1,52,3,4)[0])

def piece(ghost,material,name):
    import bpy
    data=np.load(WORK/('visitor.npz' if ghost else 'guide.npz'))
    tris=data['tri'][data['mat']==material]
    index,inv=np.unique(tris,return_inverse=True)
    verts=data['p'][index]
    faces=inv.reshape(-1,3).copy()
    norm=data['normal'][index]
    a,b,c=verts[faces].transpose(1,0,2)
    if np.sum(np.cross(b-a,c-a)*norm[faces[:,0]])<0:
        faces=faces[:,::-1]
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts.tolist(),[],faces.tolist())
    mesh.update()
    uv=mesh.uv_layers.new(name='UVMap')
    uv.data.foreach_set('uv',np.ascontiguousarray(data['uv'][index][faces]).ravel())
    mesh.polygons.foreach_set('use_smooth',np.ones(len(tris),dtype=bool))
    mesh.normals_split_custom_set_from_vertices(norm.tolist())
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    return obj
def skin(ghost=False):
    return piece(ghost,0,'Skin')
if __name__=='__main__':
    for role in ('guide','visitor','guide-s','visitor-s'):
        unpack(role)
