"""Exports brows, lashes, facial hair, reference groom heads and fabric/skin textures."""
import unreal, os, time
OUT=os.environ["KRL_OUT"]; T=time.time()
L=lambda *a: unreal.log(f"KRL| {time.time()-T:.0f}s "+" ".join(str(x) for x in a))
B="/MetaHumanCharacter/Optional"
def ex(o,f,e,opt=None):
    os.makedirs(os.path.dirname(f"{OUT}/{f}"),exist_ok=True)
    t=unreal.AssetExportTask(); t.object=o; t.filename=f"{OUT}/{f}"; t.automated=True; t.prompt=False; t.replace_identical=True; t.exporter=e
    if opt: t.options=opt
    ok=unreal.Exporter.run_asset_export_task(t)
    if not ok: L("FAIL",f)
fo=unreal.FbxExportOption(); fo.level_of_detail=False; fo.export_morph_targets=False
for h in("MH_Groom_Head","SKM_Groom_Head_Legacy01","SKM_Groom_Head_Legacy02"): ex(unreal.load_asset(f"{B}/Grooms/GroomMesh/{h}"),f"heads/{h}.fbx",unreal.SkeletalMeshExporterFBX(),fo)
ar=unreal.AssetRegistryHelpers.get_asset_registry(); ar.scan_paths_synchronous([B],True)
W={"Eyebrows_M_Natural","Eyebrows_M_Thick","Eyebrows_M_Thin","Eyelashes_S_Fine","Eyelashes_L_SlightCurl","Mustache_S_Full","Goatee_M_Soulpatch"}
TX={"micro_knit_front_N","micro_weave_denim_N","micro_weave_denim_diffuse","micro_weave_plain_normal","memory_wrinkles_normal","crease_a_tileable_N"}
for a in ar.get_assets_by_path(B,True):
    n=str(a.asset_name); cls=str(a.asset_class_path.asset_name); par=str(a.package_path).split("/")[-1]
    if par in W and cls=="StaticMesh" and "Cards" in n and n[-4:] in("LOD0","LOD1","LOD2"): ex(a.get_asset(),f"hair/{n}.fbx",unreal.StaticMeshExporterFBX(),unreal.FbxExportOption())
    elif par in W and cls=="Texture2D" and("Atlas" in n or "baked" in n): ex(a.get_asset(),f"hair/{n}.png",unreal.TextureExporterPNG())
    elif n in TX: ex(a.get_asset(),f"tex/{n}.png",unreal.TextureExporterPNG())
    elif n in("T_Skin_V1_Body_BC","T_Skin_V2_Body_BC","T_Chr0011_Body_N"): ex(a.get_asset(),f"tex/{n}.png",unreal.TextureExporterPNG())
L("DONE")
