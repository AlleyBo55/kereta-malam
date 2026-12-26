"""Path-traced atlas of real-scale facade modules (4.0 m wide x 3.2 m high, 8 x 6 cells) seen square-on.
Alpha = where the building's own paint colour applies. blender -b --factory-startup -P facade.py -- out.png"""
import bpy,sys,math,random,time
from mathutils import Vector
OUT=sys.argv[sys.argv.index("--")+1]; T=time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; col=sc.collection; rnd=random.Random(5); M={}; CW,CH=4.0,3.2; NX,NY=8,6
def mat(n,c,r=.8,no=.12,ns=1.5,metal=0,wave=None,streak=0):
    if n in M: return M[n]
    m=M[n]=bpy.data.materials.new(n); m.use_nodes=True; nt=m.node_tree; b=nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value=r; b.inputs["Metallic"].default_value=metal; b.inputs["Base Color"].default_value=(*c,1); src=None; g=nt.nodes.new("ShaderNodeNewGeometry")
    def mul(fac,lo,hi,a,bb):
        nonlocal src
        rp=nt.nodes.new("ShaderNodeMapRange"); [setattr(rp.inputs[i+1],"default_value",v) for i,v in enumerate((lo,hi,a,bb))]; nt.links.new(fac,rp.inputs[0]); mx=nt.nodes.new("ShaderNodeMix"); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; mx.inputs[6].default_value=(*c,1)
        if src: nt.links.new(src,mx.inputs[6])
        nt.links.new(rp.outputs[0],mx.inputs[7]); src=mx.outputs[2]
    if no: t=nt.nodes.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value=ns; t.inputs["Detail"].default_value=9; t.inputs["Roughness"].default_value=.65; nt.links.new(g.outputs["Position"],t.inputs["Vector"]); mul(t.outputs["Fac"],.3,.7,1-no,1+no*.4)
    if streak: v=nt.nodes.new("ShaderNodeVectorMath"); v.operation='MULTIPLY'; v.inputs[1].default_value=(5,5,.35); nt.links.new(g.outputs["Position"],v.inputs[0]); t=nt.nodes.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value=1.6; t.inputs["Detail"].default_value=6; nt.links.new(v.outputs[0],t.inputs["Vector"]); mul(t.outputs["Fac"],.46,.74,1.02,1-streak*.5)
    if wave: w=nt.nodes.new("ShaderNodeTexWave"); w.bands_direction=wave[0]; w.inputs["Scale"].default_value=wave[1]; nt.links.new(g.outputs["Position"],w.inputs["Vector"]); mul(w.outputs["Fac"],0,1,wave[2],1.08)
    if src: nt.links.new(src,b.inputs["Base Color"])
    return m
def box(x0,x1,z0,z1,y0,y1,m):
    x0+=ox;x1+=ox;z0+=oz;z1+=oz; me=bpy.data.meshes.new("b"); me.from_pydata([(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],[],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]); me.materials.append(m); o=bpy.data.objects.new("b",me); col.objects.link(o); return o
glass=mat("glass",(.035,.05,.06),.08,.5,.6); dark=mat("dark",(.02,.02,.022),.9); white=mat("white",(.72,.72,.70),.6); wood=mat("wood",(.20,.10,.045),.6,.3,3); alu=mat("alu",(.5,.51,.52),.35,.1,2,.6); conc=mat("conc",(.42,.41,.38),.9,.25,1.4,streak=.35); steel=mat("roll",(.44,.46,.48),.5,.15,1,.3,('Z',5,.62)); curt=[mat(f"cur{i}",c,.95,.2,2,wave=('X',4,.6)) for i,c in enumerate([(.6,.55,.42),(.5,.2,.18),(.25,.36,.42),(.62,.62,.6)])]
CL=[mat(f"cl{i}",c,.95) for i,c in enumerate([(.7,.7,.7),(.55,.07,.07),(.05,.1,.36),(.6,.45,.1),(.08,.08,.08),(.1,.36,.3),(.6,.28,.36)])]; SG=[mat(f"sg{i}",c,.5,.1) for i,c in enumerate([(.55,.05,.04),(.05,.15,.5),(.7,.5,.04),(.05,.32,.14),(.75,.75,.72),(.6,.25,.03)])]
paint=mat("paint",(.80,.80,.80),.85,.16,1.2,streak=.28); paint2=mat("paint2",(.80,.80,.80),.9,.35,.9,streak=.5); PM={"paint","paint2"}
def hole(x0,x1,z0,z1,p,d=.16):   # wall with an opening
    box(0,x0,0,CH,0,.3,p); box(x1,CW,0,CH,0,.3,p); box(x0,x1,0,z0,0,.3,p) if z0>0 else None; box(x0,x1,z1,CH,0,.3,p); box(x0,x1,z0,z1,.26,.3,dark)
