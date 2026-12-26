"""Extract the supplied Kyunti dress and its original corner UVs.

Run Blender in background mode with --python-exit-code 1 -P tools/blender/kyunti.py.
Then fit the extracted garment using tools/geo/kyunti.py. The original hair and body
were fused to the fabric, so the neckline and upper sleeves are intentionally open.
Coordinates match the game with +Y up, +Z forward and one unit per metre.
"""

import sys
import zipfile
from pathlib import Path

import bpy
import numpy as np

base = Path(__file__).resolve().parents[2]
root = base / ".work/kyunti-outfit"
sys.path.insert(0, str(base / "tools/geo"))
from fbxtree import parse


def source():
    root.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(base / "Rani/Source/hantu-kyunti.zip") as z:
        for f in z.namelist():
            if f.endswith((".fbx", ".png")):
                (root / ("source.fbx" if f.endswith(".fbx") else Path(f).name)).write_bytes(z.read(f))
    scene = parse(root / "source.fbx")
    o = next(o for o in scene["Objects"].children if o.name == "Geometry")
    p = o.kv["Vertices"].args[0].reshape(-1, 3).copy()
    f = o.kv["PolygonVertexIndex"].args[0].copy().reshape(-1, 3)
    assert np.all(f[:, 2] < 0) and np.all(f[:, :2] >= 0)
    f[:, 2] = -1 - f[:, 2]
    layer = o.kv["LayerElementUV"]
    uv = layer.kv["UV"].args[0].reshape(-1, 2)
    corner = layer.kv["UVIndex"].args[0].reshape(-1, 3)
    p *= 1.705 / p[:, 1].max()
    return p, f, uv[corner]


def components(p, faces):
    labels = np.arange(len(p))
    while True:
        prev = labels.copy()
        np.minimum.at(labels, faces, labels[faces].min(1)[:, None])
        labels = labels[labels]
        if np.array_equal(prev, labels):
            return labels[faces[:, 0]]


def garment(p, f, coord):
    # This FBX was fused as a single surface. Split at the actual pigment
    # changes for hair, then exploit the open cuff and hem to trim extremities.
    img = bpy.data.images.load(str(root / "texture_pbr_20250901.png"))
    img.colorspace_settings.name = "Non-Color"
    buf = np.empty((img.size[1], img.size[0], 4), dtype=np.float32)
    img.pixels.foreach_get(buf.ravel())
    u, v = np.clip((coord.mean(1) * img.size[:]).astype(int), 0, np.array(img.size[:]) - 1).T
    r = buf[v, u, 0] * 255
    x, y, z = p[f].mean(1).T
    a = abs(x)
    keep = (y > 0.124) & (y < 1.354)
    # Stop below the junction where the calves join the inverted inner hem.
    # Flood upward from the toes to preserve every dangling fabric thread.
    below = y < 0.436
    leg_islands = components(p, f[below])
    keep[below] &= ~np.isin(leg_islands, leg_islands[y[below] < 0.09])
    keep &= ~((y >= 0.436) & (y < 0.456) & (a < 0.126) & (abs(z + 0.014) < 0.082))
    # Fingers sit in the skirt's silhouette, but in front of the lateral gathers.
    keep &= ~((y > 0.66) & (y < 0.88) & (a > np.where(x < 0, 0.184, 0.201)) & (abs(z - 0.023) < 0.078))
    wrist = (a - np.where(x < 0, 0.217, 0.239)) ** 2 + (z - np.where(x < 0, 0.024, 0.001)) ** 2
    keep &= ~((y > 0.86) & (y < 0.996) & (wrist < 0.034**2))
    keep &= ~((y > 0.974) & (r < 46))
    keep &= ~((y > 0.884) & (a < 0.156) & (z < -0.084) & (r < 29))
    keep &= ~((y > 0.91) & (z < -0.137) & (a < 0.15))
    keep &= ~((y > 1.184) & (a > 0.194))
    keep &= ~((y > 1.02) & (a > 0.258))
    keep &= ~((y > 1.09) & (z < -0.135))
    keep &= ~((y > 1.285) & (z > 0.096))
    keep &= ~((y > 1.335) & (a < 0.068))
    faces = f[keep]
    # Discard tiny disconnected remnants of curls and nails.
    groups = components(p, faces)
    counts = np.bincount(groups)
    mask = groups == np.argmax(counts)
    ix, faces = np.unique(faces[mask], return_inverse=True)
    return p[ix], faces.reshape(-1, 3), coord[keep][mask]


def pack(p, f, coords):
    # Split only at genuine UV seams. Keep each surviving source triangle intact.
    pos = p.astype("f4")
    faces = f
    uv = coords.reshape(-1, 2).astype("f4")
    key = np.column_stack((faces.ravel(), uv.view("i4")))
    uniq, first, idx = np.unique(key, axis=0, return_index=True, return_inverse=True)
    print("Isolated", len(pos), "vertices,", len(uniq), "with UV seams,", len(faces), "faces")
    return pos[uniq[:, 0]], idx.reshape(-1, 3).astype("i4"), uv[first]


if __name__ == "__main__":
    p, f, uv = pack(*garment(*source()))
    np.savez(root / "garment.npz", p=p, f=f, uv=uv, mat=np.zeros(len(f), "i4"))
