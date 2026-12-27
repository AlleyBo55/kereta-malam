"""Anatomy and facial performance for the offline portrait of the car 3 actor.

Coordinates follow the original Y-up rig in metres. The scan's eyelids and
closed mouth are a single surface. Secondary geometry follows that surface
in bind space, driven by the same FACS-style keys as the face. Nothing here
runs in WebGL or requires Python drivers in the saved blend.
"""
from pathlib import Path
import math
import bpy
import bmesh
import numpy as np
from mathutils.bvhtree import BVHTree

ROOT=Path(__file__).resolve().parents[2]
ASSETS=ROOT/'public/a/hooded'
TAU=2*math.pi
def smooth(lo,hi,x):
    f=np.clip((x-lo)/(hi-lo),0.,1.)
    return f*f*(3-2*f)
def fade(r,w,x):
    return 1.-smooth(r,w,np.abs(x))

# Beat markers in the 24 fps take. A lead-in glance, recognition, two
# laugh pulses, exhale and the soft smile at the end.
ACT={
    'Smile': [(1,.02),(48,.04),(77,0),(93,.12),(119,.37),(144,.53),(171,.44),
              (189,.89),(224,.97),(247,.86),(261,.94),(278,.76),(312,.57),(361,.51)],
    'Jaw':[(1,0),(99,0),(111,.12),(119,0),(168,0),(181,.16),(196,.91),
           (207,.52),(220,1),(232,.40),(244,.68),(261,.32),(277,.12),(291,0),(361,0)],
    'Brows':[(1,.08),(53,.08),(58,.24),(81,.15),(95,.72),(112,.35),(138,.23),
             (170,.13),(187,.44),(203,.04),(241,.10),(279,.26),(324,.10),(361,.06)],
    'Squint':[(1,.04),(55,.17),(96,0),(148,.19),(181,.21),(203,.93),(215,.54),
              (230,.78),(244,.69),(264,.36),(321,.17),(361,.18)],
    'Glance':[(1,.01),(34,0),(37,.92),(49,.93),(52,.72),(73,.68),(77,-.12),(86,-.08),
              (89,.06),(108,.05),(113,.39),(140,.41),(144,.44),(164,.41),(168,.14),(212,.1),(229,0),
              (268,0),(271,.57),(295,.54),(299,0),(331,-.03),(346,.02),(361,0)],
    'LookDown':[(1,.02),(36,.01),(40,.53),(54,.61),(76,.56),(80,-.16),(92,.03),
                (151,.12),(189,-.24),(226,-.23),(270,.1),(275,.42),(295,.41),(299,.02),(361,0)]
}
# Decouple the eyelid tension from the cheek when squinting and
# blinking simultaneously. Preserve the laugh without crossing lid edges.
ACT['Lid tension']=sorted([key for key in ACT['Squint'] if key[0]!=264]+[(24,.08),(27,0),(28,0),(32,.08),
    (73,.07),(76,0),(77,0),(82,.04),(156,.19),(159,0),(160,0),(164,.19),
    (206,.31),(207,0),(210,0),(213,.39),(264,.36),(266,0),(267,0),(271,.28),
    (324,.17),(327,0),(328,0),(332,.17)])
for side,lag in [('L',0),('R',.36)]:
    ACT['Blink.'+side]=[(1,0)]+[(f+t+lag,w) for f in (27,76,159,208,266,327)
                            for t,w in ((-3,0),(-1,.77),(0,1),(1,.98),(3,.29),(5,0))]+[(361,0)]
STILL={
    'Smile':[(1,.46),(119,.46),(173,.64),(240,.71),(321,.75),(361,.75)],
    'Jaw':[(1,.09),(196,.09),(281,.12),(361,.12)],
    'Brows':[(1,.06),(110,.06),(180,.01),(280,.02),(361,.02)],
    'Squint':[(1,.11),(120,.11),(175,.04),(298,.06),(361,.06)],
    'Glance':[(1,.07),(138,.07),(140,0),(361,0)],
    'LookDown':[(1,.26),(152,.26),(161,.07),(361,.07)]
}

STILL['Lid tension']=STILL['Squint']

def point_cloud(o):
    v=np.empty((len(o.data.vertices),3),'f')
    o.data.vertices.foreach_get('co',v.ravel())
    return v.astype(float)

