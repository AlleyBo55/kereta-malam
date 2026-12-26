"""blender -b --factory-startup -P bake.py -- <outdir> <station> [preview]
Writes per section: geometry, light map, light volume. Per station: two reflection panoramas."""
import sys, os, math, json, time, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from kit import *; import kit, stations as ST
a=sys.argv[sys.argv.index("--")+1:]; OUT,NAME=a[0],a[1]; PREV='preview' in a; only=[q for q in a[2:] if q!='preview']; t0=time.time(); os.makedirs(OUT,exist_ok=True)
RES=int(os.environ.get('RES',1536)); SPP=int(os.environ.get('SPP',256))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc=bpy.context.scene; sc.render.engine='CYCLES'
p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices(); [setattr(d,'use',d.type=='METAL') for d in p.devices]; sc.cycles.device='GPU'
materials(); w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.62,.42,.34,1); w.node_tree.nodes['Background'].inputs[1].default_value=.012
sc.cycles.max_bounces=7; sc.cycles.diffuse_bounces=6; sc.cycles.sample_clamp_indirect=6; sc.cycles.caustics_reflective=False; sc.cycles.caustics_refractive=False
LAMPS={}
def section(sec):
    K=Kit(); ST.BUILD[NAME](K,sec); LAMPS[sec]=K.lamps; col=bpy.data.collections.new(NAME+sec); G={}
    for (bin_,m,flag),b in K.b.items():
        bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-5) if m in('steelw','stain','rubber') and bin_!='step' and 0 else None
        me=bpy.data.meshes.new(m); 
        if bin_ not in('glass',) and m not in('roofg','roofp','roofd','deck','ballast'): bmesh.ops.recalc_face_normals(b,faces=b.faces)
        if m in('roofg','roofp','roofd','deck'):
            b.normal_update()
            for f in b.faces:
                if len(b.faces) and f.normal.z>0 and any(e.is_boundary for e in f.edges): f.normal_flip()
        b.to_mesh(me); b.free(); me.materials.append(MAT[m]); o=bpy.data.objects.new(m,me); o['bin']=bin_; o['flag']=flag; o['mat']=m; col.objects.link(o); G.setdefault(bin_,[]).append(o)
    return col,G
