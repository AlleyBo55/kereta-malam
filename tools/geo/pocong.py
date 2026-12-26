"""Pack the supplied Pocong FBX and original PBR maps for Three.js.

Run python3.11 tools/geo/pocong.py from the project root. Requires NumPy, cwebp
and a C++17 compiler for the shared character occlusion baker.
"""

import io
import struct
import subprocess
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from fbxtree import parse
from wardrobe import compile_ao

BASE = Path(__file__).resolve().parents[2]
WORK = BASE / ".work/pocong-qa"
OUT = BASE / "public/a/pocong"


def unpack():
    with zipfile.ZipFile(BASE / "Pocong/Source/pocong-scary.zip") as z:
        with zipfile.ZipFile(io.BytesIO(z.read("source/pocong.zip"))) as source:
            (WORK / "pocong.fbx").write_bytes(source.read("pocong/pocong/pocong.fbx"))
        for source, name in [
            ("Baked_BaseColor.png", "shroud"),
            ("normal.png", "normal"),
            ("Pocong_The_Shrouded_Scream_0409224812_texture_roughness.png", "rough"),
        ]:
            (WORK / f"{name}.png").write_bytes(z.read(f"textures/{source}"))


def encode(args):
    name, q, size = args
    subprocess.run(
        [
            "cwebp",
            "-quiet",
            "-q",
            str(q),
            "-noalpha",
            "-sharp_yuv",
            "-resize",
            str(size),
            str(size),
            str(WORK / f"{name}.png"),
            "-o",
            str(OUT / f"{name}.webp"),
        ],
        check=True,
    )


def pack():
    # The FBX contains a single unsplit Mesh1.0 with object transform -90 deg
    # about X, and centimetre units cancelled by a scale of 100.
    s = parse(WORK / "pocong.fbx")
    [o] = [o for o in s["Objects"].children if o.name == "Geometry"]
    p = o.kv["Vertices"].args[0].reshape(-1, 3)[:, [0, 2, 1]] * [1.0, 1.0, -1.0]
    p[:, 1] -= p[:, 1].min()
    f = o.kv["PolygonVertexIndex"].args[0].copy().reshape(-1, 3)
    assert (f[:, 2] < 0).all() and (f[:, :2] >= 0).all()
    f[:, 2] = ~f[:, 2]
    layer = o.kv["LayerElementUV"].kv
    normals = o.kv["LayerElementNormal"].kv
    uv = layer["UV"].args[0].reshape(-1, 2)
    n = normals["Normals"].args[0].reshape(-1, 3)[:, [0, 2, 1]] * [1.0, 1.0, -1.0]
    corners = np.column_stack((f.ravel(), normals["NormalsIndex"].args[0], layer["UVIndex"].args[0]))
    unique, tri = np.unique(corners, axis=0, return_inverse=True)
    vp, vn, vt = unique.T
    pos = np.ascontiguousarray(p[vp], "f4")
    normal = np.ascontiguousarray(n[vn], "f4")
    faces = np.ascontiguousarray(tri.reshape(-1, 3), "i4")
    ao = np.empty(len(pos), "f4")
    trace = compile_ao(WORK)
    trace(len(pos), len(faces), pos.ctypes.data, normal.ctypes.data, faces.ctypes.data, ao.ctypes.data, 64)
    data = np.column_stack((pos * 16384, normal * 32767, uv[vt] * 32767, ao * 32767))
    assert len(pos) < 65536 and abs(data).max() < 32768
    print(len(pos), "vertices,", len(faces), "triangles, AO", ao.min(), ao.max())
    with (OUT / "figure.bin").open("wb") as out:
        out.write(struct.pack("<8sII", b"KRLPCG01", len(pos), faces.size))
        out.write(data.round().astype("<i2").tobytes())
        out.write(faces.astype("<u2").tobytes())


if __name__ == "__main__":
    WORK.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    unpack()
    with ThreadPoolExecutor(max_workers=3) as pool:
        results = pool.map(encode, [("shroud", 92, 2048), ("normal", 94, 2048), ("rough", 85, 1024)])
        pack()
        list(results)