def animate(o,basis,targets,ghost):
    # Store only deformations that are actually used on this piece.
    if not targets:return
    o.shape_key_add(name='Basis',from_mix=False)
    for name,co in targets.items():
        seq=(STILL if ghost else ACT).get(name)
        if not seq:continue
        k=o.shape_key_add(name=name,from_mix=False)
        if name in ('Glance','LookDown'):k.slider_min=-1
        k.data.foreach_set('co',np.ascontiguousarray(co,'f').reshape(-1))
        for frame,amplitude in seq:
            k.value=amplitude
            k.keyframe_insert('value',frame=frame,group=name)
    o.data.shape_keys.name=o.name+' performance'

def set_color(o,name,color):
    a=o.data.color_attributes.new(name,'FLOAT_COLOR','POINT')
    rgba=np.ones((len(o.data.vertices),4),'f')
    rgba[:,:3]=np.asarray(color).reshape(-1,3)
    a.data.foreach_set('color',rgba.ravel())

def surface(name,vert,faces,parent,material,ink=None):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(np.reshape(vert,(-1,3)).tolist(),[],faces)
    mesh.update()
    mesh.polygons.foreach_set('use_smooth',np.ones(len(mesh.polygons),dtype=bool))
    o=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(o)
    o.parent=parent
    mesh.materials.append(material)
    if ink is not None:set_color(o,'Pigment',ink)
    return o

def quads(rows,cols,flip=False):
    faces=[(i,i+1,i+cols+1,i+cols) for j in range(rows-1)
           for i in range(j*cols,(j+1)*cols-1)]
    if flip:faces=[p[::-1] for p in faces]
    return faces

class Shader:
    def __init__(self,name,color=(1,1,1),roughness=.5,ior=1.42):
        mat=self.mat=bpy.data.materials.new(name)
        mat.use_nodes=True
        nodes=mat.node_tree.nodes
        self.bsdf=nodes.get('Principled BSDF')
        self.inputs=self.bsdf.inputs
        self.inputs['Base Color'].default_value=(*color,1.)
        self.inputs['Roughness'].default_value=roughness
        self.inputs['IOR'].default_value=ior
        self.coord=None
    def add(self,kind,x,y,**defaults):
        n=self.mat.node_tree.nodes.new('ShaderNode'+kind)
        n.location=(x,y)
        for name,value in defaults.items():n.inputs[name].default_value=value
        return n
    def link(self,a,b):
        self.mat.node_tree.links.new(a,b)
    def attr(self,name='Pigment',x=-480,y=360):
        c=self.add('VertexColor',x,y)
        c.layer_name=name
        return c.outputs['Color']
    def color(self,s):
        self.link(s,self.inputs['Base Color'])
    def noise(self,scale,x,y,detail=2.4):
        if self.coord is None:
            rest=self.add('Attribute',-1850,-320)
            rest.attribute_name='Rest position'
            self.coord=rest.outputs['Vector']
        n=self.add('TexNoise',x,y,Scale=scale,Detail=detail,Roughness=.56)
        self.link(self.coord,n.inputs['Vector'])
        return n.outputs['Fac']
    def modulate(self,s,f,op,x,y):
        n=self.add('MixRGB',x,y)
        n.blend_type=op
        n.inputs[0].default_value=1.
        self.link(s,n.inputs[1])
        if isinstance(f,tuple):n.inputs[2].default_value=(*f,1.)
        else:self.link(f,n.inputs[2])
        return n.outputs[0]
    def ramp(self,s,entries,x,y):
        node=self.add('ValToRGB',x,y)
        r=node.color_ramp
        for i,(p,v) in enumerate(entries):
            a=r.elements[i] if i<2 else r.elements.new(p)
            a.position=p
            a.color=(*v,1.)
        self.link(s,node.inputs['Fac'])
        return node.outputs['Color']
    def texture(self,name,x,y,raw=False):
        t=self.add('TexImage',x,y)
        t.image=bpy.data.images.load(str(ASSETS/name),check_existing=True)
        if raw:t.image.colorspace_settings.name='Non-Color'
        return t.outputs['Color']

