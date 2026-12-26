"""Exports hair cards, clothing meshes and body textures as FBX/PNG."""
import unreal, os, time
OUT=os.environ["KRL_OUT"]; T=time.time()
L=lambda *a: unreal.log(f"KRL| {time.time()-T:.0f}s "+" ".join(str(x) for x in a))
B="/MetaHumanCharacter/Optional"
HAIR=("Hair_S_Casual","Hair_S_Clean","Hair_S_SideSweptFringe","Hair_S_BrushCut","Hair_S_Messy","Hair_S_RecedeMessy","Hair_L_Straight","Hair_M_BobStraight","Hair_S_LowPonytail","Hair_M_Layered","Hair_S_Updo")
def ex(o,f,e,opt=None):
    os.makedirs(os.path.dirname(f"{OUT}/{f}"),exist_ok=True)
    t=unreal.AssetExportTask(); t.object=o; t.filename=f"{OUT}/{f}"; t.automated=True; t.prompt=False; t.replace_identical=True; t.exporter=e
    if opt: t.options=opt
    return unreal.Exporter.run_asset_export_task(t)
ar=unreal.AssetRegistryHelpers.get_asset_registry(); ar.scan_paths_synchronous([B],True)
def each(path):
    for a in ar.get_assets_by_path(path,True): yield str(a.asset_name),str(a.asset_class_path.asset_name),a
n=0
for h in HAIR:
    fs=list(each(f"{B}/Grooms/GroomAssets/Hair/{h}"))
    if not fs: L("missing",h)
    for name,cls,a in fs:
        if cls=="StaticMesh" and "Cards" in name and name[-4:] in ("LOD1","LOD2","LOD3"): ok=ex(a.get_asset(),f"hair/{name}.fbx",unreal.StaticMeshExporterFBX(),unreal.FbxExportOption())
        elif cls=="Texture2D" and ("Atlas" in name or "baked" in name): ok=ex(a.get_asset(),f"hair/{name}.png",unreal.TextureExporterPNG())
        else: continue
        n+=1
        if not ok: L("FAIL",name)
L("hair files",n)
for name,cls,a in each(f"{B}/BodyTextures"): L("bt",name,a.package_path)
for name,cls,a in each(f"{B}/Clothing"):
    if cls in("StaticMesh","SkeletalMesh","Texture2D"):
        o=a.get_asset(); x=""
        if cls=="StaticMesh": x=(o.get_num_triangles(0),o.get_bounding_box().max.to_tuple())
        L("cl",cls,name,x)
L("DONE")
