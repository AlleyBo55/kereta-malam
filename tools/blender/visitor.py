"""Bake the UE skin and cloth maps, facial and hair occlusion in Blender.
Called by tools/geo/visitor.py. This stage does not generate or edit meshes.
"""

import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
FACE = ROOT / ".work/ueqa/face"
PRESET, staged, target, groom = sys.argv[sys.argv.index("--") + 1 :]
root, output = Path(staged), Path(target)
TEXTURES = "Aera_NATIVE" if PRESET == "Aera" else PRESET
SIZE = 2048
bpy.ops.wm.read_factory_settings(use_empty=True)


def native_skin():
    # UE's synthesized BASECOLOR is linear, top row first. Encode in sRGB;
    # Three decodes the same colour space, with the original head UV set.
    source = FACE / f"{TEXTURES}_BASECOLOR.f32"
    rgb = np.fromfile(source, "f").reshape(1024, 1024, 3)[::-1]
    image = bpy.data.images.new(f"{PRESET} base colour", 1024, 1024, float_buffer=True)
    image.colorspace_settings.name = "Linear Rec.709"
    image.pixels.foreach_set(np.dstack([rgb, np.ones((1024, 1024), "f")]).ravel())
    image.update()
    scene = bpy.context.scene
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = 97
    image.save_render(str(output / "visitor-skin.webp"), scene=scene)