def skin_shader(ghost):
    a=Shader('Sallow skin' if ghost else 'Skin · melanin and blood',roughness=.49,ior=1.39)
    a.inputs['Subsurface Weight'].default_value=.185 if ghost else .33
    a.inputs['Subsurface Radius'].default_value=(1.,.4,.22)
    a.inputs['Subsurface Scale'].default_value=.00135
    a.inputs['Sheen Weight'].default_value=.017
    tex=a.texture('face.webp',-1840,480)
    # Neutralize the original baked eye inside the new socket only.
    attr=a.add('VertexColor',-1550,80)
    attr.layer_name='Zones'
    separate=a.add('SeparateColor',-1300,80)
    a.link(attr.outputs['Color'],separate.inputs[0])
    iris,oil,blush=separate.outputs[:3]
    mix=a.add('MixRGB',-1200,520)
    a.link(iris,mix.inputs[0])
    a.link(tex,mix.inputs[1])
    mix.inputs[2].default_value=(.75,.351,.233,1)
    base=mix.outputs[0]
    if ghost:
        base=a.ramp(base,[(.03,(.024,.012,.02)),(.75,(.49,.54,.42)),(.38,(.295,.312,.28))],-1010,700)
    base=a.modulate(base,a.attr('Pigment',-1050,320),'MULTIPLY',-690,510)
    tone=a.ramp(a.noise(119,-1490,-330),[(.18,(1.,.90,.84)),(.83,(.89,.94,.93))],-1010,-320)
    base=a.modulate(base,tone,'MULTIPLY',-485,490)
    # Pores and fine peach fuzz catch moving glints. A separate mottling
    # field breaks up the pigment at a much larger scale than skin relief.
    fleck=a.ramp(a.noise(542,-1480,-710),[(.59,(1.,1.,1.)),(.76,(.66,.45,.30))],-1040,-700)
    factor=a.add('MixRGB',-705,-100)
    factor.inputs[1].default_value=(1.,1.,1.,1.)
    a.link(blush,factor.inputs[0])
    a.link(fleck,factor.inputs[2])
    base=a.modulate(base,factor.outputs[0],'MULTIPLY',-255,500)
    a.color(base)
    r=a.add('MapRange',-445,73)
    r.inputs['To Min'].default_value=.52
    r.inputs['To Max'].default_value=.25
    a.link(oil,r.inputs['Value']);a.link(r.outputs[0],a.inputs['Roughness'])
    normal=a.add('NormalMap',-673,-1050,Strength=.42)
    a.link(a.texture('face-n.webp',-1300,-1100,True),normal.inputs['Color'])
    pores=a.noise(2330,-610,-666,1.6)
    b=a.add('Bump',-255,-220,Strength=.44,Distance=.000073)
    a.link(pores,b.inputs['Height']);a.link(normal.outputs[0],b.inputs['Normal'])
    a.link(b.outputs[0],a.inputs['Normal'])
    return a.mat

