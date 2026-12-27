"""Cycles performance proof. Subsample curves in memory for a quick motion review.
Always run this *after* loading the production .blend, without saving the proxy."""
import bpy,sys
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parent))
from render import configure
from mesh import WORK
start,end,width,samples,stride=map(int,sys.argv[sys.argv.index('--')+1:])
sc=configure(width,samples)
sc.render.use_persistent_data=True
sc.render.use_file_extension=True
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.compression=7
sc.cycles.use_adaptive_sampling=False
sc.cycles.max_bounces=4
sc.cycles.diffuse_bounces=1
sc.cycles.glossy_bounces=2
sc.cycles.denoising_prefilter='FAST'
sc.cycles.denoising_input_passes='RGB_ALBEDO_NORMAL'
if stride>1:
    for ob in sc.objects:
        if ob.type!='CURVES':continue
        data=ob.data
        n=len(data.curves)
        if n!=80000:continue
        indices=np.arange(n)
        data.remove_curves(indices=indices[indices%stride!=0].tolist())
        r=data.attributes['radius']
        values=np.empty(len(r.data),'f4')
        r.data.foreach_get('value',values)
        r.data.foreach_set('value',values*min(3.,stride**.55))
        print('Motion proof curves',len(data.curves))
sc.render.filepath=str(WORK/(sc.name.split()[-1]+'-frames')/'portrait-')
sc.frame_start=start
sc.frame_end=end
sc.render.use_overwrite=True
bpy.ops.render.render(animation=True)
