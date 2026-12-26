"""Read the native UE FBX control points, pose the Aera skeleton and preserve UV seams.

Use python3.11 tools/geo/visitor.py in the project root to bind both poses.
Inputs are the UE Aera body, the selected face (default Rani), grooms, face
and body maps and MTD outfit under .work/{ueqa,out}. Use --stage DIR and
--output DIR/visitor.bin to isolate a bake, including its sibling WebP files.
Requires NumPy, a C++17 compiler and Blender (BLENDER env override).
The fitting runs on FBX data. Blender handles only surface shading.
"""

import argparse
import math
import os
import struct
import subprocess
from pathlib import Path

import numpy as np
from fbxtree import parse
from wardrobe import build as fit_wardrobe

ROOT = Path(__file__).resolve().parents[2]
os.chdir(ROOT)
# The 1-based preset indices are stored in the hair cards and decoded by
# src/shadow-presence.js. Append entries to preserve existing binary bakes.
GROOMS = {
    "Aera": "Hair_L_Straight",
    "Ada": "Hair_S_UpdoBraids",
    "Celeste": "Hair_L_StraightBangs",
    "Sunita": "Hair_S_Updo",
    "Tuya": "Hair_M_BobMessy",
    "Vivian": "Hair_M_BobStraight",
    "Aoi": "Hair_M_BobBangs",
    "Sookja": "Hair_S_Updo",
    "Rani": "Hair_L_Straight",
}
F = parse(".work/ueqa/metahumans/VisitorAera_FullBody.fbx")
O = F["Objects"].children
bind = next(o for o in O if o.name == "Pose")
body = next(o for o in O if o.name == "Geometry")
models = {o.args[0]: o.args[1] for o in O if o.name == "Model"}
parent = {
    models[a]: models[b]
    for _, a, b, *_ in [c.args for c in F["Connections"].children]
    if a in models and b in models and models[a] != models[b]
}
joints = {
    models[c.kv["Node"].args[0]]: c.kv["Matrix"].args[0][12:15] / 100
    for c in bind.children
    if c.name == "PoseNode" and c.kv["Node"].args[0] in models
}
rest = body.kv["Vertices"].args[0].reshape(-1, 3) / 100.0


def save(v, name):
    (v[:, [0, 2, 1]] * [1.0, 1.0, -1.0]).astype("<f4").tofile(root / f"{name}-pose.f32")


def unit(a):
    return a / np.linalg.norm(a)


def rotation(axis, angle):
    x, y, z = unit(axis)
    m = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + math.sin(angle) * m + (1 - math.cos(angle)) * (m @ m)


def rotate(name, r):
    t = np.eye(4)
    t[:3, :3] = r
    p = joint(name)
    t[:3, 3] = p - r @ p
    for k in joints:
        a = k
        while a:
            if a == name:
                moves[k] = t @ moves[k]
                break
            a = parent.get(a)


def aim(parent, child, vec):
    a = unit(joint(child) - joint(parent))
    b = unit(vec)
    rot = np.cross(a, b)
    rotate(parent, rotation(rot, math.atan2(np.linalg.norm(rot), a @ b)))


def joint(name):
    return moves[name][:3, :3] @ joints[name] + moves[name][:3, 3]


def reach(side, target, pole):
    upper, fore, hand = [prefix + "_" + side for prefix in ("upperarm", "lowerarm", "hand")]
    shoulder = joint(upper)
    a = np.linalg.norm(joint(fore) - shoulder)
    b = np.linalg.norm(joint(hand) - joint(fore))
    delta = target - shoulder
    length = min(np.linalg.norm(delta), (a + b) * 0.994)
    delta = unit(delta)
    offset = (a * a - b * b + length * length) / (2 * length)
    bend = unit(pole - delta * np.dot(pole, delta))
    aim(upper, fore, delta * offset + bend * math.sqrt(max(0, a * a - offset * offset)))
    aim(fore, hand, shoulder + delta * length - joint(fore))


def frame(forward, normal):
    forward = unit(forward)
    normal = unit(normal - forward * np.dot(normal, forward))
    return np.column_stack((forward, normal, np.cross(forward, normal)))


