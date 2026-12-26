"""Tree cards, 8 kinds, each in a 10 m x 10 m cell with alpha. blender -b --factory-startup -P trees.py -- out.png"""
import bpy,sys,math,random,time,numpy as np
from mathutils import Vector
OUT=sys.argv[sys.argv.index("--")+1]; T=time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; col=sc.collection
def mat(n,c,tr=0,ns=.9):
    m=bpy.data.materials.new(n); m.use_nodes=True; nt=m.node_tree; b=nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value=.5; o=nt.nodes["Material Output"]; g=nt.nodes.new("ShaderNodeNewGeometry"); t=nt.nodes.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value=ns; nt.links.new(g.outputs["Position"],t.inputs["Vector"]); r=nt.nodes.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[1].position=.72; r.color_ramp.elements[0].color=(*[q*.6 for q in c],1); r.color_ramp.elements[1].color=(c[0]*1.7,c[1]*1.45,c[2]*1.1,1); nt.links.new(t.outputs["Fac"],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs["Base Color"])
    if tr: q=nt.nodes.new("ShaderNodeBsdfTranslucent"); nt.links.new(r.outputs[0],q.inputs[0]); mx=nt.nodes.new("ShaderNodeMixShader"); mx.inputs[0].default_value=tr; nt.links.new(b.outputs[0],mx.inputs[1]); nt.links.new(q.outputs[0],mx.inputs[2]); nt.links.new(mx.outputs[0],o.inputs[0])
    return m
def obj(vs,fs,m): me=bpy.data.meshes.new("o"); me.from_pydata([tuple(v) for v in vs],[],fs); me.materials.append(m); col.objects.link(bpy.data.objects.new("o",me))
bark=mat("bark",(.13,.10,.075),0,5)
def limb(p,q,a,b,m=bark,n=7):
    p,q=Vector(p),Vector(q); d=(q-p).normalized(); u=d.orthogonal().normalized(); v=d.cross(u); vs=[c+(u*math.cos(i/n*6.283)+v*math.sin(i/n*6.283))*r for c,r in((p,a),(q,b)) for i in range(n)]; obj(vs,[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],m)
def leaves(cs,rad,n,size,m,seed,asp=.42,droop=.3):
    r=np.random.RandomState(seed); cs=np.array(cs); c=cs[r.randint(len(cs),size=n)]; d=r.randn(n,3); d/=np.linalg.norm(d,axis=1,keepdims=True); p=c+d*(rad*r.rand(n)**.4)[:,None]*[1,1,.62]; u=r.randn(n,3); u[:,2]-=droop*2; u/=np.linalg.norm(u,axis=1,keepdims=True); w=np.cross(u,d+r.randn(n,3)*.5); w/=np.linalg.norm(w,axis=1,keepdims=True)+1e-6; s=(size*(.6+.8*r.rand(n)))[:,None]; vs=np.stack([p-u*s,p+w*s*asp,p+u*s,p-w*s*asp],1).reshape(-1,3); obj(vs,[(i*4,i*4+1,i*4+2,i*4+3) for i in range(n)],m)
def broad(cx,h,sp,base,lc,n,size,seed,rad=.95):
    r=random.Random(seed); top=[]; f=(cx,0,base); limb((cx,0,-.2),f,.24,.17)
    for i in range(9):
        a=i*2.4+r.uniform(-.3,.3); k=r.uniform(.35,1); q=(cx+math.cos(a)*sp*k*.75,math.sin(a)*sp*k*.75,base+(h-base)*r.uniform(.35,.85)); limb(f,q,.10,.04); top.append(q)
        for j in range(4): e=(q[0]+r.uniform(-1,1)*sp*.38,q[1]+r.uniform(-1,1)*sp*.38,min(h-.5,q[2]+r.uniform(-.7,1.2))); limb(q,e,.04,.015); top.append(e)
    top.append((cx,0,h-.7)); leaves(top,rad,n,size,mat(f"lf{seed}",lc,.35),seed)
def fronds(cx,z0,n,ln,m,seed,wide=.55,up=(-.2,1.1),dr=.16):
    r=random.Random(seed); vs=[];fs=[]
    for i in range(n):
        az=i*2.4; e=r.uniform(*up); d=Vector((math.cos(az)*math.cos(e),math.sin(az)*math.cos(e),math.sin(e))); p=Vector((cx,0,z0)); sd=Vector((-math.sin(az),math.cos(az),0)); S=34
        for j in range(S):
            t=j/S; w=wide*math.sin(math.pi*min(1,t*.9+.1))**.6
            for s in(-1,1): k=len(vs); e2=p+sd*s*w+d*.22*w-Vector((0,0,w*.55)); vs+=[p-d*.03,p+d*.03,e2]; fs.append((k,k+1,k+2))
            p=p+d*(ln/S); d=(d-Vector((0,0,dr*5/S))).normalized()
    obj(vs,fs,m)
