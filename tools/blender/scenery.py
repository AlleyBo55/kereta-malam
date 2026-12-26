"""Path-traced scenery strips for outside the windows. blender -b --factory-startup -P scenery.py -- outdir name...
Each strip is an orthographic side view that tiles horizontally: x along the track, z up (0 = rail level)."""
import bpy, bmesh, sys, os, math, random, time, numpy as np
from mathutils import Vector, Matrix
a=sys.argv[sys.argv.index("--")+1:]; OUT=a[0]; os.makedirs(OUT,exist_ok=True); T=time.time()
SPEC=dict(village=(96,12,14),fields=(240,18,60),suburb=(96,14,14),suburb_far=(240,34,70),city=(120,26,18),city_far=(400,130,160),near_green=(48,3.2,4),near_wall=(48,3.4,4),station=(60,5.2,3))
def reset(seed):
    global col,rnd; bpy.ops.wm.read_factory_settings(use_empty=True); col=bpy.context.scene.collection; rnd=random.Random(seed); M.clear()
M={}
def mat(n,c,r=.8,noise=0,ns=2,bump=0,brick=None,em=0,metal=0):
    if n in M: return M[n]
    m=bpy.data.materials.new(n); m.use_nodes=True; nt=m.node_tree; b=nt.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value=(*c,1); b.inputs["Roughness"].default_value=r; b.inputs["Metallic"].default_value=metal; M[n]=m; g=nt.nodes.new("ShaderNodeNewGeometry")
    if noise:
        t=nt.nodes.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value=ns; t.inputs["Detail"].default_value=8; nt.links.new(g.outputs["Position"],t.inputs["Vector"]); rp=nt.nodes.new("ShaderNodeMapRange"); rp.inputs[1].default_value=.25; rp.inputs[2].default_value=.75; rp.inputs[3].default_value=1-noise; rp.inputs[4].default_value=1+noise; nt.links.new(t.outputs["Fac"],rp.inputs[0]); mx=nt.nodes.new("ShaderNodeMix"); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; mx.inputs[6].default_value=(*c,1); nt.links.new(rp.outputs[0],mx.inputs[7]); src=mx.outputs[2]
        if brick:
            w=nt.nodes.new("ShaderNodeTexWave"); w.bands_direction=brick[0]; w.inputs["Scale"].default_value=brick[1]; w.inputs["Distortion"].default_value=.4; nt.links.new(g.outputs["Position"],w.inputs["Vector"]); r2=nt.nodes.new("ShaderNodeMapRange"); r2.inputs[3].default_value=.55; r2.inputs[4].default_value=1.1; nt.links.new(w.outputs["Fac"],r2.inputs[0]); m2=nt.nodes.new("ShaderNodeMix"); m2.data_type='RGBA'; m2.blend_type='MULTIPLY'; m2.inputs[0].default_value=1; nt.links.new(src,m2.inputs[6]); nt.links.new(r2.outputs[0],m2.inputs[7]); src=m2.outputs[2]
        nt.links.new(src,b.inputs["Base Color"])
    if n.startswith("leaf"): b.inputs["Transmission Weight"].default_value=0; b.inputs["Subsurface Weight"].default_value=0
    return m