def window(x0,x1,z0,z1,fr=white,n=2,cur=True,bars=False):
    box(x0,x1,z0,z1,.13,.14,glass) ; w=(x1-x0)/n
    if cur and rnd.random()<.75: s=rnd.choice(curt); a=rnd.uniform(.3,1); box(x0,x0+(x1-x0)*a,z0,z1,.12,.128,s)
    for i in range(n+1): q=x0+i*w; box(max(x0,q-.03),min(x1,q+.03),z0,z1,.06,.12,fr)
    box(x0,x1,z0,z0+.05,.06,.12,fr); box(x0,x1,z1-.05,z1,.06,.12,fr); box(x0-.08,x1+.08,z0-.07,z0,-.08,.05,conc)
    if bars: [box(x0,x1,q-.008,q+.008,-.02,-.005,dark) for q in [z0+.1+i*.14 for i in range(int((z1-z0-.1)/.14))]]
def ac(x,z): box(x,x+.8,z,z+.55,-.32,-.02,white); box(x+.08,x+.52,z+.06,z+.49,-.335,-.32,alu); box(x+.3,x+.32,z-1.2,z,-.03,-.01,white)
def door(x0,x1,z1,m): box(x0,x1,0,z1,.10,.14,m); box(x0-.06,x0,0,z1+.06,-.02,.1,white); box(x1,x1+.06,0,z1+.06,-.02,.1,white); box(x0,x1,z1,z1+.06,-.02,.1,white); box(x1-.13,x1-.09,.95,1.07,.07,.1,alu)
def laundry(z): 
    box(.1,3.9,z,z+.012,-.7,-.69,dark); q=.2
    while q<3.6: w=rnd.uniform(.28,.55); box(q,q+w,z-rnd.uniform(.45,.85),z,-.70,-.68,rnd.choice(CL)); q+=w+rnd.uniform(.03,.2)
