"""Exports the MetaHuman eyelash coverage maps."""
import unreal, os
OUT=os.environ["KRL_OUT"]+"/lash"; os.makedirs(OUT,exist_ok=True)
try:
    for n in("L_SlightCurl","L_Curl","S_Fine","S_Thin","S_Sparse","L_ThickCurl"):
        o=unreal.load_asset(f"/MetaHumanCharacter/Textures/Eyelashes/T_Eyelashes_{n}_Coverage"); t=unreal.AssetExportTask(); t.object=o; t.filename=f"{OUT}/{n}.png"; t.automated=True; t.prompt=False; t.replace_identical=True; t.exporter=unreal.TextureExporterPNG(); unreal.log(f"KRL| {n} {unreal.Exporter.run_asset_export_task(t)}")
finally: unreal.SystemLibrary.quit_editor()