def native_detail():
    # Native tangent-space XY, the red cavity channel, iris and sclera.
    # These data maps are linear, except the eye swatches are stored in
    # their original sRGB and decoded only in the eye material.
    def channel(name):
        path = FACE / f"{TEXTURES}_{name}.f32"
        return np.fromfile(path, "f").reshape(1024, 1024, 3)[::-1]

    width = 2560 if PRESET == "Rani" else 1536
    image = bpy.data.images.new(f"{PRESET} micro detail", width, 1024, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    atlas = np.ones((1024, width, 4), "f")
    atlas[:, :1024, :2] = channel("NORMAL")[:, :, :2]
    atlas[:, :1024, 2] = channel("CAVITY")[:, :, 0]
    for i, name in enumerate(("T_Iris001_01_D", "T_EyeSclera_D")):
        tile = bpy.data.images.load(str(FACE / (name + ".png")))
        tile.colorspace_settings.name = "Non-Color"
        tile.scale(512, 512)
        raw = np.empty((512, 512, 4), "f")
        tile.pixels.foreach_get(raw.ravel())
        atlas[i * 512 : (i + 1) * 512, 1024:1536, :3] = raw[:, :, :3]
    if PRESET == "Rani":
        brow = bpy.data.images.load(str(FACE / "Eyebrows_M_SlightArch_CardsAtlas_Attribute.png"))
        brow.colorspace_settings.name = "Non-Color"
        brow.scale(1024, 1024)
        raw = np.empty((1024, 1024, 4), "f")
        brow.pixels.foreach_get(raw.ravel())
        atlas[:, 1536:, :3] = raw[:, :, :1]
    image.pixels.foreach_set(atlas.ravel())
    image.update()
    scene = bpy.context.scene
    scene.view_settings.view_transform = "Raw"
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.quality = 99
    image.save_render(str(output / "visitor-detail.webp"), scene=scene)


def weave_atlas():
    # Repack four local tileable Unreal cloth normal maps as one data atlas.
    # Each tile is sampled separately in the garment's tangent space.
    scene = bpy.context.scene
    scene.view_settings.view_transform = "Raw"
    image = bpy.data.images.new("Irregular fabric weave", 1024, 1024, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    atlas = np.ones((1024, 1024, 4), "f")
    for i, name in enumerate(
        ("crease_a_tileable_N", "memory_wrinkles_normal", "micro_knit_front_N", "micro_weave_denim_N")
    ):
        tile = bpy.data.images.load(str(ROOT / ".work/out/tex" / (name + ".png")))
        tile.colorspace_settings.name = "Non-Color"
        tile.scale(512, 512)
        raw = np.empty((512, 512, 4), "f")
        tile.pixels.foreach_get(raw.ravel())
        y, x = divmod(i, 2)
        atlas[y * 512 : y * 512 + 512, x * 512 : x * 512 + 512, :3] = raw[:, :, :3]
    image.pixels.foreach_set(atlas.ravel())
    image.update()
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.quality = 94
    image.save_render(str(output / "visitor-weave.webp"), scene=scene)


def face_ambient(v, tri, skin):
    # Local occlusion on the actual deformed features: nostril, lip crease,
    # underside of the jaw, nasal bridge, brow and the edges of the eyelids.
    bvh = BVHTree.FromPolygons(v.tolist(), tri.tolist(), all_triangles=True)
    normal = np.zeros_like(v)
    a, b, c = v[tri].transpose(1, 0, 2)
    cross = np.cross(b - a, c - a)
    for columns in tri.T:
        np.add.at(normal, columns, cross)
    normal /= np.maximum(1e-9, np.linalg.norm(normal, axis=1, keepdims=True))
    phase = np.arange(40) * math.pi * (math.sqrt(5) - 1)
    y = (np.arange(40) + 0.5) / 20 - 1
    r = np.sqrt(1 - y * y)
    rays = np.column_stack([r * np.cos(phase), y, r * np.sin(phase)])
    directions = [Vector(ray) for ray in rays]
    visibility = np.ones(len(v))
    for i in np.where(skin)[0]:
        start = Vector(v[i] + normal[i] * 0.00022)
        dots = rays @ normal[i]
        occlusion = 0
        for k in np.where(dots > 0.04)[0]:
            d = bvh.ray_cast(start, directions[k], 0.032)[3]
            if d is not None:
                occlusion += dots[k] * (1 - d / 0.032)
        visibility[i] = max(0.025, 1 - occlusion * 0.108)
    return visibility


def shade_hair(parts):
    # Sample the ceiling strip from each head vertex through the groom. The
    # eyelids and hairline receive soft, pose-specific directional occlusion.
    skin, tri = parts[0]
    layers = [
        BVHTree.FromPolygons(q[:, :3].tolist(), f.reshape(-1, 3).tolist(), all_triangles=True)
        for q, f in parts[2:]
    ]
    face = BVHTree.FromPolygons(skin[:, :3].tolist(), tri.reshape(-1, 3).tolist(), all_triangles=True)
    rays = [
        Vector((x, 1, z)).normalized()
        for x in (-0.94, -0.56, -0.19, 0.16, 0.51)
        for z in (0.32, 0.68, 1.09)
    ]
    for i in np.where(skin[:, 3] == 1)[0]:
        p = Vector(skin[i, :3])
        vis = 0.0
        for ray in rays:
            if face.ray_cast(p + ray * 0.00052, ray, 0.102)[3] is not None:
                continue
            hit = any(g.ray_cast(p, ray, 0.135)[3] is not None for g in layers)
            vis += 0.22 if hit else 1.0
        skin[i, 7] = vis / len(rays)


def coverage():
    # Both forms now use the same native groom, leaving all 2048² texels
    # available to preserve individual fibres along its silhouette.
    image = bpy.data.images.load(groom)
    image.colorspace_settings.name = "Non-Color"
    image.scale(SIZE, SIZE)
    pixels = np.empty(SIZE * SIZE * 4, "f")
    image.pixels.foreach_get(pixels)
    return np.packbits(pixels[::4] > 0.145, bitorder="little")


def body_maps():
    # Resolve the neutral body chart with the preset's matching UE skin tone.
    image = bpy.data.images.new("Body materials", 2048, 1024, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    atlas = np.ones((1024, 2048, 4), "f")

    def channel(name):
        return np.fromfile(FACE / f"{PRESET}_BODY_{name}.f32", "<f4").reshape(1024, 1024, 3)[::-1]

    tone = json.loads((FACE / f"{PRESET}_native.json").read_text())["tone"]
    tint = np.asarray(tone["body_bias"])
    gain = np.asarray(tone["body_gain"])
    shift = (channel("BASECOLOR") - [0.432, 0.413, 0.418]) * 5.9
    atlas[:, :1024, :3] = np.clip((tint + gain * shift) / 255, 0, 1)
    atlas[:, 1024:, :2] = channel("NORMAL")[:, :, :2]
    atlas[:, 1024:, 2] = channel("CAVITY")[:, :, 0]
    image.pixels.foreach_set(atlas.ravel())
    image.update()
    scene = bpy.context.scene
    scene.view_settings.view_transform = "Raw"
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.quality = 98
    image.save_render(str(output / "visitor-body.webp"), scene=scene)


native_skin()
native_detail()
weave_atlas()
body_maps()
(root / "coverage.bits").write_bytes(coverage().tobytes())
for name in ("guide", "ghost"):
    raw = np.load(root / f"{name}-raw.npz")
    parts = [(raw[f"arr_{i}"], raw[f"arr_{i + 1}"]) for i in range(0, len(raw.files), 2)]
    vertices, indices = parts[0]
    vertices[:, 4] = face_ambient(vertices[:, :3], indices.reshape(-1, 3), vertices[:, 3] == 1)
    shade_hair(parts)
    np.save(root / f"{name}-light.npy", vertices[:, [4, 7]])

    # Bake visibility through the actual sleeve and shorts edges. Include
    # the fingers in this test so the folded hand has occluded knuckles.
    raw = np.load(root / f"{name}-surfaces.npz")
    body = raw["limbs"][:, :3]
    cloth = raw["cloth"][:, :3]
    indices = raw["skinIndex"].reshape(-1, 3)
    clothIndices = raw["clothIndex"].reshape(-1, 3)
    shaded = np.vstack((body, cloth))
    test = np.vstack((indices, clothIndices + len(body)))
    ao = face_ambient(shaded, test, np.arange(len(shaded)) < len(body))
    bvh = BVHTree.FromPolygons(cloth.tolist(), clothIndices.tolist(), all_triangles=True)
    rays = [Vector((x, 1, z)).normalized() for x in (-0.65, -0.16, 0.44) for z in (-0.44, 0.21, 0.76)]
    for i in np.where((body[:, 1] > 0.55) & (body[:, 1] < 1.49))[0]:
        p = Vector(body[i, :])
        occlusion = sum(max(0.0, 1.0 - (bvh.ray_cast(p, ray, 0.165)[3] or 0.165) / 0.165) for ray in rays)
        ao[i] *= 1.0 - 0.87 * occlusion / len(rays)
    np.save(root / f"{name}-body-light.npy", ao[: len(body)])