def awning(z,m): o=box(.05,3.95,z,z+.03,-1.1,0,m); [setattr(v.co,"z",v.co.z-.38) for v in o.data.vertices if v.co.y<-1]
def cell(i):
    p=paint if i%3 else paint2; k=i
    if k<4: hole(.9+.2*k%1,2.9,.95,2.35,p); window(.9+.2*k%1,2.9,.95,2.35,[white,wood,alu,wood][k],[2,3,2,2][k],bars=k in(1,2)); (k==2 and ac(3.05,2.2))
    elif k<7: hole(.6,1.5,0,2.15,p); door(.6,1.5,2.1,[wood,mat("dg",(.10,.24,.22),.6),mat("db",(.25,.27,.3),.6)][k-4]); [box(2.2,3.4,1.0,2.2,-.005,.0,dark),window2(2.2,3.4,1.0,2.2,k)]
    elif k<9: hole(1.1,2.9,.95,2.3,paint2); window(1.1,2.9,.95,2.3,wood,3,bars=True); laundry(2.15)
    elif k<12: hole(.25,3.75,0,2.55,p); box(.25,3.75,0,2.55,.1,.12,steel); box(.1,3.9,2.65,3.12,-.10,0,SG[(k*2)%6]); box(.5,2.6+.3*(k%2),2.78,2.98,-.106,-.1,white)
    elif k<15: # open warung / shop
        hole(.2,3.8,0,2.5,p); box(.2,3.8,0,2.5,.9,.92,mat("inn",(.42,.34,.24),.9,.3)); awning(2.6,SG[(k+1)%6]); box(.4,2.6,0,.95,.2,.6,SG[(k+3)%6]); 
        for z in(1.15,1.5,1.85):
            box(.4,3.7,z-.02,z,.5,.8,wood); q=.45
            while q<3.55: w=rnd.uniform(.07,.2); box(q,q+w,z,z+rnd.uniform(.12,.28),.45,.7,rnd.choice(CL+SG)); q+=w+.015
        [box(q,q+.05,1.7,2.35,.05,.08,rnd.choice(SG)) for q in [.5+i*.09 for i in range(rnd.randrange(8,22))]]
    elif k<18: box(0,CW,0,CH,0,.3,p) ; (k==16 and ac(1.5,1.7)); (k==17 and box(.7,.76,0,CH,-.07,-.01,white))
    elif k<21: # apartment / office
        hole(.4,3.6,[.9,.5,.9][k-18],2.6,p); window(.4,3.6,[.9,.5,.9][k-18],2.6,alu,[4,3,2][k-18]); box(0,CW,3.05,CH,-.12,0,conc)
    elif k<23: hole(.8,3.2,.05,2.4,p); window(.8,3.2,.05,2.4,alu,3); box(0,CW,0,.12,-1.0,0,conc); [box(q,q+.03,.12,1.05,-1.0,-.97,dark) for q in [.05+i*.13 for i in range(30)]]; box(0,CW,1.02,1.07,-1.0,-.95,alu); (k==22 and laundry(2.3)); (k==21 and ac(.1,2.45))
    elif k<27: # curtain wall glass
        gl=mat(f"cw{k}",[(.05,.11,.15),(.10,.13,.14),(.04,.07,.10),(.12,.15,.13)][k-23],.06,.35,.35); box(0,CW,.0,CH,.05,.1,gl); [box(q-.03,q+.03,0,CH,-.02,.05,alu) for q in(0,1,2,3,4)]; box(0,CW,0,.7,.02,.05,[mat("sp",(.15,.2,.24),.3),conc,alu,white][k-23]); box(0,CW,.68,.74,-.02,.05,alu)
    elif k<30: box(0,CW,0,CH,0,.1,mat(f"cor{k}",[(.45,.50,.52),(.30,.42,.50),(.52,.48,.40)][k-27],.55,.22,.8,.2,('X',3.2,.66),streak=.3))
    elif k<32: # bare brick
        o=box(0,CW,0,CH,0,.3,mat("brick",(.40,.17,.09),.95,.35,3)); [box(0,CW,z,z+.012,-.004,0,conc) for z in [i*.075 for i in range(43)]]; (k==31 and (box(1.2,2.6,1,2.2,-.01,0,dark),box(1.15,2.65,.93,1,-.06,0,conc)))
    elif k==32: box(0,CW,0,CH,0,.3,conc); [box(q-.09,q+.09,0,CH,-.06,0,conc) for q in(0,4)]  # track wall
    elif k==33: box(0,CW,0,CH,0,.3,conc); box(0,CW,0,1.1,-.004,0,mat('mu0',(.16,.33,.42),.9,.45,2,streak=.6)); box(0,CW,1.1,1.25,-.004,0,mat('mu1',(.55,.52,.45),.9,.4,2,streak=.5))
    elif k==34: hole(1,3,0,3.0,paint); window(1,3,.05,3.0,mat("gr",(.05,.25,.13),.6),2,False); box(1.9,2.1,0,3,-.03,.06,white)  # mosque / public
    elif k==35: hole(.3,3.7,.9,2.7,paint); window(.3,3.7,.9,2.7,mat("bl",(.08,.2,.4),.5),6,False)  # school
    elif k<40: rf=[(.34,.12,.055),(.26,.09,.05),(.36,.19,.11),(.30,.14,.09)][k-36]; box(0,CW,0,CH,.1,.2,mat(f"tile{k}",rf,.85,.4,2.2,streak=.4)); [tilt(x0,z,mat(f"tl{k}{(j*7+i*3)%5}",tuple(c*(.72+.13*((j*7+i*3)%5)) for c in rf),.8,.3,4)) for i in range(12) for z in [i*.267] for j,x0 in enumerate([q*.2 for q in range(20)])]
    elif k<43: box(0,CW,0,CH,0,.1,mat(f"zinc{k}",[(.42,.40,.37),(.33,.20,.13),(.25,.33,.42)][k-40],.6,.45,.9,.15,('X',4,.7),streak=.45))
    elif k<45: box(0,CW,0,CH,0,.1,mat(f"dak{k}",[(.36,.35,.33),(.44,.42,.38)][k-43],.95,.45,.8)); (k==44 and (box(1,2,1,2,-.5,0,mat("tank",(.72,.30,.05),.4)),))
    elif k==45: box(0,CW,0,CH,0,.1,mat("plat",(.44,.43,.41),.8,.15,2)); [box(0,CW,z,z+.01,-.002,0,dark) for z in(0,.8,1.6,2.4)]; [box(x,x+.01,0,CH,-.002,0,dark) for x in(0,.8,1.6,2.4,3.2)]
    elif k==46: box(0,CW,0,CH,0,.1,mat("ye",(.74,.52,.05),.7,.12,3)); [box(x,x+.05,0,CH,-.02,0,mat("ye",(.74,.52,.05))) for x in [i*.1 for i in range(40)]]
    else: box(0,CW,0,CH,0,.1,mat("wplain",(.74,.74,.71),.6,.06,1)); 