def complexion(head,p,ghost):
    x,y,z=p.T
    front=smooth(.025,.06,z)*fade(.063,.086,x)*fade(.079,.113,y-.781)
    ex=np.abs(x+.0014)-.034
    ey=y-.802
    u=x+.0028
    v=y-(.7352+3.1*u*u)
    lips=fade(.017,.028,u)*fade(.004,.010,v)*front
    cheek=fade(.009,.029,np.abs(u)-.040)*fade(.009,.030,y-.768)*front
    nose=fade(.007,.019,u)*fade(.015,.030,y-.780)*front
    zone=fade(.014,.021,ex)*fade(.006,.013,ey-.09*ex)*front
    oil=np.clip(.34*nose+.83*lips+.12*cheek,0,1)
    rest=head.data.attributes.new('Rest position','FLOAT_VECTOR','POINT')
    rest.data.foreach_set('vector',np.ascontiguousarray(p,'f').reshape(-1))
    set_color(head,'Zones',np.stack([zone,oil,np.clip(.16+.74*cheek+.63*nose,0,1)],1))
    if ghost:
        socket=np.hypot(ex/.025,ey/.019)
        m=fade(.44,1.62,socket)*front
        dark=fade(.41,.89,socket)*front
        pigment=(1.-m[:,None]*np.array([.63,.72,.68]))*(1.-dark[:,None]*.88)
        pigment*=1-lips[:,None]*[.69,.86,.84]
        # Trailing pigments follow the curvature of the malar plane.
        wander=.0015*np.sin(122*y+13*u)+.0007*np.sin(331*y)
        mascara=fade(.0006,.003,ex+.0036+wander)*fade(.016,.028,ey+.024)
        mascara+=fade(.0004,.002,ex-.0066+wander)*fade(.011,.021,ey+.016)
        pigment*=1-np.minimum(1,mascara*front)[:,None]*.73
        width=.0031+.0024*np.sin(342*y+4*u)
        drip=fade(.0018,.0059,u+.005-width)*fade(.011,.024,v+.016)*front
        drip+=.51*fade(.001,.005,u-.005+width*.72)*fade(.005,.017,v+.011)*front
        pigment*=1-np.minimum(drip,1.)[:,None]*[.38,.80,.85]
    else:
        pigment=np.ones_like(p)*[.97,.88,.84]
        pigment*=1.+(cheek*.9+nose*.4)[:,None]*[.04,-.12,-.16]
        pigment*=1.+lips[:,None]*[.02,-.08,-.08]
    # Self-occlusion where the neck turns away under the long lock.
    neck=fade(.031,.064,y-.657)*smooth(.039,.060,-x)*fade(.022,.048,z)
    pigment*=1.-neck[:,None]*[.86,.89,.91]
    set_color(head,'Pigment',pigment)
    head.data.materials.append(skin_shader(ghost))

def expressions(head,p,ghost):
    x,y,z=p.T
    u=x+.0028
    v=y-(.7352+3.1*u*u)
    front=smooth(.023,.057,z)*fade(.049,.083,x)
    cheek=fade(.006,.029,np.abs(u)-.042)*fade(.010,.036,y-.765)*front
    corner=smooth(.002,.029,abs(u))*fade(.022,.043,u)*fade(.005,.029,v)*front
    mouth=fade(.014,.029,u)*fade(.005,.023,v)*front
    chin=fade(.017,.064,u)*(1-smooth(-.0035,.002,v))*smooth(.677,.707,y)*front
    ex=np.abs(x+.0014)-.034
    ey=y-.802
    brow=fade(.009,.028,ex)*fade(.003,.018,ey-.021)*front
    fold=fade(.009,.021,ex)*fade(.001,.011,ey+.008)*front
    smile=p.copy()
    smile[:,0]+=u*(.108*corner+.027*cheek)
    smile[:,1]+=(.0052+.0009*np.sign(x))*corner+.003*cheek+.0008*mouth
    smile[:,2]+=.0014*cheek-.0012*corner
    jaw=p.copy()
    jaw[:,1]+=.0017*mouth-.0105*chin
    jaw[:,2]-=.0028*chin
    brows=p.copy()
    brows[:,1]+=.0045*brow*(1.+.21*np.sign(x))
    brows[:,2]+=.00065*brow
    sq=p.copy();sq[:,1]+=.0017*fold+.0013*cheek
    sq[:,2]+=fold*.0008
    shapes={'Smile':smile,'Brows':brows,'Jaw':jaw,'Squint':sq}
    if not ghost:
        for sign,name in ((-1,'L'),(1,'R')):
            blink=p.copy()
            patch=fade(.010,.021,ex)*fade(.005,.013,ey-.007)*front*(x*sign>0)
            blink[:,1]-=.0023*patch
            shapes['Blink.'+name]=blink
    animate(head,p,shapes,ghost)

class Relief:
    """A sampled depth map makes lids and the mouth follow the scan.
    Keep loose hair and the back of the head out of the projection."""
    def __init__(self,head,p):
        tris=np.empty((len(head.data.polygons),3),'i')
        head.data.polygons.foreach_get('vertices',tris.ravel())
        k=(p[:,1]>.68)&(p[:,1]<.86)&(p[:,2]>.035)&(p[:,2]<.105)&(abs(p[:,0])<.069)
        tree=BVHTree.FromPolygons(p.tolist(),tris[k[tris].all(1)].tolist(),all_triangles=True)
        self.height=np.empty((141,121))
        for j in range(141):
            for i in range(121):
                loc=tree.ray_cast(((i-60)*.001,(j+705)*.001,.127),(0,0,-1),.096)[0]
                self.height[j,i]=loc.z if loc else np.nan
        for row in self.height:
            keep=np.flatnonzero(np.isfinite(row))
            if len(keep):row[:]=np.interp(np.arange(121),keep,row[keep])
        self.height=np.nan_to_num(self.height,nan=.071)
    def __call__(self,x,y):
        u=np.clip(x*1000+60,0,119.999)
        v=np.clip(y*1000-705,0,139.999)
        i=u.astype(int);j=v.astype(int);a=u-i;b=v-j;f=self.height
        return (1-b)*(f[j,i]*(1-a)+a*f[j,i+1])+b*(f[j+1,i]*(1-a)+a*f[j+1,i+1])