def smooth(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.shade_smooth_by_angle(angle=math.radians(32))
S=ST.SECTIONS[NAME]; cols={}
for s in S: cols[s]=section(s); print('KRL built',NAME,s,{b:sum(len(o.data.polygons) for o in v) for b,v in cols[s][1].items()},round(time.time()-t0,1),flush=True)
def stage(mid):
    """The section being baked in the middle, its real neighbours at both ends."""
    for o in list(sc.collection.objects):
        if o.name.startswith('nb'): bpy.data.objects.remove(o)
    for c in list(sc.collection.children): sc.collection.children.unlink(c)
    sc.collection.children.link(cols[mid][0]); near={'hall':S[1],'deck':'deck','open':'open'}[mid] if NAME=='palmerah' else 'open'
    for k in(-1,1):
        e=bpy.data.objects.new(f'nb{k}',None); e.instance_type='COLLECTION'; e.instance_collection=cols[near][0]; e.location=(0,k*L,0); sc.collection.objects.link(e)
def glass_vis(G):
    for o in G.get('glass',[]): o.visible_shadow=False; o.visible_diffuse=False; o.hide_render=True
if PREV:
    stage('hall'); sc.cycles.samples=40; sc.cycles.use_denoising=True; c=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera=c; sc.render.resolution_x,sc.render.resolution_y=960,600; sc.view_settings.view_transform='AgX'; sc.view_settings.exposure=0
    from mathutils import Vector as V
    along={'palmerah':15.05,'kebayoran':4.46,'pondokranji':4.5}.get(NAME,8)
    for i,(p_,q,f) in enumerate((((0,along,1.58),(6,along+(-.9 if NAME=='palmerah' else .6),1.7),74),((2.7,18.8,1.6),(4.6,11,2.0),66),((-1.6,6,1.7),(-9,9,1.4),66),((2.6,19,1.6),(4.,2,1.4),64))):
        c.location=p_; c.rotation_euler=(V(q)-V(p_)).to_track_quat('-Z','Y').to_euler(); c.data.angle=math.radians(f); sc.render.filepath=f'{OUT}/{NAME}_{i}.png'; bpy.ops.render.render(write_still=True)
    print('KRL preview',round(time.time()-t0,1)); sys.exit()
def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
def join(objs,name):
    """One mesh; remembers the material id and the moving-step number per face."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        for n,v in(('mid',kit.ID[o['mat']]),('flg',o['flag'])): at=o.data.attributes.new(n,'INT','FACE'); at.data.foreach_set('value',np.full(len(o.data.polygons),v,'i'))
        o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    if len(objs)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; o.name=name; smooth(o); return o
def bake(o,res,spp,margin=4):
    img=bpy.data.images.new('b',res,res,float_buffer=True,alpha=False)
    for m in o.data.materials:
        n=m.node_tree.nodes.get('bk') or m.node_tree.nodes.new('ShaderNodeTexImage'); n.name='bk'; n.image=img; m.node_tree.nodes.active=n
    active(o); sc.cycles.samples=spp; sc.cycles.use_denoising=False; bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=margin,use_clear=True)
    q=np.empty(res*res*4,'f'); img.pixels.foreach_get(q); bpy.data.images.remove(img); return q.reshape(res,res,4)[...,:3].copy()
def unwrap(o):
    active(o); me=o.data; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.1,island_margin=0,area_weight=.2,scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    P=len(me.polygons); g=lambda k,t,c=1:(lambda q:(me.polygons.foreach_get(k,q),q)[1])(np.empty(P*c,t)); lt=g('loop_total','i'); ce=g('center','f',3).reshape(-1,3); nr=g('normal','f',3).reshape(-1,3); mi=np.empty(P,'i'); me.attributes['mid'].data.foreach_get('value',mi)
    names=[m[0] for m in MATS]; k=np.where(ce[:,0]>1.5,1.,np.where(ce[:,0]<-5.5,.55,.30)); up=(nr[:,2]>.9)&(np.abs(ce[:,2]-T)<.03); k=np.where(up&(ce[:,0]>1.5),1.35,k)
    k=np.where(np.isin(mi,[names.index(x) for x in('road','house','ballast','face','roofd','roofg','roofp','deck','navy')]),k*.55,k); k=np.where((nr[:,2]>.9)&(ce[:,2]>2.5)|(nr[:,2]<-.9)&(ce[:,2]<T-.05),k*.10,k); k=np.where(ce[:,2]>5.3,k*.35,k); out=np.where(ce[:,0]>-2,nr[:,0]>.9,nr[:,0]<-.9); dp=np.abs(ce[:,0]+2)-3.62; k=np.where(out,k*np.where(dp>5.3,.12,.6),k); k=np.where(ce[:,0]>E+10,k*.3,k); k=np.where(ce[:,0]<F-9,k*.5,k)
    # one factor per island, so nothing tears: take the smallest factor of linked faces via uv islands
    uv=np.empty(len(me.loops)*2,'f'); me.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2)*np.repeat(k,lt)[:,None]; me.uv_layers.active.data.foreach_set('uv',uv.ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=.0011); bpy.ops.object.mode_set(mode='OBJECT')
def dump(o,tag):
    me=o.data; me.calc_loop_triangles(); t=me.loop_triangles; n=len(t); g=lambda q,m,k,c=1:(lambda z:(m.foreach_get(k,z),z)[1])(np.empty(len(m)*c,q)); li=g('i',t,'loops',3); pi=g('i',t,'polygon_index'); vi=g('i',me.loops,'vertex_index'); co=g('f',me.vertices,'co',3).reshape(-1,3); no=g('f',me.corner_normals,'vector',3).reshape(-1,3)
    uv=g('f',me.uv_layers.active.data,'uv',2).reshape(-1,2) if me.uv_layers else np.zeros((len(me.loops),2),'f'); mid=np.empty(len(me.polygons),'i'); me.attributes['mid'].data.foreach_get('value',mid); fl=np.empty(len(me.polygons),'i'); me.attributes['flg'].data.foreach_get('value',fl)
    ex=np.repeat(np.stack([mid[pi],fl[pi]],1),3,0); p=co[vi[li]]; q=no[li]; A=np.concatenate([p[:,:1],p[:,2:3],-p[:,1:2],q[:,:1],q[:,2:3],-q[:,1:2],uv[li],ex],1).astype('f'); A[:,3:6]=np.round(A[:,3:6],2); U,I=np.unique(np.round(A,5),axis=0,return_inverse=True); U.astype('f').tofile(f'{OUT}/{NAME}_{tag}.v'); I.ravel().astype('u4').tofile(f'{OUT}/{NAME}_{tag}.i'); return [len(U),len(I)]
# the light volume: six little squares at every grid point, one texel each
VX,VY,VZ=54,33,16
def volume(top):
    x0,x1=F-10.4,E+9.6; z0=-1.15; me=bpy.data.meshes.new('vol'); D=[(1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1)]; N=VX*VY*VZ; W=512
    gx=np.linspace(x0,x1,VX); gy=np.linspace(0,L,VY); gy[0]+=.02; gy[-1]-=.02; gz=np.linspace(z0,top,VZ); C=np.stack(np.meshgrid(gz,gy,gx,indexing='ij'),-1)[...,::-1].reshape(-1,3); V_=[]; U_=[]; i=0; r=.012
    for d,n in enumerate(D):
        n=np.array(n,'f'); u=np.roll(n,1); v=np.cross(n,u); c=C+n*.001; q=np.stack([c-u*r-v*r,c+u*r-v*r,c+u*r+v*r,c-u*r+v*r],1); V_.append(q); k=np.arange(N)+d*N; px=np.stack([k%W,k//W],1).astype('f'); U_.append(np.stack([px+[0,0],px+[1,0],px+[1,1],px+[0,1]],1)/W)
    V_=np.concatenate(V_).reshape(-1,3); U_=np.concatenate(U_).reshape(-1,2); m=len(V_)//4; me.vertices.add(len(V_)); me.vertices.foreach_set('co',V_.ravel().astype('f')); me.loops.add(len(V_)); me.loops.foreach_set('vertex_index',np.arange(len(V_),dtype='i')); me.polygons.add(m); me.polygons.foreach_set('loop_start',np.arange(m,dtype='i')*4); me.update(); me.uv_layers.new(); me.uv_layers.active.data.foreach_set('uv',U_.ravel().astype('f'))
    if 'probe' not in MAT: MAT['probe']=bpy.data.materials.new('probe'); MAT['probe'].use_nodes=True
    me.materials.append(MAT['probe']); o=bpy.data.objects.new('vol',me); sc.collection.objects.link(o)
    for k in('visible_diffuse','visible_glossy','visible_shadow','visible_transmission','visible_camera'): setattr(o,k,False)
    q=bake(o,W,max(256,SPP),0).reshape(-1,3)[:6*N].reshape(6,VZ,VY,VX,3); bpy.data.objects.remove(o)
    bad=q.sum((0,4))<2e-4   # inside a wall: borrow from the neighbours
    for _ in range(4):
        s=np.zeros_like(q); c=np.zeros(bad.shape)
        for ax in(0,1,2):
            for k in(-1,1): g=np.roll(~bad,k,ax); s+=np.roll(q,k,ax+1)*g[None,...,None]; c+=g
        fix=bad&(c>0); q[:,fix]=(s/np.maximum(c,1)[None,...,None])[:,fix]; bad&=~fix
    return q,[x0,x1,z0,top]
def pano(p_,tag):
    c=bpy.data.objects.new('pc',bpy.data.cameras.new('pc')); sc.collection.objects.link(c); sc.camera=c; c.location=p_; c.rotation_euler=(math.pi/2,0,0); c.data.type='PANO'; c.data.panorama_type='EQUIRECTANGULAR'; sc.render.resolution_x,sc.render.resolution_y=512,256; sc.cycles.samples=128; sc.cycles.use_denoising=True; sc.render.image_settings.file_format='OPEN_EXR'; sc.view_settings.view_transform='Raw'; sc.render.filepath=f'{OUT}/{NAME}_{tag}.exr'; bpy.ops.render.render(write_still=True); bpy.data.objects.remove(c)
    i=bpy.data.images.load(f'{OUT}/{NAME}_{tag}.exr'); q=np.empty(512*256*4,'f'); i.pixels.foreach_get(q); np.save(f'{OUT}/{NAME}_{tag}.npy',q.reshape(256,512,4)[...,:3])
meta={}; path=f'{OUT}/{NAME}.json'
if os.path.exists(path): meta=json.load(open(path))
for s in S: sc.collection.children.link(cols[s][0])
bpy.context.view_layer.update()
for s in S:
    if only and s not in only: continue
    G=cols[s][1]; glass_vis(G)
    J={}
    for b,objs in list(G.items()): J[b]=join(objs,b)
    G.clear(); G.update({b:[o] for b,o in J.items()})
for s in S:
    if only and s not in only: continue
    stage(s); G=cols[s][1]; J={b:v[0] for b,v in G.items()}; glass_vis(G); lm=J['lm']; unwrap(lm); m={}
    np.save(f'{OUT}/st_{NAME}_{s}.npy',bake(lm,RES,SPP)); print('KRL light map',NAME,s,round(time.time()-t0,1),flush=True)
    top=9.6 if (NAME,s)==('palmerah','hall') else 5.4; q,b=volume(top); np.save(f'{OUT}/{NAME}_{s}_vol.npy',q.astype('f2')); m['grid']=b; m['lamps']=LAMPS[s]; print('KRL volume',NAME,s,round(time.time()-t0,1),flush=True)
    for b,o in J.items(): m[b]=dump(o,s+'_'+b)
    if s in('hall',S[-1],S[1]): pano((E+(1.7 if NAME!='palmerah' else 1.6),(15. if NAME=='palmerah' else 8.),1.5),s+'_pano')
    meta[s]=m; json.dump(meta,open(path,'w')); print('KRL done',NAME,s,m,round(time.time()-t0,1),flush=True)
