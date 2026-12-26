"""Lived-in skin: flushed cheeks, nose and ears, tired eyes, beard shadow, moles, pores and fine lines. skin.paint(object, id)"""
import bpy, os, re, json, zlib, numpy as np
D=os.path.dirname(os.path.abspath(__file__)); S=os.environ.get("KRL_S",D+"/../../.work"); CAST={p["id"]:p for p in json.load(open(D+"/cast.json"))}
OLD={"a04","c04","g01","e03"}
def paint(o,pid):
    rg=np.load(f"{S}/rig/{pid}.npz"); drop=float(re.search(r"drop (-?[\d.]+)",open(f"{S}/{os.environ.get('KRL_CAST_DIR','cast2')}/{pid}.log").read()).group(1)); H=rg["headrot"]; e=rg["eyes"]-[0,0,drop]; c0=e.mean(0); up,fw,sd=H@[0,0,1.],H@[0,-1.,0],H@[1.,0,0]; k=np.linalg.norm(e[0]-e[1])/.063
    me=o.data; n=len(me.vertices); co=np.empty(n*3,'f'); me.vertices.foreach_get("co",co); q=(co.reshape(-1,3)-c0)/k; u,f,s=q@up,q@fw,np.abs(q@sd); G=lambda *a: np.exp(-sum(((v-m)/w)**2 for v,m,w in a)); man=CAST[pid]["sex"]=="m"; near=(np.linalg.norm(q,axis=1)<.22)
    red=np.clip(.85*G((u,-.040,.013),(s,0,.014),(f,.025,.05))+.75*G((u,-.036,.020),(s,.042,.017),(f,0,.06))+.8*G((s,.078,.014),(u,-.02,.04),(f,-.085,.04))+.35*G((u,-.108,.012),(s,0,.016),(f,.0,.05)),0,1)*near
    eye=np.clip(G((u,-.0165,.0065),(s,.031,.015),(f,0,.04))+.7*G((u,.006,.007),(s,.033,.016),(f,0,.04)),0,1)*near
    beard=np.clip(G((u,-.056,.0065),(s,0,.022),(f,.01,.05))+np.clip((-.066-u)/.018,0,1)*np.clip((u+.150)/.02,0,1)*np.clip((f+.095)/.03,0,1)*(1-.9*G((u,-.071,.0075),(s,0,.024)))+.6*np.clip((s-.050)/.012,0,1)*np.clip((-.030-u)/.03,0,1)*np.clip((f+.085)/.02,0,1),0,1)*near*man
    tz=np.clip(G((u,-.022,.030),(s,0,.014),(f,.0,.06))+.7*G((u,.045,.020),(s,0,.040),(f,0,.05))+.5*G((u,-.036,.018),(s,.036,.016),(f,0,.05)),0,1)*near
    for nm,v in(("k_red",red),("k_eye",eye),("k_beard",beard),("k_pore",tz)): at=me.attributes.new(nm,'FLOAT','POINT'); at.data.foreach_set("value",v.astype('f'))
    sd_=zlib.crc32(pid.encode())%997; old=pid in OLD
    for m in me.materials:
        kind=m.name.split("_")[-1].split(".")[0]
        if kind not in("face","skin"): continue
        m["live"]=1; nt=m.node_tree; X=nt.nodes; L=nt.links; B=X["Principled BSDF"]; face=kind=="face"
        B.inputs["Subsurface Weight"].default_value=.6 if face else .4; B.inputs["Subsurface Radius"].default_value=(1,.32,.16); B.inputs["Subsurface Scale"].default_value=.0045
        tc=X.new("ShaderNodeTexCoord"); mp=X.new("ShaderNodeMapping"); mp.inputs["Location"].default_value=(sd_*.37,sd_*.11,0); L.new(tc.outputs["Object"],mp.inputs[0]); ob=mp.outputs[0]; src=[B.inputs["Base Color"].links[0].from_socket]
        def N(t,**kw):
            z=X.new(t); [z.inputs[a.replace("_"," ")].__setattr__("default_value",b) for a,b in kw.items() if a in z.inputs or a.replace("_"," ") in z.inputs]
            if "Vector" in z.inputs and t.startswith("ShaderNodeTex"): L.new(ob,z.inputs["Vector"])
            return z
        def M(op,a,b=0.,c=0.,cl=False):
            z=X.new("ShaderNodeMath"); z.operation=op; z.use_clamp=cl
            for i,v in enumerate((a,b,c)): (L.new(v,z.inputs[i]) if not isinstance(v,(int,float)) else z.inputs[i].__setattr__("default_value",v))
            return z.outputs[0]
        def R(x,a,b,c=0.,d=1.): z=X.new("ShaderNodeMapRange"); [z.inputs[i+1].__setattr__("default_value",v) for i,v in enumerate((a,b,c,d))]; L.new(x,z.inputs[0]); return z.outputs[0]
        def tint(fac,col):   # multiply the skin by a colour where fac says so
            z=X.new("ShaderNodeMix"); z.data_type='RGBA'; z.blend_type='MULTIPLY'; (L.new(fac,z.inputs[0]) if not isinstance(fac,(int,float)) else z.inputs[0].__setattr__("default_value",fac)); L.new(src[0],z.inputs[6]); z.inputs[7].default_value=(*col,1); z.clamp_result=False; src[0]=z.outputs[2]
        if CAST[pid].get("lift"): tint(1.,CAST[pid]["lift"])   # a lighter complexion than the scanned face
        A=lambda nm: (lambda z:(z.__setattr__("attribute_name",nm),z.outputs["Fac"])[1])(X.new("ShaderNodeAttribute"))
        blot=N("ShaderNodeTexNoise",Scale=46.,Detail=5.).outputs["Fac"]; big=N("ShaderNodeTexNoise",Scale=13.,Detail=3.).outputs["Fac"]; fine=N("ShaderNodeTexNoise",Scale=420.,Detail=4.).outputs["Fac"]; pv=N("ShaderNodeTexVoronoi",Scale=760.).outputs["Distance"]
        tint(R(blot,.52,.74),(.90,.74,.70)); tint(R(blot,.48,.28),(1.07,1.07,1.00)); tint(R(big,.5,.78),(.93,.88,.86)); tint(R(fine,.55,.8,0,.6),(.86,.80,.78))
        if face:
            tint(M('MULTIPLY',A("k_red"),R(blot,.25,.65,.45,1.)),(1.02,.70,.66)); tint(M('MULTIPLY',A("k_eye"),.75),(.76,.66,.70)); pore=M('MULTIPLY',R(pv,.30,.12),R(A("k_pore"),0,.8,.30,.95)); tint(pore,(.70,.58,.55))
            if man: st=N("ShaderNodeTexVoronoi",Scale=930.).outputs["Distance"]; tint(M('MULTIPLY',A("k_beard"),R(big,.3,.7,.5,.85)),(.74,.74,.78)); tint(M('MULTIPLY',R(st,.34,.20),M('MULTIPLY',A("k_beard"),.85)),(.34,.32,.33))
        sp=N("ShaderNodeTexVoronoi",Scale=34. if old else 20.); sz=N("ShaderNodeTexNoise",Scale=9.).outputs["Fac"]; tint(M('MULTIPLY',R(sp.outputs["Distance"],.075,.045),R(sz,.52,.60)),(.42,.28,.22)); tint(M('MULTIPLY',R(N("ShaderNodeTexVoronoi",Scale=72.).outputs["Distance"],.16,.05),R(sz,.44,.62,0,.45 if not old else .8)),(.66,.50,.42))
        ln=N("ShaderNodeTexVoronoi",Scale=330.); ln.feature='DISTANCE_TO_EDGE'; h=M('ADD',M('MULTIPLY',R(ln.outputs["Distance"],0,.10),.45),M('ADD',M('MULTIPLY',R(pv,.08,.34),1. if face else .4),M('MULTIPLY',fine,.55))); bu=X.new("ShaderNodeBump"); bu.inputs["Strength"].default_value=.60 if old else .48; bu.inputs["Distance"].default_value=.00055; L.new(h,bu.inputs["Height"])
        L.new(bu.outputs[0],B.inputs["Normal"]); L.new(src[0],B.inputs["Base Color"])
