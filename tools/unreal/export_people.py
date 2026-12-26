"""Exports MetaHuman presets (mesh + 1K face textures) with the skin tones in skins.json (Indonesia's real mix).
env KRL_OUT, KRL_SHARD=i/n"""
import unreal, os, time, json, random, array
OUT=os.environ["KRL_OUT"]; I,N=map(int,os.environ.get("KRL_SHARD","0/1").split("/")); T=time.time()
L=lambda *a: unreal.log(f"KRL| {time.time()-T:.0f}s "+" ".join(str(x) for x in a))
B="/MetaHumanCharacter/Optional"
def ex(o,f,e,opt=None):
    os.makedirs(os.path.dirname(f),exist_ok=True)
    t=unreal.AssetExportTask(); t.object=o; t.filename=f; t.automated=True; t.prompt=False; t.replace_identical=True; t.exporter=e
    if opt: t.options=opt
    return unreal.Exporter.run_asset_export_task(t)
SKINS=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"skins.json")))
CAST=os.environ.get("KRL_CAST","").split()
N2=1024
U=unreal.GeometryScript_List.convert_array_to_uv_list([unreal.Vector2D((x+.5)/N2,(y+.5)/N2) for y in range(N2) for x in range(N2)])
def skin(c,f):
    """Preview textures have no file source, so read them through Geometry Script (linear RGB float32, top row first)."""
    def get(): return {k.name:v for k,v in dict(c.synthesized_face_textures).items()}["BASECOLOR"]
    get().set_editor_property("compression_settings",unreal.TextureCompressionSettings.TC_VECTOR_DISPLACEMENTMAP)
    al=unreal.GeometryScript_List.convert_color_list_to_array(unreal.GeometryScript_TextureUtils.sample_texture2d_at_uv_positions(U,get(),unreal.GeometryScriptSampleTextureOptions()))
    if len(al)!=N2*N2: raise RuntimeError("no skin texture")
    a=array.array("f")
    for q in al: a.extend((q.r,q.g,q.b))
    open(f,"wb").write(a.tobytes())
names=CAST or sorted("Grace Trey Bruce Etta Lorenzo Kelvin Lani Jorge Sook-ja Tuya Sunita Jelena Bo Aoi Ada Omari Walter Mateo Zuri Vivian Celeste Orlando Asha Dominic Cameron Victor Aera Mikel Isaiah".split())
sub=unreal.get_editor_subsystem(unreal.MetaHumanCharacterEditorSubsystem); at=unreal.AssetToolsHelpers.get_asset_tools()
fo=unreal.FbxExportOption(); fo.level_of_detail=False; fo.export_morph_targets=False
try:
  for k,n in enumerate(names):
    if k%N!=I: continue
    try:
        s=n.replace("-","")
        if unreal.EditorAssetLibrary.does_asset_exist(f"/Game/C/{s}"): unreal.EditorAssetLibrary.delete_asset(f"/Game/C/{s}")
        c=at.duplicate_asset(s,"/Game/C",unreal.load_asset(f"{B}/Presets/{n}"))
        if not sub.try_add_object_to_edit(c): L("noedit",n); continue
        tones=SKINS[n]; sk=c.skin_settings; sk.skin.u,sk.skin.v=tones[0]
        sub.commit_skin_settings(c,sk)
        if not os.path.exists(f"{OUT}/people/{s}/body.fbx"):
         p=unreal.MetaHumanGeometryExportParams(); p.project_path="/Game/Geo"; p.full_body_skeletal_mesh=True; p.head_skeletal_mesh=False; p.body_skeletal_mesh=False
         unreal.MetaHumanCharacterExportBlueprintLibrary.export_geometry(c,p)
        d=f"{OUT}/people/{s}"
        os.makedirs(d,exist_ok=True)
        ok=[os.path.exists(f"{d}/body.fbx") or ex(unreal.load_asset(f"/Game/Geo/{s}_FullBody"),f"{d}/body.fbx",unreal.SkeletalMeshExporterFBX(),fo)]
        for q,(u,v) in enumerate(tones):   # one texture per tone: tone0.f32, tone1.f32
            sk=c.skin_settings; sk.skin.u=u; sk.skin.v=v; sub.commit_skin_settings(c,sk); skin(c,f"{d}/tone{q}.f32")
        meta={"skin":[sk.skin.u,sk.skin.v],"bodyTex":sk.skin.body_texture_index,"body":{str(b.name):[b.target_measurement,b.min_measurement,b.max_measurement] for b in sub.get_body_constraints(c,False) if str(b.name) in("Masculine/Feminine","Fat","Muscularity","Height")}}
        json.dump(meta,open(f"{d}/meta.json","w"))
        sub.remove_object_to_edit(c); L(n,ok)
    except Exception as e: L("ERR",n,e)
  L("DONE")
finally: unreal.SystemLibrary.quit_editor()