def stack(x,y,z):
    return np.stack(np.broadcast_arrays(x,y,z),-1)

def eye_materials(ghost):
    stroma=Shader('Iris · radial fibres and crypts',roughness=.41)
    stroma.color(stroma.attr())
    moist=Shader('Aqueous · corneal film',roughness=.022,ior=1.376)
    moist.inputs['Transmission Weight'].default_value=1.
    lid=Shader('Lids · lash line and tear duct',roughness=.405)
    lid.color(lid.attr())
    lid.link(lid.attr('Coverage',-410,30),lid.inputs['Alpha'])
    lid.inputs['Subsurface Weight'].default_value=.14
    lid.inputs['Subsurface Scale'].default_value=.00077
    lash=Shader('Lashes',(.007,.004,.003),.47)
    brow=Shader('Brow filaments',(.041,.019,.009),.60)
    return stroma.mat,moist.mat,lid.mat,lash.mat,brow.mat

def eye_pigment(dx,dy,ghost):
    r=np.hypot(dx,dy)*.928
    a=np.arctan2(dy,dx)
    # Vary the fibres along their radial paths with two frequency bands.
    phase=a+.006*np.sin(5300*r+8*a)+.012*np.sin(1550*r+13*a)
    spoke=.12*np.sin(79*phase)+.086*np.cos(113*phase)+.15*np.cos(48*phase+.32)
    golden=np.exp(-((r-.0034)/.0010)**2)
    collarette=.21*np.cos(29*a-8*phase)*np.exp(-((r-.0032-.00032*np.sin(11*a))/.00027)**2)
    iris=stack(.106+.076*golden,.037+.043*golden,.013+.015*golden)
    iris*=(.97+spoke+collarette)[...,None]
    iris*=1.-.82*smooth(.00436,.00555,r)[...,None]
    iris*=1.-.96*fade(.0025,.00276,r)[...,None]
    limb=smooth(.00564,.00594,r)
    veins=(.5+.5*np.sin(3610*dy+2.*np.sin(980*dx)+5*np.cos(27*a)))**16
    edge=smooth(.008,.014,np.abs(dx))
    white=stack(.72-.19*edge,.638-.30*edge-.081*veins,.566-.23*edge-.068*veins)
    base=iris*(1.-limb[...,None])+white*limb[...,None]
    if ghost:
        base=base*.029+np.array([.003,.002,.002])
    return base

def tubes(paths,radii,sides=4):
    """Tapered filament tubes. Rings run in a stable local frame."""
    tangent=np.gradient(paths,axis=1)
    tangent/=np.maximum(np.linalg.norm(tangent,axis=-1,keepdims=True),1.e-10)
    normal=np.cross(tangent,[1.,0.,0.])
    normal/=np.maximum(np.linalg.norm(normal,axis=-1,keepdims=True),1.e-10)
    other=np.cross(tangent,normal)
    th=np.arange(sides)*(TAU/sides)
    vertices=paths[:,:,None,:]+radii[:,:,None,None]*(normal[:,:,None,:]*np.cos(th)[:,None]+other[:,:,None,:]*np.sin(th)[:,None])
    roots=np.arange(len(paths))[:,None,None]*paths.shape[1]*sides
    rows=np.arange(paths.shape[1]-1)[None,:,None]*sides
    i=np.arange(sides)[None,None,:];j=(i+1)%sides
    q=roots+rows
    faces=np.stack([q+i,q+j,q+j+sides,q+i+sides],-1)
    return vertices,faces.reshape(-1,4).tolist()

