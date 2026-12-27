"""Inspect private portrait masters offline with the installed Blender MCP add-on.
Blender --background --factory-startup --disable-autoexec <portrait.blend> --python-exit-code 1 --python tools/portrait/projection.py
"""
import bpy
import importlib.util
import json
import numpy as np
from pathlib import Path

path = Path(bpy.utils.user_resource('SCRIPTS')) / 'addons' / 'addon.py'
spec = importlib.util.spec_from_file_location('blender_mcp_local', path)
addon = importlib.util.module_from_spec(spec)
spec.loader.exec_module(addon)
# Invoke the add-on's inspection commands in-process. No listener or registration.
inspect = addon.BlenderMCPServer()
scene = inspect.get_scene_info()
hair = next(obj for obj in bpy.context.scene.objects if obj.type == 'CURVES')
info = inspect.get_object_info(hair.name)
assert info['type'] == 'CURVES' and info['visible'] and info['materials']
assert scene['object_count'] > 10 and len(hair.data.curves) == 80_000
points = np.empty((len(hair.data.points), 3), np.float32)
hair.data.position_data.foreach_get('vector', points.ravel())
assert np.isfinite(points).all()
# Crown width, excluding flyaways, in the pre-rig space of the groom.
roots = points[::hair['points_per_curve']]
bounds = np.percentile(roots, [1,99], axis=0)
print('PROJECTION', json.dumps(dict(blender=bpy.app.version_string, addon=addon.bl_info['version'],
    scene=scene['name'], objects=scene['object_count'], material=info['materials'],
    bundles=hair['bundle_count'], roots=len(roots), root_min=bounds[0].round(4).tolist(),
    root_max=bounds[1].round(4).tolist(), width_m=round(float(bounds[1,0]-bounds[0,0]),4))))
