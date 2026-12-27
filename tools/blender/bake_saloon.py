"""Pack Poly Haven scalar and OpenGL maps for the carriage shader in linear space.

Blender -b -t 4 -P tools/blender/bake_saloon.py -- SOURCE public/a
SOURCE holds the original 1K JPG component downloads for Metal Plate 02
and Old Linoleum Flooring 01. See CREDITS.md. Requires cwebp on PATH.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
import sys

import bpy
import numpy as np


source, target = map(Path, sys.argv[sys.argv.index("--") + 1:])
size = 1024


def read(name, component):
    path = source / f"{name}_{component}_1k.jpg"
    image = bpy.data.images.load(str(path.resolve()))
    image.colorspace_settings.name = "Non-Color"
    assert tuple(image.size) == (size, size), path
    data = np.empty(size * size * 4, np.float32)
    image.pixels.foreach_get(data)
    bpy.data.images.remove(image)
    return data.reshape(size, size, 4)


def smooth(channel, count=2):
    for _ in range(count):
        for axis in (0, 1):
            channel = (.5 * channel + .25 * np.roll(channel, 1, axis)
                       + .25 * np.roll(channel, -1, axis))
    return channel


def pack(name, label, metal):
    normal = read(name, "nor_gl")
    rough = read(name, "rough")[:, :, 0]
    height = read(name, "disp")[:, :, 0]
    # Bias XY towards the middle of the range before compression. Store
    # relief in the alpha channel independently of the base surface colour.
    normal[:, :, :2] = .5 + (normal[:, :, :2] - .5) * (2.1 if metal else 4.6)
    if metal:
        oxide = 1 - read(name, "metal")[:, :, 0]
        normal[:, :, 2] = .52 + .64 * (rough - .66) + .50 * (oxide - .09)
        relief = .5 + 1.38 * (smooth(height) - .586)
    else:
        normal[:, :, 2] = .5 + 3.2 * (rough - .31)
        relief = .5 + 4.1 * (smooth(height) - .263)
    normal[:, :, 3] = np.round(np.clip(relief, .08, 1.) * 24) / 24
    data = np.clip(normal, 0, 1)
    save(label, data)
    # Compact shaders skip parallax. Average slopes in linear space and
    # discard relief before compression, avoiding a full-size decode on phones.
    small = data.reshape(size//2, 2, size//2, 2, 4).mean(axis=(1, 3))
    small[:, :, 3] = 1
    save(label + "_s", small)


def save(label, data):
    dest = target / f"saloon-{label}.webp"
    img = bpy.data.images.new(label, width=data.shape[1], height=data.shape[0], alpha=True, is_data=True)
    img.alpha_mode = "CHANNEL_PACKED"
    img.pixels.foreach_set(data.ravel())
    img.file_format = "PNG"
    with TemporaryDirectory() as tmp:
        png = str(Path(tmp) / "data.png")
        img.filepath_raw = png
        img.save()
        subprocess.run(["cwebp", "-quiet", "-q", "81", "-m", "6", "-sharp_yuv",
                        "-exact", png, "-o", str(dest)], check=True)
    bpy.data.images.remove(img)
    print(dest, dest.stat().st_size, "bytes")


pack("metal_plate_02", "metal", True)
pack("old_linoleum_flooring_01", "vinyl", False)