def obj(n,vs,fs,m): me=bpy.data.meshes.new(n); me.from_pydata(vs,[],fs); me.materials.append(m); o=bpy.data.objects.new(n,me); col.objects.link(o); return o
def box(x0,x1,y0,y1,z0,z1,m): return obj("b",[(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],m)
P={}
def leafcloud(key,n,blobs,size,c,seed):
    r=np.random.RandomState(seed); vs=[];fs=[]
    for i in range(n):
        b=blobs[r.randint(len(blobs))]; d=r.randn(3); d/=np.linalg.norm(d); rad=r.rand()**.28; p=np.array(b[0])+d*np.array(b[1])*rad; u=r.randn(3); u/=np.linalg.norm(u); v=np.cross(u,d+r.randn(3)*.6); v/=np.linalg.norm(v)+1e-6; s=size*(.6+.8*r.rand()); k=len(vs); vs+=[tuple(p-u*s),tuple(p+v*s*.45),tuple(p+u*s),tuple(p-v*s*.45)]; fs.append((k,k+1,k+2,k+3))
    me=bpy.data.meshes.new(key); me.from_pydata(vs,[],fs); m1=mat("leaf_"+key,c,.6,.35,.8); me.materials.append(m1); return me
def tree(x,y,h,kind=None):
    k=kind or rnd.randrange(4); key=f"t{k}"
    if key not in P or key not in bpy.data.meshes:
        r=random.Random(k*7+3); bl=[((r.uniform(-.26,.26),r.uniform(-.2,.2),r.uniform(.50,.86)),(r.uniform(.14,.24),r.uniform(.14,.22),r.uniform(.10,.18))) for _ in range(9)]; P[key]=leafcloud(key,9000,bl,.020,[(.055,.115,.022),(.035,.085,.02),(.085,.13,.025),(.045,.10,.035)][k],k)
    o=bpy.data.objects.new("tree",bpy.data.meshes[key]); col.objects.link(o); o.location=(x,y,-.6); o.scale=(h*rnd.uniform(.9,1.3),h,h); o.rotation_euler=(0,0,rnd.uniform(0,6)); box(x-.02*h,x+.02*h,y-.02*h,y+.02*h,-.8,h*.6,mat("bark",(.10,.075,.05),.9,.3))
def palm(x,y,h,banana=False):
    vs=[];fs=[]; nf=9 if banana else 15; ln=h*(.62 if banana else .42); z0=h*(.35 if banana else .92)
    for i in range(nf):
        az=i/nf*6.283+rnd.uniform(-.2,.2); up=rnd.uniform(.5,1.3) if banana else rnd.uniform(-.1,1.0); p=Vector((x,y,z0)); d=Vector((math.cos(az)*math.cos(up),math.sin(az)*math.cos(up),math.sin(up))); sd=Vector((-math.sin(az),math.cos(az),0)); pv=None; S=9
        for j in range(S):
            t=j/(S-1); w=(.13*ln if banana else .11*ln)*math.sin(math.pi*min(1,t*.92+.06))**.7
            if banana: k=len(vs); vs+=[tuple(p-sd*w),tuple(p+sd*w)]; fs+=[(k-2,k-1,k+1,k)] if j else []
            else:
                for s in(-1,1):
                    for q in(0,.5): k=len(vs); b=p+d*(ln/S*q); e=b+sd*s*w*1.6-Vector((0,0,w*1.0)); vs+=[tuple(b-d*.03*ln/2),tuple(b+d*.03*ln/2),tuple(e)]; fs.append((k,k+1,k+2))
            p=p+d*(ln/S); d=(d-Vector((0,0,.20 if not banana else .17))).normalized()
    obj("palm",vs,fs,mat("leafb" if banana else "leafp",(.12,.20,.035) if banana else (.06,.115,.025),.55,.25,1)); box(x-.012*h-.04,x+.012*h+.04,y-.08,y+.08,-.8,z0+.05,mat("bark2",(.17,.14,.10),.9,.3,5))
def bush(x0,x1,y,h,n=None,c=(.055,.11,.022)):
    n=n or int((x1-x0)*900); r=np.random.RandomState(rnd.randrange(9999)); xs=r.uniform(x0,x1,n); top=h*(.55+.45*np.abs(np.sin(xs*.9+r.rand()*6)*np.sin(xs*2.3))); z=top*r.rand(n)**.7-.3; yy=y+r.randn(n)*.35; vs=[];fs=[]
    for i in range(n): u=r.randn(3); u/=np.linalg.norm(u); v=r.randn(3); v/=np.linalg.norm(v); s=.05+.09*r.rand(); k=len(vs); p=np.array([xs[i],yy[i],z[i]]); vs+=[tuple(p-u*s),tuple(p+v*s*.5),tuple(p+u*s),tuple(p-v*s*.5)]; fs.append((k,k+1,k+2,k+3))
    obj("bush",vs,fs,mat("leaf_bush%d"%int(c[0]*999),c,.6,.4,1.2))
WALL=[(.62,.58,.50),(.42,.55,.52),(.65,.52,.33),(.55,.62,.66),(.66,.44,.38),(.70,.70,.66),(.38,.52,.36)]
def house(x,y,w,h=3,fl=1,warung=False):
    c=rnd.choice(WALL); H=h*fl; d=6; box(x,x+w,y,y+d,-.6,H,mat("w%d"%WALL.index(c),c,.85,.22,1.4)); e=.55; rh=w*.20+.6; m=mat("roof%d"%rnd.randrange(3),rnd.choice([(.30,.10,.05),(.24,.085,.05),(.33,.15,.09)]),.8,.35,1.5,brick=('X',2.2))
    if rnd.random()<.6: obj("rf",[(x-e,y-e,H-.12),(x+w+e,y-e,H-.12),(x+w+e,y+d/2,H+rh),(x-e,y+d/2,H+rh),(x-e,y-e,H-.24),(x+w+e,y-e,H-.24)],[(0,1,2,3),(4,5,1,0)],m)
    else: obj("rf",[(x-e,y-e,H-.1),(x+w+e,y-e,H-.1),(x+w/2,y-e,H+rh*1.3),(x+w/2,y+d,H+rh*1.3),(x+w+e,y+d,H),(x-e,y+d,H)],[(0,1,2),(1,4,3,2),(0,2,3,5)],m); 
    gl=mat("win",(.03,.04,.045),.12); fr=mat("frame",rnd.choice([(.25,.14,.07),(.6,.6,.58)]),.6)
    for f in range(fl):
        q=x+.6
        while q<x+w-1.2:
            dr=f==0 and rnd.random()<.3; ww=.85 if dr else 1.15; z0=f*h+(0 if dr else 1.0); z1=f*h+2.15; box(q-.07,q+ww+.07,y-.05,y+.02,z0-.07,z1+.07,fr); box(q,q+ww,y-.07,y,z0,z1,gl if not dr else mat("door%d"%rnd.randrange(3),rnd.choice([(.2,.1,.05),(.12,.25,.22),(.35,.3,.25)]),.6)); q+=ww+rnd.uniform(.7,1.6)
    if warung or rnd.random()<.35:
        ac=rnd.choice([(.05,.18,.5),(.55,.1,.05),(.65,.45,.05),(.1,.35,.15)]); obj("awn",[(x+.3,y-1.6,2.1),(x+min(w,4.5),y-1.6,2.1),(x+min(w,4.5),y,2.75),(x+.3,y,2.75)],[(0,1,2,3)],mat("aw%d"%int(ac[0]*99),ac,.6,.15)); [box(q-.03,q+.03,y-1.6,y-1.54,-.6,2.1,fr) for q in(x+.35,x+min(w,4.5)-.05)]
    if rnd.random()<.45:   # washing line
        q=x+.4; box(x,x+3.2,y-1.2,y-1.19,1.62,1.63,mat("wire",(.02,.02,.02)))
        while q<x+3: w2=rnd.uniform(.3,.6); box(q,q+w2,y-1.21,y-1.19,1.62-rnd.uniform(.5,.9),1.62,mat("cl%d"%rnd.randrange(8),[(.7,.7,.7),(.6,.08,.08),(.05,.1,.4),(.6,.5,.1),(.1,.1,.1),(.1,.4,.35),(.6,.3,.4),(.35,.35,.4)][rnd.randrange(8)],.9)); q+=w2+.12
def pole(x,y,h=8): box(x-.09,x+.09,y-.09,y+.09,-1,h,mat("conc",(.40,.39,.36),.9,.2)); box(x-.9,x+.9,y-.05,y+.05,h-.8,h-.7,mat("conc",(.4,.39,.36)))
def tower(x,y,w,h,k):
    c=[(.45,.50,.55),(.62,.60,.56),(.30,.36,.42),(.55,.50,.44),(.66,.68,.70)][k%5]; box(x,x+w,y,y+w,-2,h,mat("tw%d"%(k%5),c,.6,.08,.1)); gl=mat("tg%d"%(k%3),[(.05,.09,.12),(.07,.10,.10),(.04,.05,.07)][k%3],.08,metal=.4); fz=3.4
    if k%2:
        vs=[];fs=[]
        for f in range(1,int(h/fz)):
            for q in range(int(w/2.2)): i=len(vs); a0=x+.5+q*2.2; vs+=[(a0,y-.06,f*fz),(a0+1.5,y-.06,f*fz),(a0+1.5,y-.06,f*fz+1.9),(a0,y-.06,f*fz+1.9)]; fs.append((i,i+1,i+2,i+3))
        obj("wn",vs,fs,gl)
    else: [box(x+.3,x+w-.3,y-.06,y,f*fz+.9,f*fz+3.0,gl) for f in range(1,int(h/fz))]
    if rnd.random()<.5: box(x+w*.3,x+w*.6,y,y+3,h,h+rnd.uniform(3,9),mat("tw%d"%(k%5),c))
def build(n,W):
    if n=="village":
        x=1
        while x<W-9:
            q=rnd.random()
            if q<.52: w=rnd.uniform(5.5,9); house(x,rnd.uniform(3,9),w,warung=rnd.random()<.3); x+=w+rnd.uniform(1.2,5)
            else: [tree(x+rnd.uniform(0,6),rnd.uniform(2,8),rnd.uniform(4.5,8.5)) for _ in range(2)]; x+=rnd.uniform(4,8)
        for _ in range(9): palm(rnd.uniform(3,W-3),rnd.uniform(1,14),rnd.uniform(7,10.5))
        for _ in range(14): palm(rnd.uniform(2,W-2),rnd.uniform(0,4),rnd.uniform(3,4.2),True)
        for _ in range(14): tree(rnd.uniform(4,W-4),16,rnd.uniform(6,10)); 
        bush(0,W,1.2,1.1,26000)
    if n=="fields":
        for _ in range(46): tree(rnd.uniform(6,W-6),rnd.uniform(4,20),rnd.uniform(6,13))
        for _ in range(26): palm(rnd.uniform(6,W-6),rnd.uniform(0,20),rnd.uniform(8,14))
        for _ in range(9): house(rnd.uniform(4,W-14),rnd.uniform(1,5),rnd.uniform(7,11))
        bush(0,W,0,1.6,42000,(.09,.15,.03))
    if n=="suburb":
        x=1
        while x<W-10: w=rnd.uniform(5,10); house(x,rnd.uniform(3,6),w,3.1,rnd.choice([1,2,2,3]),warung=rnd.random()<.4); x+=w+rnd.uniform(.3,2.2); 
        for _ in range(13): tree(rnd.uniform(3,W-3),rnd.uniform(0,3),rnd.uniform(3.5,7))
        for q in np.arange(6,W,24): pole(q,1.4,8.5)
        for z in(7.3,7.7,8.0): box(0,W,1.38,1.41,z,z+.03,mat("wire",(.02,.02,.02)))
        bush(0,W,.6,.8,16000)
    if n=="suburb_far":
        x=2
        while x<W-14: w=rnd.uniform(9,16); house(x,rnd.uniform(2,8),w,3.4,rnd.choice([2,3,4])); x+=w+rnd.uniform(0,5)
        for i in range(6): tower(rnd.uniform(4,W-24),26,rnd.uniform(12,18),rnd.uniform(16,31),i)
        for _ in range(40): tree(rnd.uniform(5,W-5),rnd.uniform(-2,1),rnd.uniform(5,10))
    if n=="city":
        x=1
        while x<W-14:
            w=rnd.uniform(8,16); (tower(x,rnd.uniform(3,9),w,rnd.uniform(9,24),rnd.randrange(10)) if rnd.random()<.55 else house(x,rnd.uniform(3,6),w,3.4,rnd.choice([2,3,4]),True)); x+=w+rnd.uniform(.5,4)
        for _ in range(22): tree(rnd.uniform(4,W-4),rnd.uniform(0,2),rnd.uniform(4.5,8.5))
        for q in np.arange(8,W,30): pole(q,1.4,9)
        bush(0,W,.8,.9,16000)
    if n=="city_far":
        for i in range(34): h=rnd.uniform(26,122)*(1 if rnd.random()<.6 else .5); w=rnd.uniform(14,30); tower(rnd.uniform(3,W-w-3),rnd.uniform(5,60),w,h,i)
        for i in range(30): w=rnd.uniform(14,28); tower(rnd.uniform(2,W-w-2),0,w,rnd.uniform(8,20),i)
        for _ in range(60): tree(rnd.uniform(8,W-8),-4,rnd.uniform(7,13))
    if n=="near_green": bush(0,W,0,1.1,30000); bush(0,W,-.4,.55,20000,(.12,.17,.04)); [palm(rnd.uniform(2,W-2),.6,rnd.uniform(2.4,3.0),True) for _ in range(5)]
    if n=="near_wall":
        box(0,W,0,.2,-1,1.75,mat("nwall",(.40,.38,.34),.95,.40,1.1)); [box(q-.12,q+.12,-.06,.22,-1,1.9,mat("conc",(.36,.35,.32),.9,.3)) for q in np.arange(1.5,W,3)]; bush(0,W,-.5,.7,22000,(.10,.15,.035))
        for q in range(9): x=rnd.uniform(1,W-4); w=rnd.uniform(1.2,3); box(x,x+w,-.012,.0,.2,rnd.uniform(.7,1.3),mat("mur%d"%q,rnd.choice([(.10,.25,.42),(.5,.10,.08),(.55,.5,.42),(.13,.32,.18)]),.9,.5,2))
    if n=="station":
        box(0,W,-.4,6,-1,.0,mat("plat",(.44,.43,.41),.8,.15,1)); box(0,W,-.42,-.1,.0,.012,mat("tac",(.72,.50,.04),.7,.12,6)); box(0,W,4.5,4.8,0,3.6,mat("swall",(.72,.71,.66),.7,.12,1)); box(0,W,4.44,4.5,.0,1.0,mat("sred",(.52,.03,.03),.5,.08)); box(0,W,-.6,5,3.7,3.9,mat("sroof",(.55,.56,.57),.6,.1)); 
        for q in np.arange(3,W,6): box(q-.14,q+.14,1.8,2.1,0,3.7,mat("spill",(.62,.64,.66),.4,.1)); box(q+1.7,q+3.3,3.6,4.1,.42,.48,mat("bench",(.45,.46,.48),.3,metal=.8)); [box(z-.03,z+.03,3.7,4.0,0,.44,mat("bench",(.45,.46,.48),.3)) for z in(q+1.9,q+3.1)]; box(q-1.2,q+1.2,2.4,2.5,3.45,3.5,mat("slamp",(1,1,.95),.5))
        for q in(12,32,52): box(q-1.9,q+1.9,.9,1.0,2.35,2.95,mat("ssign",(.02,.06,.28),.5)); box(q-1.9,q+1.9,.89,.9,2.35,2.45,mat("sred",(.52,.03,.03),.5))
for i,n in enumerate(a[1:]):
    W,H,depth=SPEC[n]; reset(11+i*0+sum(map(ord,n))); build(n,W); sc=bpy.context.scene
    # wrap: anything crossing the seam also appears on the other side
    for o in list(col.objects):
        bb=[(o.matrix_world@Vector(c)).x for c in o.bound_box] if o.type=='MESH' else []; bpy.context.view_layer.update()
    for o in list(col.objects):
        if o.type!='MESH': continue
        xs=[(o.matrix_world@Vector(c)).x for c in o.bound_box]
        for s in(-W,W):
            if min(xs)+s<W and max(xs)+s>0 and (min(xs)<0 or max(xs)>W): q=o.copy(); q.location.x+=s; col.objects.link(q)
    w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True; w.node_tree.nodes["Background"].inputs[0].default_value=(.62,.76,1,1); w.node_tree.nodes["Background"].inputs[1].default_value=1.0
    l=bpy.data.objects.new("s",bpy.data.lights.new("s","SUN")); l.data.energy=4.2; l.data.angle=.03; l.data.color=(1,.93,.80); l.rotation_euler=Vector((.45,.75,-.75)).to_track_quat('-Z','Y').to_euler(); col.objects.link(l)
    c=bpy.data.objects.new("c",bpy.data.cameras.new("c")); col.objects.link(c); sc.camera=c; c.data.type='ORTHO'; c.data.ortho_scale=W; c.data.clip_end=500; c.location=(W/2,-60,H/2-1); c.rotation_euler=(math.pi/2,0,0); RX=4096; sc.render.resolution_x=RX; sc.render.resolution_y=round(RX*H/W)
    sc.render.engine='CYCLES'; pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices(); [setattr(d,'use',d.type=='METAL') for d in pr.devices]; sc.cycles.device='GPU'; sc.cycles.samples=48; sc.cycles.use_denoising=True; sc.cycles.max_bounces=4; sc.render.film_transparent=True; sc.render.image_settings.color_mode='RGBA'; sc.view_settings.view_transform='Standard'; sc.view_settings.exposure=-.55; sc.render.filepath=f"{OUT}/{n}.png"; bpy.ops.render.render(write_still=True); print("KRL sc",n,sc.render.resolution_y,round(time.time()-T,1),flush=True)