def orbital(head,depth,ghost,sign,mats):
    stroma,moist,lid,lash,brow=mats
    label='L' if sign==-1 else 'R'
    blink='Blink.'+label
    center=sign*.034-.0014
    cy=.80225+sign*.00018
    rng=np.random.default_rng(955+sign)
    def globe_z(x,y):
        ex=x-center;ey=y-cy
        return depth(x,y)+.00030+.00163*np.maximum(0.,1.-(ex/.0155)**2-(ey/.009)**2)
    # The pigmented eye and its refractive shell are different surfaces.
    # Eyelids slide over this whole patch through a full blink.
    u,v=np.meshgrid(np.linspace(-1,1,165),np.linspace(-1,1,78))
    x=center+sign*.0149*u
    arch=np.maximum(0,1-u*u)**.73
    y=cy+.00139*u+.00061+arch*(.00545*v+.00012)
    z=globe_z(x,y)
    dx=x-center+sign*.00051-.00052
    dy=y-cy-.00064
    pigment=eye_pigment(dx,dy,ghost)
    shade=.69-.32*smooth(.1,1.,v)-.23*smooth(.49,1.,abs(u))
    pigment*=shade[...,None]
    face=quads(*u.shape,flip=sign<0)
    for layer in range(2):
        mat=moist if layer else stroma
        prefix='Cornea' if layer else 'Iris and sclera'
        def generate(du,dv):
            # More movement near the pupil than at the canthi.
            weight=fade(.0054,.0143,dx)
            X=x+du*weight
            Y=y-dv*weight*fade(.0037,.006,dy)
            R=np.hypot(dx,dy)
            Z=globe_z(X,Y)
            if layer:Z+=.00025+.00075*fade(.0011,.0059,R)
            else:Z-=.00019*fade(.001,.005,R)
            return stack(X,Y,Z)
        basis=generate(0.,0.)
        obj=surface(prefix+'.'+label,basis,face,head,mat,None if layer else pigment)
        if layer:obj.visible_shadow=False
        animate(obj,basis,{'Glance':generate(.00250,0.),'LookDown':generate(0.,.00135)},ghost)

    def margin(t,upper,shut=0,sq=0):
        arch=np.maximum(0,1.-t*t)**.73
        # The lower lid moves up only a fraction of the upper-lid excursion.
        yn=cy+.00130*t-.00055
        top=yn+arch*(.00557+.00065*t)
        bottom=yn-arch*(.00339-.00057*t)
        shut_y=yn-arch*.00268
        if upper:return top+shut*(shut_y-.00018-top)-sq*.0015*arch
        return bottom+shut*(shut_y+.00015-bottom)+sq*.00132*arch

    for upper in (True,False):
        desc=('Upper' if upper else 'Lower')+'.'+label
        u,v=np.meshgrid(np.linspace(-1,1,84),np.linspace(0,1,19))
        def lid_coords(u,v,shut=0,sq=0):
            x=center+sign*.0149*u*(1.+.34*v)
            y0=margin(u,upper,shut,sq)
            y1=cy+(.0137 if upper else -.0107)+.0016*u
            y=y0+(y1-y0)*v
            shape=fade(.68,1.39,u)
            z=globe_z(x,y)+.00097+.00044*np.sin(math.pi*v)
            z-=.00022*np.exp(-((v-.46)/.117)**2)
            z+=.00082*shut*(1.-v) if upper else .00013*shut*(1.-v)
            # Carry the roll of the orbicularis up to the lash line.
            z=(z-depth(x,y))*fade(.33,.97,v)*shape+depth(x,y)-.00022*v
            return stack(x,y,z)
        tint=np.array([.72,.345,.235]) if not ghost else np.array([.013,.009,.013])
        ink=np.broadcast_to(tint,(*u.shape,3)).copy()
        ink*=(.79+.19*v)[...,None]
        if upper:
            ink*=1.-.29*np.exp(-((v-.46)/.071)**2)[...,None]
            ink*=1.-.972*fade(.055,.181,v)[...,None]
        else:
            ink*=1.-.43*fade(.0,.13,v)[...,None]
            ink+=np.array([.045,.028,.014])*np.exp(-((v-.085)/.045)**2)[...,None]
        if ghost:ink*=.64
        basis=lid_coords(u,v)
        ob=surface('Eyelid.'+desc,basis,quads(*u.shape,flip=(sign<0)==upper),head,lid,ink)
        # Feather only the lid-to-skin perimeter. Never fade away the
        # moving wetline as the lids wrap over and occlude the cornea.
        coverage=fade(.29 if upper else .23,.76,v)*fade(.89,1.01,u)
        set_color(ob,'Coverage',stack(coverage,coverage,coverage))
        ob.visible_shadow=False
        animate(ob,basis,{blink:lid_coords(u,v,1),'Lid tension':lid_coords(u,v,0,1)},ghost)

        # Independent curved upper and lower lashes. Root locations and
        # the surface normal change with the lid rather than floating.
        count=117 if upper else 58
        s=np.linspace(-.82,.98,count)[:,None]+rng.uniform(-.012,.012,(count,1))
        f=np.linspace(0,1,6)[None,:]
        length=(.0074 if upper else .0035)*rng.uniform(.72,1.16,(count,1))*(.93+.17*s-.24*s*s)
        curl=rng.uniform(.52,.94,(count,1))
        sweep=(s*.42+.22+rng.uniform(-.14,.14,(count,1)))*length
        radius=(.000087 if upper else .000046)*rng.uniform(.59,1.17,(count,1))*(1-.95*f)
        def lashes(shut=0,sq=0):
            anchor=lid_coords(s,s*0,shut,sq)
            x,y,z=np.moveaxis(anchor,-1,0)
            direction=(-.009-shut*.96+curl*f if upper else -.84-.13*f)
            points=stack(x+sign*f*sweep,y+length*f*direction,z+length*f*(.71-.24*f)-.00007)
            return tubes(points,radius)
        basis,faces=lashes()
        ob=surface('Lashes.'+desc,basis,faces,head,lash)
        animate(ob,basis,{blink:lashes(1)[0],'Lid tension':lashes(0,1)[0]},ghost)
    # Individual hairs break up the scanned brow silhouette.
    n=146
    t=rng.uniform(-1.,1.,(n,1))
    f=np.linspace(0.,1.,5)[None,:]
    r=rng.uniform(-.0024,.0026,(n,1))
    x=center+sign*(.018*t-.001+(.0031+.0017*t)*f)
    y=cy+.0209+.0014*t-.0038*t*t+r*(1-.4*t*t)+f*(.0014-.0019*t)+.00029*np.sin(np.pi*f)
    z=depth(x,y)+.00014+.00021*np.sin(f*np.pi)
    basis,faces=tubes(stack(x,y,z),rng.uniform(.000037,.000066,(n,1))*(1-.93*f))
    ob=surface('Brow.'+label,basis,faces,head,brow)
    weight=fade(.009,.028,abs(x+.0014)-.034)*fade(.003,.018,y-.823)
    animate(ob,basis,{'Brows':basis+stack(0,.0045*(1+.21*sign)*weight,.00065*weight)[:,:,None,:]},ghost)


