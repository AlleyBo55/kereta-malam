"""Exports the tailored MetaHuman clothing (meshes on the MetaHuman skeleton + stitch/wrinkle maps)."""
import unreal, os, time
OUT=os.environ["KRL_OUT"]+"/garments"; os.makedirs(OUT,exist_ok=True); T=time.time(); L=lambda *a: unreal.log(f"KRL| {time.time()-T:.0f}s "+" ".join(str(x) for x in a)); B="/MetaHumanCharacter/Optional/Clothing"
def ex(o,f,e,opt=None):
    t=unreal.AssetExportTask(); t.object=o; t.filename=f"{OUT}/{f}"; t.automated=True; t.prompt=False; t.replace_identical=True; t.exporter=e
    if opt: t.options=opt
    return unreal.Exporter.run_asset_export_task(t)
ar=unreal.AssetRegistryHelpers.get_asset_registry(); ar.scan_paths_synchronous([B],True); fo=unreal.FbxExportOption(); fo.level_of_detail=False; fo.export_morph_targets=False
try:
    for a in ar.get_assets_by_path(B,True):
        n,c=str(a.asset_name),str(a.asset_class_path.asset_name); p=str(a.package_path)
        try:
            if c=="SkeletalMesh" and ("Combined" in n or "SourceBodies" in p or "nc" in n): L(c,n,ex(a.get_asset(),n+".fbx",unreal.SkeletalMeshExporterFBX(),fo))
            elif c=="StaticMesh": q=p.split("/")[-2]+"_"+n; L(c,q,ex(a.get_asset(),q+".fbx",unreal.StaticMeshExporterFBX(),unreal.FbxExportOption()))
            elif c=="Texture2D" and any(k in n for k in("_Normal","_AO","_N","StitchMask","wrinkles","_normal","poplin","pilling","heather","linen","denim")) and "BodyMask" not in n: L(c,n,ex(a.get_asset(),n+".png",unreal.TextureExporterPNG()))
        except Exception as e: L("ERR",n,e)
    L("DONE")
finally: unreal.SystemLibrary.quit_editor()
