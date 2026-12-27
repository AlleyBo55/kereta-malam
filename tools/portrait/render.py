"""Render a still or a set of proof frames without modifying the master."""
import bpy, sys
from pathlib import Path
def configure(width,samples):
    sc=bpy.context.scene
    prefs=bpy.context.preferences.addons['cycles'].preferences
    if sys.platform=='darwin':
        prefs.compute_device_type='METAL'
        prefs.get_devices()
        if any(d.type=='METAL' for d in prefs.devices):
            for device in prefs.devices:device.use=device.type=='METAL'
            sc.cycles.device='GPU'
    sc.cycles.samples=samples
    sc.render.resolution_x,sc.render.resolution_y=width,round(width*1.25)
    sc.render.resolution_percentage=100
    return sc
def render(width,samples,frame):
    sc=configure(width,samples)
    sc.frame_set(frame)
    short=sc.name.split()[-1]
    sc.render.filepath=str(Path(__file__).resolve().parents[2]/'.work/portrait'/f'{short}-{frame}.png')
    bpy.ops.render.render(write_still=True)
if __name__=='__main__':
    render(*map(int,sys.argv[sys.argv.index('--')+1:]))