def mouth(head,depth,ghost):
    """Animate the opening and teeth from the same seam as the lower jaw."""
    # u is distance along the lip from the centre in the original smile.
    # v runs from the lower lip (0) to the upper (1). The arch tapers at
    # lip corners, where the nasolabial fold begins to move with a smile.
    def opening(u,v,grin=0.,jaw=0.):
        x=u-.0028
        y=.7352+3.1*u*u
        corner=smooth(.002,.029,abs(u))*fade(.022,.043,u)
        corner_y=(.0052+.0009*np.sign(x))*corner+.0008*fade(.014,.029,u)
        arch=fade(.019,.026,u)*np.maximum(0.,1.-(u/.026)**2)**.57
        z=depth(x,y)
        X=x+grin*u*.108*corner
        Y=y+grin*corner_y+arch*((v-.5)*.00049+jaw*(v*.00895-.00708))
        Z=z+.00057-grin*.0012*corner-jaw*.00192*arch*(1.-v)
        return stack(X,Y,Z)
    u,v=np.meshgrid(np.linspace(-.025,.025,109),np.linspace(0,1,13))
    shade=Shader('Oral cavity · lip shadow',roughness=.63)
    shade.color(shade.attr())
    mul=.57+.45*np.cos(158*u)-.16*v
    gum=stack(.088*mul+.013,.009*mul+.002,.011*mul+.003)
    base=opening(u,v)
    obj=surface('Lip seam',base,quads(*u.shape),head,shade.mat,gum)
    animate(obj,base,{'Smile':opening(u,v,1.),'Jaw':opening(u,v,0.,1.)},ghost)
    if ghost:return
    tooth=Shader('Enamel',roughness=.34,ior=1.53)
    tooth.color(tooth.attr())
    tooth.inputs['Subsurface Weight'].default_value=.19
    tooth.inputs['Subsurface Scale'].default_value=.00084
    # The lip opening uncovers enamel progressively. The same keyframes
    # control the incisor reveal and the jaw, including partial openings.
    for frame,amp in ACT['Jaw']:
        opacity=tooth.inputs['Alpha']
        opacity.default_value=float(smooth(.09,.4,amp))
        opacity.keyframe_insert('default_value',frame=frame)
    # Central and lateral incisors, canine and premolar on each side.
    # Vary spacing and translucency toward the corners of the smile.
    a,b=np.meshgrid(np.linspace(-1.,1.,14),np.linspace(0.,1.,10))
    for side in (-1,1):
        pos=.00008
        for i,(width,length) in enumerate(((.00786,.652),(.00615,.585),(.0045,.64),(.0036,.47))):
            edge=(1.-a**4)
            t=pos+(a+1.)*.5*width
            u=side*t
            pos+=width+.000065
            slot=length*(.84+.16*edge)+.015*side
            v=.956-(1.-b)*slot
            def incisor(grin,jaw):
                p=opening(u,v,grin,jaw)
                p[...,2]+=.00013+jaw*(.00044+.00048*edge+.00018*np.sin(np.pi*b))
                return p
            base=incisor(0.,0.)
            shade=(.81+.19*edge)*(.93-.52*b**3)*(.99-.19*i)
            enamel=stack(.74*shade,.68*shade,.59*shade)
            name=('Central incisor','Lateral incisor','Canine','Premolar')[i]+('.L' if side<0 else '.R')
            obj=surface(name,base,quads(*a.shape,flip=side<0),head,tooth.mat,enamel)
            obj.visible_shadow=False
            animate(obj,base,{'Smile':incisor(1.,0.),'Jaw':incisor(0.,1.)},False)