def banana(cx,h,seed,y=0):
    r=random.Random(seed); m=bm; limb((cx,y,-.2),(cx,y,h*.45),.13,.09,mat("bst",(.22,.25,.09)))
    for i in range(8):
        az=i*2.4+r.random(); e=r.uniform(.7,1.35); d=Vector((math.cos(az)*math.cos(e),math.sin(az)*math.cos(e),math.sin(e))); p=Vector((cx,y,h*.42)); sd=Vector((-math.sin(az),math.cos(az),0)); vs=[];fs=[]; S=16; ln=h*.72
        for j in range(S):
            t=j/(S-1); w=.33*math.sin(math.pi*min(1,t*.86+.05))**.6*(h/3.4)*(.72 if r.random()<.18 else 1); vs+=[p-sd*w-Vector((0,0,w*.3)),p,p+sd*w-Vector((0,0,w*.3))]; k=j*3
            if j: fs+=[(k-3,k-2,k+1,k),(k-2,k-1,k+2,k+1)]
            p=p+d*(ln/S); d=(d-Vector((0,0,.115))).normalized()
        obj(vs,fs,m)
bm=mat("ban",(.13,.24,.035),.35,1.5)
C=[(i%4*10+5,(1-i//4)*10) for i in range(8)]
import builtins
def at(i,fn):
    n0=set(col.objects); fn(); [setattr(o.location,"z",C[i][1]) for o in set(col.objects)-n0]; [setattr(o.location,"x",C[i][0]) for o in set(col.objects)-n0]
at(0,lambda: broad(0,8.6,3.5,2.0,(.035,.085,.018),34000,.13,1,1.05))
at(1,lambda: broad(0,7.4,4.0,2.8,(.06,.115,.022),42000,.085,2,.85))
at(2,lambda: broad(0,9.4,2.6,2.2,(.05,.11,.025),30000,.14,3,.95))
at(3,lambda: (limb((-.3,0,-.2),(0,0,7.3),.16,.10,bark),fronds(0,7.3,24,3.1,mat("palm",(.055,.115,.022),.3),4)))
at(4,lambda: [banana(x,h,i,y) for i,(x,h,y) in enumerate([(-2.1,5.4,0),(-.5,6.6,.5),(1.3,5.6,-.3),(2.6,4.4,.2),(.5,3.4,-.9)])])
def bamboo():
    r=random.Random(9); tops=[]; g=mat("cul",(.16,.22,.06),0,3)
    for i in range(46):
        a=r.uniform(0,6.28); x0=r.uniform(-.8,.8); p=Vector((x0,r.uniform(-.6,.6),-.2)); d=Vector((math.cos(a)*.10+x0*.10,math.sin(a)*.1,1)); 
        for j in range(9): q=p+d*1.02; limb(p,q,.045*(1-j*.09),.045*(1-j*.1),g,5); p=q; d=(d+Vector((math.cos(a)*.06*j*.45,0,-.055*j*.35))).normalized(); (j>2 and tops.append(tuple(p)))
    leaves(tops,.75,42000,.12,mat("bml",(.085,.14,.03),.35),9,.16,.8)
at(5,bamboo)
at(6,lambda: leaves([(x,((x*7.3)%1-.5),z) for x in np.arange(-4.1,4.2,.3) for z in np.arange(.35,1.0+1.7*abs(math.sin(x*1.1+.6)*math.cos(x*.37)),.5)],.62,42000,.12,mat("bus",(.05,.105,.02),.35),11))
def reeds():
    r=np.random.RandomState(4); vs=[];fs=[]
    for i in range(9000): x=r.uniform(-4.9,4.9); h=r.uniform(.8,2.6)*(.6+.4*abs(math.sin(x*1.3))); l=r.randn()*.35*h; y=r.uniform(-.6,.6); k=len(vs); vs+=[(x-.02,y,-.1),(x+.02,y,-.1),(x+l*.4+.015,y,h*.6),(x+l*.4-.015,y,h*.6),(x+l,y,h*.92)]; fs+=[(k,k+1,k+2,k+3),(k+3,k+2,k+4)]
    obj(vs,fs,mat("reed",(.12,.18,.035),.3,.7))
at(7,reeds)
w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True; w.node_tree.nodes["Background"].inputs[0].default_value=(.75,.88,1,1); w.node_tree.nodes["Background"].inputs[1].default_value=.9
l=bpy.data.objects.new("s",bpy.data.lights.new("s","SUN")); l.data.energy=4; l.data.angle=.03; l.data.color=(1,.94,.84); l.rotation_euler=Vector((.35,.65,-.8)).to_track_quat('-Z','Y').to_euler(); col.objects.link(l)
c=bpy.data.objects.new("c",bpy.data.cameras.new("c")); col.objects.link(c); sc.camera=c; c.data.type='ORTHO'; c.data.ortho_scale=40; c.location=(20,-40,10); c.rotation_euler=(math.pi/2,0,0); sc.render.resolution_x=2048; sc.render.resolution_y=1024
sc.render.engine='CYCLES'; pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices(); [setattr(d,'use',d.type=='METAL') for d in pr.devices]; sc.cycles.device='GPU'; sc.cycles.samples=64; sc.render.film_transparent=True; sc.view_settings.view_transform='Standard'; sc.render.image_settings.color_mode='RGBA'; sc.render.filepath=OUT; bpy.ops.render.render(write_still=True); print("KRL trees",round(time.time()-T,1))