def tilt(x,z,m):
    o=box(x+.004,x+.196,z,z+.30,.0,.03,m)
    for v in o.data.vertices:
        if v.co.z>oz+z+.2: v.co.y+=.07
def window2(x0,x1,z0,z1,k): box(x0,x1,z0,z1,-.03,-.01,glass); f=[wood,white,alu][k-4]; [box(q-.03,q+.03,z0,z1,-.06,-.02,f) for q in(x0,(x0+x1)/2,x1)]; [box(x0,x1,q-.03,q+.03,-.06,-.02,f) for q in(z0,z1)]
for i in range(NX*NY): ox=(i%NX)*CW; oz=(NY-1-i//NX)*CH; cell(i)
w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True; w.node_tree.nodes["Background"].inputs[0].default_value=(.86,.93,1,1); w.node_tree.nodes["Background"].inputs[1].default_value=.75
l=bpy.data.objects.new("s",bpy.data.lights.new("s","SUN")); l.data.energy=2.1; l.data.angle=.25; l.rotation_euler=Vector((.25,.8,-.75)).to_track_quat('-Z','Y').to_euler(); col.objects.link(l)
c=bpy.data.objects.new("c",bpy.data.cameras.new("c")); col.objects.link(c); sc.camera=c; c.data.type='ORTHO'; c.data.ortho_scale=NX*CW; c.data.clip_end=100; c.location=(NX*CW/2,-30,NY*CH/2); c.rotation_euler=(math.pi/2,0,0); sc.render.resolution_x=4096; sc.render.resolution_y=round(4096*NY*CH/(NX*CW))
sc.render.engine='CYCLES'; pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices(); [setattr(d,'use',d.type=='METAL') for d in pr.devices]; sc.cycles.device='GPU'; sc.cycles.samples=24; sc.cycles.use_denoising=True; sc.view_settings.view_transform='Standard'; sc.render.image_settings.color_mode='RGB'; sc.render.filepath=OUT; bpy.ops.render.render(write_still=True); print("KRL facade",sc.render.resolution_y,round(time.time()-T,1),flush=True)
for n,m in M.items(): # paint mask pass
    nt=m.node_tree; e=nt.nodes.new("ShaderNodeEmission"); v=1. if n in PM else 0.; e.inputs[0].default_value=(v,v,v,1); nt.links.new(e.outputs[0],nt.nodes["Material Output"].inputs[0])
sc.cycles.samples=8; sc.cycles.use_denoising=False; l.data.energy=0; w.node_tree.nodes["Background"].inputs[1].default_value=0; sc.cycles.max_bounces=0; sc.render.filepath=OUT.replace(".png","_m.png"); bpy.ops.render.render(write_still=True); print("KRL mask",round(time.time()-T,1))