def seam_repair(bm):
    """Extend the cut edge underneath the groom at cheek and neckline.

    The two surfaces were split along a hard classification boundary in
    the game scan. Keep the face UVs intact and turn the outermost row
    away from the camera so there is overlap under the silhouette.
    """
    for vertex in bm.verts:
        if not vertex.is_boundary:continue
        x,y,z=vertex.co
        if x>-.039 or x<-.071:continue
        if .753<y<.795 and .051<z<.080:
            weight=fade(.009,.021,y-.773)
            dx=weight*max(0.,x+.062)
            vertex.co.x-=dx
            vertex.co.z-=dx*.97
        elif .614<y<.706 and -.019<z<.024:
            weight=fade(.028,.049,y-.660)
            dx=weight*max(0.,x+.058)
            vertex.co.x-=dx
            vertex.co.z-=dx*.82
    bm.normal_update()

def setup(head,ghost=False):
    """Attach local secondary anatomy and the 361-frame facial take."""
    # Weld the archive's duplicate UV points while preserving UV corners.
    bm=bmesh.new()
    bm.from_mesh(head.data)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000011)
    # The face mask cut from the original scan includes a loose lock of
    # hair above her left temple. Do not project the new lids onto it.
    lock=[v for v in bm.verts if -.070<v.co.x<-.028 and .766<v.co.y<.865
          and v.co.z>.087+max(v.co.y-.814,0.)*.44]
    bmesh.ops.delete(bm,geom=lock,context='VERTS')
    seam_repair(bm)
    bm.to_mesh(head.data)
    bm.free()
    p=point_cloud(head)
    depth=Relief(head,p)
    complexion(head,p,ghost)
    expressions(head,p,ghost)
    mouth(head,depth,ghost)
    mats=eye_materials(ghost)
    for sign in (-1,1):orbital(head,depth,ghost,sign,mats)
    bpy.context.scene.frame_set(1)
