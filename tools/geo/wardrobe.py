"""Bind Unreal's original MTD shirt and shorts to the posed MetaHuman.

Run from visitor.py after creating the rest, guide and ghost pose arrays.
For an independent fit, run python3.11 tools/geo/wardrobe.py .work/storyqa/aera
from the project root. Requires NumPy and a C++17 compiler.
"""

import argparse
import ctypes as ct
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile

import numpy as np

from fbxtree import parse
from denim import jeans
from drape import tailor


ROOT = Path(__file__).resolve().parents[2]
GARMENTS = ROOT / '.work/out/garments'
OUT = ROOT / '.work/uerig'
POSES = ('guide', 'ghost')
BODY_END = 30455
K = 84


def mesh(path):
    objects = parse(path)['Objects'].children
    shape = next(o for o in objects if o.name == 'Geometry').kv
    # Unreal FBX is Z up in centimetres. Convert once to the game's Y-up metres.
    points = shape['Vertices'].args[0].reshape(-1, 3)[:, [0, 2, 1]] * [.01, .01, -.01]
    faces = shape['PolygonVertexIndex'].args[0].reshape(-1, 3).copy()
    assert (faces[:, 2] < 0).all() and (faces[:, :2] >= 0).all()
    faces[:, 2] = ~faces[:, 2]
    if not np.isfinite(points).all() or faces.min() < 0 or faces.max() >= len(points):
        raise ValueError(f'Invalid control points or triangle indices in {path}')
    return shape, points, faces


def garment():
    shape, points, faces = mesh(GARMENTS / 'mtd_archetype_74B0976A_SM_Mesh.fbx')
    layer = shape['LayerElementUV'].kv
    by_corner = layer['UV'].args[0].reshape(-1, 2)[layer['UVIndex'].args[0]]
    uv = np.empty((len(points), 2))
    uv[faces.ravel()] = by_corner
    # The export already has separate control points at the panel boundaries.
    # If a future FBX changes its UV layout the old encoding cannot be reused.
    assert np.array_equal(uv[faces.ravel()], by_corner)
    assert (len(points), len(faces)) == (55364, 110680)
    # The original sections are seven shorts panels, then five top panels.
    # Their waistband and shirt tails overlap in space.
    material = np.where(np.arange(len(points)) < 20718, 6, 5)
    assert (np.ptp(material[faces], axis=1) == 0).all()
    return points, faces, uv, material


def normals(points, faces):
    result = np.zeros_like(points)
    a, b, c = points[faces].transpose(1, 0, 2)
    area = np.cross(b - a, c - a)
    for column in faces.T:
        np.add.at(result, column, area)
    return unit(result)


def unit(v):
    return v / np.maximum(1e-8, np.linalg.norm(v, axis=1, keepdims=True))


def neighbors(body, samples):
    """Find exact nearest anchors in small cells, expanding only at loose hems."""
    if len(body) < K:
        raise ValueError('The reference mesh has too few anchors for this garment')
    cell = .065
    buckets = np.floor(samples / cell).astype(int)
    cells, group = np.unique(buckets, axis=0, return_inverse=True)
    group = group.ravel()
    dist = np.empty((len(samples), K))
    idx = np.empty((len(samples), K), 'i4')
    for i, key in enumerate(cells):
        batch = np.flatnonzero(group == i)
        radius = .104
        while True:
            # If all kth distances lie within the halo, points outside the box
            # cannot affect the result for any member of this cell.
            near = np.abs(body - (key + .5) * cell) < radius + .5 * cell
            candidates = np.flatnonzero(near.all(axis=1))
            if len(candidates) >= K:
                delta = body[candidates][None, :, :] - samples[batch, None, :]
                d = np.einsum('ijk,ijk->ij', delta, delta)
                first = np.argpartition(d, K - 1, axis=1)[:, :K]
                rows = np.arange(len(batch))[:, None]
                chosen = first[rows, d[rows, first].argsort(axis=1)]
                distances = np.sqrt(d[rows, chosen])
                if distances.max() <= radius:
                    dist[batch] = distances
                    idx[batch] = candidates[chosen]
                    break
            radius *= 1.5
    return dist, idx


def fit(body, faces, rest, poses, points):
    # Both rest meshes retain the MetaHuman control-point order. Recover the
    # local rotation of each garment anchor from its neighborhood on the
    # posed body. The smooth weights preserve folds across moving shoulders.
    scale = rest[:, 1].max() / body[:, 1].max()
    reference = body * scale
    samples = points * scale
    valid = np.flatnonzero((reference[:, 1] > .56) & (reference[:, 1] < 1.587)
                           & (np.abs(reference[:, 0]) < .365))
    distances, local = neighbors(reference[valid], samples)
    normal = normals(reference, faces)
    result = {name: np.empty_like(samples) for name in poses}
    for start in range(0, len(samples), 4096):
        batch = slice(start, start + 4096)
        p = samples[batch]
        d = distances[batch]
        indices = valid[local[batch]]
        weights = (1 - (d / d[:, -1:]) ** 2) ** 2 * np.exp(-(d / .048) ** 2)
        weights /= np.maximum(1e-9, weights.sum(1, keepdims=True))

        def average(values):
            return np.einsum('ij,ijk->ik', weights, values)

        a = reference[indices]
        center = average(a)
        direction = unit(average(normal[indices]))
        a -= center[:, None, :]
        for name, pose in poses.items():
            b = pose[indices]
            target = average(b)
            b -= target[:, None, :]
            covariance = (b * weights[:, :, None]).transpose(0, 2, 1) @ a
            u, _, vt = np.linalg.svd(covariance)
            u[:, :, -1] *= np.linalg.det(u @ vt)[:, None]
            ease = .008 if name == 'ghost' else .0045
            offset = p - center + ease * direction
            result[name][batch] = target + np.einsum('ijk,ik->ij', u @ vt, offset)
    return result