def pose_hand(side, forward, normal, angles):
    point = lambda n: joint(n + "_" + side)
    finger = point("middle_01") - point("hand")
    across = point("pinky_01") - point("index_01")
    palm = np.cross(finger, across)
    if palm.dot(point("thumb_03") - point("index_01")) < 0:
        palm = -palm
    target = frame(forward, normal)
    rotate("hand_" + side, target @ frame(finger, palm).T)
    for name, degrees in zip(("index", "middle", "ring", "pinky"), angles):
        for i, factor in enumerate((0.86, 1.25, 0.72), 1):
            rotate(f"{name}_0{i}_{side}", rotation(target[:, 2], math.radians(degrees * factor)))


def forearm_twist(points):
    # Aera’s hand turns palm up. Transport that roll along the radius and
    # ulna. A direct linear blend of opposing hand and elbow transforms
    # otherwise pinches the coupled wrist weights at the joint.
    wrist = joint("hand_l")
    axis = unit(wrist - joint("lowerarm_l"))
    rel = moves["hand_l"][:3, :3] @ moves["lowerarm_l"][:3, :3].T
    sine = axis @ np.array([rel[2, 1] - rel[1, 2], rel[0, 2] - rel[2, 0], rel[1, 0] - rel[0, 1]])
    cosine = np.trace(rel) - axis @ rel @ axis
    delta = points - wrist
    length = delta @ axis
    angle = math.atan2(sine, cosine) * smooth(length, -0.232, -0.012)[:, None]
    spine = length[:, None] * axis
    radial = delta - spine
    return wrist + spine + radial * np.cos(angle) + np.cross(axis, radial) * np.sin(angle)


def pose(guide):
    for side, sign in [("l", 1), ("r", -1)]:
        if guide and sign == 1:
            # Extend from a low elbow. A relaxed open palm presents the
            # way to car four, with a little more curl on each outer digit.
            reach(side, (0.484, 0.114, 1.155), (0.10, -0.24, -1))
            pose_hand(side, (0.89, 0.39, 0.115), (0.18, -0.42, 1.0), (4, 6, 8, 11))
        else:
            # Leave space between the hands and the fabric. The wrist and
            # fingertips hang naturally below each shoulder.
            reach(side, (sign * 0.237, -0.064, 0.873), (0.22 * sign, 1, 0))
            pose_hand(side, (-0.018 * sign, -0.094, -1), (-sign, 0.19, 0.03), (6, 10, 13, 19))

    out = np.zeros_like(rest)
    total = np.zeros(len(rest))
    for c in O:
        if c.name != "Deformer" or c.args[2] != "Cluster":
            continue
        k = c.args[1].replace("DefaultSkin_", "")
        i = c.kv["Indexes"].args[0]
        w = c.kv["Weights"].args[0]
        r = moves[k]
        points = rest[i] @ r[:3, :3].T + r[:3, 3]
        if guide and k in ("lowerarm_twist_01_l", "lowerarm_twist_02_l"):
            points = forearm_twist(points)
        out[i] += w[:, None] * points
        total[i] += w
    out[total == 0] = rest[total == 0]
    out /= np.where(total == 0, 1, total)[:, None]
    return out


def mesh(path):
    mesh = next(
        o
        for o in parse(path)["Objects"].children
        if o.name == "Geometry" and not o.args[1].startswith("UCX_") and "PolygonVertexIndex" in o.kv
    )
    v = mesh.kv["Vertices"].args[0].reshape(-1, 3)[:, [0, 2, 1]] * [0.01, 0.01, -0.01]
    i = mesh.kv["PolygonVertexIndex"].args[0].copy().reshape(-1, 3)
    assert (i[:, 2] < 0).all()
    i[:, 2] = -1 - i[:, 2]
    layer = next(node for node in mesh.children if node.name == "LayerElementUV")
    uvs = layer.kv["UV"].args[0].reshape(-1, 2)
    corners = layer.kv["UVIndex"].args[0].reshape(-1, 3)
    uv = np.zeros((len(v), 2))
    uv[i.ravel()] = uvs[corners.ravel()]
    return v, i, uv, uvs, corners