def exposure(body):
    # Work in the archetype's bind pose so an arm crossing the shirt stays
    # visible. Keep overlap under the openings for oblique shots.
    x, y, _ = body.T
    arms = (abs(x) > .20) | ((abs(x) > .145) & (y > 1.187) & (y < 1.404))
    neck = (y > 1.382) & (abs(x) < .108)
    return (arms | (y < .808) | neck) & (np.arange(len(body)) < BODY_END)


def compile_ao(folder):
    library = Path(folder) / 'wardrobe.so'
    compiler = os.environ.get('CXX', 'c++')
    linkage = '-dynamiclib' if sys.platform == 'darwin' else '-shared'
    source = Path(__file__).with_name('wardrobe_ao.cpp')
    subprocess.run([compiler, '-std=c++17', '-O3', '-fPIC', '-pthread', linkage,
                    str(source), '-o', str(library)], check=True)
    trace = ct.CDLL(str(library)).calculate
    trace.argtypes = [ct.c_int, ct.c_int] + [ct.c_void_p] * 4 + [ct.c_int]
    trace.restype = None
    return trace


def occlusion(trace, points, faces, pose, body_faces, visible):
    head = (np.arange(len(pose)) >= BODY_END) & (pose[:, 1] > 1.42)
    skin = body_faces[(visible | head)[body_faces].all(axis=1)]
    # Use the same precision as the packed vertex stream when tracing.
    p = points.astype('f4').astype('f8')
    n = np.ascontiguousarray(normals(p, faces), 'f4')
    xyz = np.ascontiguousarray(np.vstack([p, pose]), 'f4')
    tri = np.ascontiguousarray(np.vstack([faces, skin + len(p)]), 'i4')
    ao = np.empty(len(p), 'f4')
    trace(len(p), len(tri), xyz.ctypes.data, n.ctypes.data, tri.ctypes.data, ao.ctypes.data, 24)
    # Denoise along connected panel edges only, preserving the seam shadows.
    current, adjacent = faces.ravel(), np.roll(faces, 1, axis=1).ravel()
    degree = np.maximum(1, np.bincount(current))
    for _ in range(2):
        ao = .59 * ao + .41 * np.bincount(current, ao[adjacent]) / degree
    return np.clip(.075 + .925 * ao, .395, 1)


def build(pose_dir, out):
    _, body, body_faces = mesh(GARMENTS / 'archetype_SkelMesh.fbx')
    points, faces, uv, material = garment()

    def read_pose(name):
        data = np.fromfile(pose_dir / f'{name}-pose.f32', '<f4').reshape(-1, 3)
        if data.shape != body.shape or not np.isfinite(data).all():
            raise ValueError(f'{name} does not match the MetaHuman reference')
        return data.astype('f8')

    poses = {name: read_pose(name) for name in POSES}
    visible = exposure(body)
    clothed = fit(body, body_faces, read_pose('rest'), poses, points)
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out) as tmp:
        trace = compile_ao(tmp)
        for name, pose in poses.items():
            dressed, triangles, pattern, ids, skin = tailor(
                name, clothed[name], faces, uv, material, pose, visible
            )
            if name == 'guide':
                dressed, triangles, pattern, ids, skin = jeans(
                    dressed, triangles, pattern, ids, pose, skin
                )
            if len(dressed) >= 65536 or triangles.max() >= len(dressed) or triangles.min() < 0:
                raise ValueError(f'{name} exceeds the wardrobe index range')
            ao = occlusion(trace, dressed, triangles, pose, body_faces, skin)
            vertices = np.column_stack([dressed, ids, pattern, ao]).astype('<f4')
            assert np.isfinite(vertices).all()
            data = struct.pack('<II', len(dressed), triangles.size) + vertices.tobytes()
            data += triangles.astype('<u4').tobytes()
            (Path(tmp) / f'{name}-clothes.bin').write_bytes(data)
            skin.astype('u1').tofile(Path(tmp) / f'{name}-mask.u8')
            print(name, len(dressed), 'garment vertices,', len(triangles), 'triangles')
        for pattern in ('*-clothes.bin', '*-mask.u8'):
            for staged in Path(tmp).glob(pattern):
                staged.replace(out / staged.name)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pose_dir', type=Path)
    parser.add_argument('--out', type=Path, default=OUT)
    args = parser.parse_args()
    build(args.pose_dir, args.out)