def smooth(x, start, end):
    t = np.clip((x - start) / (end - start), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def likeness(v, tri, name):
    # The presets have different heights, neck lengths, eye spacing
    # and jaw depths. Register the sockets and upper dental arch first. Both
    # expressions then use the same neutral face on the original Aera body.
    if name == "Aera":
        return
    eyes = slice(45884, 46608)
    teeth = slice(42432, 45460)
    atlas = v.copy()
    origin = atlas[eyes].mean(0)
    bite = atlas[teeth].mean(0)
    jaw = smooth(atlas[:, 1:2], origin[1] - 0.012, bite[1])
    head = smooth(atlas[:, 1:2], 1.49, 1.55)
    head[:30455] = 0
    model, topology, *_ = mesh(ROOT / f".work/ueqa/metahumans/Visitor{name}_FullBody.fbx")
    if not np.array_equal(topology, tri):
        raise ValueError(f"{name} uses a different MetaHuman topology")
    pivot = model[eyes].mean(0)
    scale = atlas[eyes, 0].std() / model[eyes, 0].std()
    other = (model - pivot) * scale + origin
    other += (bite - other[teeth].mean(0)) * jaw
    v += head * (other - atlas)


def sculpt(v, uv, skin, teeth, eyes, lashes, guide):
    # The full-body exports have a neutral expression. The outer mouth seam
    # separates the two lip loops in the head UV chart. Move both layers of
    # each lip, the cheek, chin, jaw and real two rows of teeth separately.
    x, y, z = v.T
    ax = np.abs(x)
    upper = np.where(uv[:, 1] < 0.75, uv[:, 1] > 0.414, y > 1.597)
    corner = smooth(ax, 0.002, 0.030)
    mouth = np.exp(-(((y - 1.596) / 0.022) ** 2)) * smooth(ax, 0.064, 0.027) * smooth(z, 0.079, 0.118)
    smile = mouth * skin
    lip = smooth(ax, 0.029, 0.007) * np.exp(-(((y - 1.596) / 0.014) ** 2)) * smile
    jaw = (1 - smooth(y, 1.581, 1.597)) * smooth(y, 1.50, 1.56) * smooth(z, -0.004, 0.113)
    jaw *= skin & ~upper
    if guide:
        # Relax the jaw; leave a little space between the lips and raise the
        # outer corners. A slight cheek raise narrows the lower eyelid line.
        y += 0.0111 * corner * smile + 0.0037 * lip * upper - 0.00064 * lip * (~upper)
        x += np.sign(x) * 0.0051 * smile * smooth(ax, 0.0, 0.025)
        z -= 0.0028 * smile * corner
    else:
        y += 0.0147 * corner * smile + 0.006 * lip * upper - 0.0019 * lip * (~upper) - 0.0017 * jaw
        x += np.sign(x) * 0.008 * smile * smooth(ax, 0.0, 0.025)
        z -= 0.005 * smile * corner + 0.002 * lip
    cheek = np.exp(-(((ax - 0.037) / 0.018) ** 2) - ((y - 1.637) / 0.025) ** 2) * smooth(z, 0.080, 0.118)
    z += 0.0029 * cheek * skin
    y += (0.0031 if guide else 0.0021) * cheek * skin
    upper_teeth = teeth & (uv[:, 1] > 0.76)
    y[upper_teeth] += 0.0008
    y[teeth & ~upper_teeth] -= 0.002
    x[teeth] *= 1.07 if guide else 1.14
    z[teeth] += 0.0012
    # Gently separate the eyelid rims. The globes and their original UVs
    # remain independent, so a side angle reveals the cornea.
    lid = np.exp(-(((ax - 0.032) / 0.015) ** 4) - ((y - 1.663) / 0.010) ** 2) * smooth(z, 0.096, 0.119)
    lid *= skin | lashes
    y += (-0.0006 if guide else 0.0014) * lid * np.tanh((y - 1.663) * 770)
    y -= 0.00028 * lid * guide
    y += 0.00083 * guide * lid * smooth(ax, 0.020, 0.044)
    y += 0.00091 * lid * guide * (1.0 - smooth(y, 1.658, 1.664))
    # Keep a soft taper through the jawline while the cheeks lift.
    jawline = smooth(y, 1.635, 1.567) * smooth(y, 1.519, 1.558) * smooth(z, 0.005, 0.089)
    x *= 1 - (0.097 if guide else 0.086) * jawline * skin
    z += (0.00165 if guide else 0.0004) * lid
    if guide:
        # Let the upper lids catch light. Only the outer corners lift.
        outer = smooth(ax, 0.033, 0.049) * np.exp(-(((y - 1.663) / 0.014) ** 2))
        y += 0.00165 * outer * (skin | lashes) * smooth(z, 0.085, 0.115)
    nose = np.exp(-(((y - 1.621) / 0.017) ** 2)) * smooth(z, 0.108, 0.144)
    x *= 1.0 - 0.11 * nose * skin
    # Slight softening above the chin and a rounder lower lip.
    chin = smooth(y, 1.58, 1.54) * smooth(y, 1.495, 1.528) * smooth(z, 0.03, 0.083)
    y += 0.0037 * chin * skin
    z += 0.0013 * lip
    z[eyes] += 0.00022
    use = skin | teeth | eyes | lashes
    v[use] = (v[use] - [0.00049, 1.66542, 0.1139]) * [1.045, 1.027, 1.06]
    v[use] += [0.0023, 1.621, 0.092] if guide else [0, 1.653, 0.099]
    if guide:
        # Retain the exact skeletal pose along the exposed clavicle seam.
        # Fade in facial adjustments only above the shirt neckline.
        posed = np.fromfile(root / "guide-pose.f32", "<f4").reshape(-1, 3)
        native = posed[skin]
        # The FBX has separate weights on either side of the neck seam.
        # Snap the paired positions before quantisation to avoid pinholes.
        body = posed[:30455]
        body = body[body[:, 1] > 1.368]
        for i in np.flatnonzero(native[:, 1] < 1.43):
            gap = np.sum((body - native[i]) ** 2, axis=1)
            j = gap.argmin()
            if gap[j] < 0.00085**2:
                native[i] = body[j]
        blend = smooth(native[:, 1:2], 1.448, 1.535)
        v[skin] = native * (1 - blend) + v[skin] * blend
    else:
        lower = smooth(v[:, 1], 1.533, 1.468) * skin
        v[:, 1] -= 0.050 * lower
        v[:, 0] *= 1 - 0.09 * lower
        v[:, 0] *= 1 - 0.17 * smooth(v[:, 1], 1.536, 1.499) * skin


def brows(guide, v, tri):
    arch = "SlightArch" if args.face == "Rani" else "Natural"
    xyz, triangles, uv, _, _ = mesh(ROOT / f".work/ueqa/face/Eyebrows_M_{arch}_CardsMesh_Group0_LOD1.fbx")
    atlas = v[tri]
    atlas = atlas[(atlas[:, :, 2].min(1) > 0.03) & (atlas[:, :, 1].min(1) > 1.59)]
    a, b, c = atlas.transpose(1, 0, 2)
    u = b - a
    w = c - a
    d = u[:, 0] * w[:, 1] - u[:, 1] * w[:, 0]
    d[abs(d) < 1e-10] = 1e-10
    for p in xyz:
        x = p[0] * 0.94 + (0.0023 if guide else 0)
        y = (p[1] - 1.5085) * 0.69 + (1.637 if guide else 1.671)
        dx, dy = x - a[:, 0], y - a[:, 1]
        s, t = (dx * w[:, 1] - dy * w[:, 0]) / d, (u[:, 0] * dy - u[:, 1] * dx) / d
        valid = (s >= 0) & (t >= 0) & (s + t <= 1.0)
        z = (a[:, 2] + u[:, 2] * s + w[:, 2] * t)[valid]
        p[:] = x, y, (z.max() if len(z) else 0.10) + 0.0021 + 0.00045 * math.cos(p[2] * 800)
    return np.column_stack(
        [xyz, np.full(len(xyz), 10), np.ones(len(xyz)), uv, np.zeros(len(xyz))]
    ), triangles.ravel()


def anatomy(guide):
    v, tri, uv, _, _ = mesh(ROOT / ".work/ueqa/metahumans/VisitorAera_FullBody.fbx")
    likeness(v, tri, args.face)
    ids = np.arange(len(v))
    v[30455:] += [0.0005, 0.030, 0.021]
    skin = (ids >= 30455) & (ids < 42432)
    if not guide:
        skin &= (v[:, 1] > 1.485) & ((abs(v[:, 0]) < 0.074) | (v[:, 1] > 1.562))
    teeth = (ids >= 42432) & (ids < 45460)
    eyes = (ids >= 45884) & (ids < 46608)
    lashes = ids >= 46938
    head = skin | teeth | eyes | lashes
    sculpt(v, uv, skin, teeth, eyes, lashes, guide)

    tri = tri[head[tri].all(axis=1)]
    used, indices = np.unique(tri.ravel(), return_inverse=True)
    albedo = np.zeros_like(v)
    albedo[head, :2] = uv[head]
    brow = brows(guide, v, tri)
    material = np.select((skin, teeth, eyes, lashes), (1, 13, 12, 11), default=2)
    data = np.column_stack([v, material, np.ones(len(v)), albedo])
    return [(data[used], indices), brow]


def groom(path, group, guide):
    xyz, tri, uv, _, _ = mesh(path)
    if guide and group == 0 and style == "Hair_L_Straight":
        # The longest sections of the UE front cards span several centimetres.
        # Bisect those edges before curling so highlights follow the bend.
        points = list(np.column_stack((xyz, uv)))
        cache, queue, refined = {}, tri.reshape(-1, 3).tolist(), []
        while queue:
            t = queue.pop()
            i = max(range(3), key=lambda j: abs(points[t[j]][1] - points[t[j - 1]][1]))
            a, b, c = t[i - 1], t[i], t[i - 2]
            ya, yb = points[a][1], points[b][1]
            if min(ya, yb) > 1.50 or abs(ya - yb) < 0.012:
                refined.append(t)
                continue
            k = (min(a, b), max(a, b))
            if k not in cache:
                cache[k] = len(points)
                points.append(0.5 * (points[a] + points[b]))
            queue.extend([[a, cache[k], c], [cache[k], b, c]])
        xyz, uv = np.split(np.array(points), [3], axis=1)
        tri = np.asarray(refined)
    return xyz, uv, tri.ravel()


def style_hair(source, guide, group):
    xyz, uv, tri = source
    x, y, z = xyz.copy().T
    fall = smooth(y, 1.56, 1.38)
    lower = np.maximum(1.517 - y, 0)
    if style == "Hair_L_Straight" and guide:
        # Preserve the roots of the native groom. Sweep the two long
        # sections around the shoulders, with loose S bends below the ears.
        back = group == 1
        lane = np.sign(x)
        variation = np.sin(x * 48 + z * 31)
        root = smooth(y, 1.535, 1.372)
        flow = (1.5 - y) * 51 + lane * 0.67 + 1.37 * variation
        crown = smooth(y, 1.528, 1.59) * smooth(z, 0.047, 0.103)
        temple = smooth(abs(x), 0.03, 0.063) * smooth(y, 1.41, 1.49) * smooth(y, 1.568, 1.50)
        x -= 0.007 * temple * lane
        x -= (0.022 if args.face == "Rani" else 0.009) * crown
        x *= 1.043 + 0.16 * root
        z *= 1.082
        z += 0.009
        y += 0.123 - 0.012 * crown
        if back:
            y += (0.025 * variation + 0.012 * lane) * root - 0.76 * lower
            z -= root * (0.039 + 0.013 * np.sin(flow))
            x *= 1.0 + 0.064 * temple
            x += 0.018 * root * np.sin(flow + 1.12)
        else:
            # Follow the connected components of the original groom. Each
            # card has one length, weight and wave, including its UV rim.
            connections = tri.reshape(-1, 3)
            strand = np.arange(len(x))
            while True:
                previous = strand.copy()
                near = strand[connections].min(axis=1)
                np.minimum.at(strand, connections, near[:, None])
                strand = strand[strand]
                if np.array_equal(strand, previous):
                    break
            length, phase, depth, curl, fine = np.random.default_rng(719).random((5, len(x)))[:, strand]
            peak = 0.89 + 0.62 * length + 0.16 * lane - 0.76 * fine**4
            y -= lower * peak
            age = smooth(lower, 0.009, 0.165)
            sweep = age * (0.65 + 0.45 * depth)
            wave = (1.568 - y) * (25.0 + 7.0 * curl) + 1.32 * lane + 4.2 * phase
            drift = np.sin(wave) + 0.31 * np.cos(1.59 * wave + 3.0 * fine)
            front = smooth(z, -0.009, 0.066)
            z += age * (0.096 + 0.015 * front + 0.021 * (depth - 0.5))
            z += 0.013 * sweep * np.cos(wave + 0.8)
            x += lane * age * (0.061 * (phase - 0.5) + 0.010 * lane)
            x += sweep * (0.011 + 0.011 * curl) * drift
    else:
        # Each groom keeps the original part, fringe, and two-sided cards.
        # Use the same crown in both poses. Rain pulls the free ends lower.
        if style == "Hair_M_BobBangs":
            x *= 1.025
            y -= 0.014 * smooth(y, 1.55, 1.521) * smooth(z, 0.06, 0.098)
        if style == "Hair_S_Updo":
            x *= 1.07
            y += 0.007 * smooth(y, 1.48, 1.57)
        if style == "Hair_S_UpdoBraids":
            y += 0.004
            x *= 1.06
        if style == "Hair_L_StraightBangs":
            z += (0.082 if group == 0 else -0.025) * fall
            x += 0.01 * fall * np.sin(19 * y + x * 47)
            x *= 0.97
        if style == "Hair_M_BobMessy":
            x -= 0.002 * smooth(z, 0.048, 0.097)
            x += 0.013 * smooth(x, 0.008, 0.041) * smooth(z, 0.045, 0.098) * smooth(y, 1.56, 1.502)
            x *= 0.99
        if style == "Hair_M_BobStraight":
            x *= 0.94
            y -= 0.038 * fall
            x += 0.009 * fall
        x *= 1.06 + 0.06 * fall
        z *= 1.075
        z += 0.009
        y += 0.123
        if not guide:
            y += 0.032 - lower * 0.38
            z += 0.007
            x += 0.007 * fall * np.sin(17 * y + x * 33)
            if style == "Hair_L_Straight" and group == 0:
                z += 0.13 * fall
                y -= 0.92 * lower
    return np.column_stack([x, y, z, np.full_like(y, 9), np.full_like(y, style_id), uv, fall]), tri


def limbs(name):
    # The UV split along the inseam and finger edges needs its own
    # vertices. Sharing those points across the seam smears the texture.
    _, tri, _, uv, corner = mesh(ROOT / ".work/ueqa/metahumans/VisitorAera_FullBody.fbx")
    pos = np.fromfile(root / f"{name}-pose.f32", "<f4").reshape(-1, 3)
    mask = np.fromfile(RIG / f"{name}-mask.u8", "u1").astype(bool)
    assert len(mask) == len(pos)
    mask[30455:] = False
    keep = mask[tri].all(axis=1)
    keys = np.column_stack((tri[keep].ravel(), corner[keep].ravel()))
    keys, index = np.unique(keys, axis=0, return_inverse=True)
    pts = pos[keys[:, 0]].copy()
    # Place both soles on the car floor.
    pts[:, 1] += (0.001 - pts[:, 1].min()) * smooth(pts[:, 1], 0.4, 0.1)
    coords = uv[keys[:, 1]] % 1.0
    return np.column_stack((pts, np.full(len(pts), 2), coords, np.ones(len(pts)))), index.ravel()


def garment(name):
    with (RIG / f"{name}-clothes.bin").open("rb") as f:
        n, count = struct.unpack("<II", f.read(8))
        verts = np.fromfile(f, "<f4", n * 7).reshape(n, 7)
        indices = np.fromfile(f, "<u4", count)
        assert len(indices) == count
        return verts, indices


def write(output, verts, index, scale):
    assert len(verts) < 65536 and index.max() < len(verts)
    assert np.isfinite(verts).all()
    output.write(struct.pack("<II", len(verts), len(index)))
    output.write(np.rint(verts * scale).clip(-32767, 32767).astype("<i2").tobytes())
    output.write(index.astype("<u2").tobytes())
    if output.tell() % 4:
        output.write(bytes(2))
    print(len(verts), "vertices", len(index) // 3, "triangles")


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument(
    "--pose-only", action="store_true", help="Write Unreal skeleton pose data for garment fitting."
)
parser.add_argument("--output", type=Path, default=ROOT / "public/a/visitor.bin")
parser.add_argument(
    "--face",
    choices=GROOMS,
    default="Rani",
    help="MetaHuman face preset for both forms.",
)
parser.add_argument("--stage", type=Path, help="Isolated temporary pose and clothing directory.")
args = parser.parse_args()
root = args.stage or ROOT / ".work/storyqa/aera"
RIG = args.stage or ROOT / ".work/uerig"
root.mkdir(exist_ok=True, parents=True)
save(rest, "rest")
for name in ("ghost", "guide"):
    moves = {k: np.eye(4) for k in joints}
    save(pose(name == "guide"), name)
if args.pose_only:
    raise SystemExit(0)

style = GROOMS[args.face]
style_id = (list(GROOMS).index(args.face) + 1) * 0.125
folder = next(
    base
    for base in [ROOT / ".work/ueqa/hair", ROOT / ".work/out/hair"]
    if (base / f"{style}_CardsAtlas_Attribute.png").exists()
)
groups = sorted(folder.glob(f"{style}_CardsMesh_Group*_LOD1.fbx"))
if not groups:
    raise FileNotFoundError(style)
args.output.parent.mkdir(exist_ok=True, parents=True)
for name in ("ghost", "guide"):
    guide = name == "guide"
    parts = anatomy(guide) + [style_hair(groom(path, i, guide), guide, i) for i, path in enumerate(groups)]
    np.savez(root / f"{name}-raw.npz", *[q for pair in parts for q in pair])

fit_wardrobe(root, RIG)
for name in ("ghost", "guide"):
    skin, body_index = limbs(name)
    cloth, cloth_index = garment(name)
    np.savez(
        root / f"{name}-surfaces.npz", limbs=skin, skinIndex=body_index, cloth=cloth, clothIndex=cloth_index
    )

subprocess.run(
    [
        os.environ.get("BLENDER", "/Applications/Blender.app/Contents/MacOS/Blender"),
        "-b",
        "--factory-startup",
        "-t",
        "3",
        "--python-exit-code",
        "1",
        "-P",
        "tools/blender/visitor.py",
        "--",
        args.face,
        str(root.resolve()),
        str(args.output.resolve().parent),
        str(folder / f"{style}_CardsAtlas_Attribute.png"),
    ],
    check=True,
)

with (root / "native.bin").open("wb") as output:
    output.write(struct.pack("<4sI", b"VST2", 2048))
    output.write((root / "coverage.bits").read_bytes())
    for name in ("ghost", "guide"):
        raw = np.load(root / f"{name}-raw.npz")
        parts = [(raw[f"arr_{i}"], raw[f"arr_{i + 1}"]) for i in range(0, len(raw.files), 2)]
        offset = np.cumsum([0] + [len(p) for p, _ in parts])
        vertex = np.concatenate([p for p, _ in parts])
        index = np.concatenate([idx + start for (_, idx), start in zip(parts, offset)])
        vertex[: len(parts[0][0]), [4, 7]] = np.load(root / f"{name}-light.npy")
        write(output, vertex, index, [16384, 16384, 16384, 1, 13000, 30000, 30000, 30000])
    for section in ("clothing", "limbs"):
        for name in ("guide", "ghost"):
            surfaces = np.load(root / f"{name}-surfaces.npz")
            if section == "limbs":
                verts = surfaces["limbs"]
                verts[:, 6] = np.load(root / f"{name}-body-light.npy")
                index = surfaces["skinIndex"]
            else:
                verts, index = surfaces["cloth"], surfaces["clothIndex"]
            write(output, verts, index, [16384, 16384, 16384, 1, 30000, 30000, 30000])
(root / "native.bin").replace(args.output)
