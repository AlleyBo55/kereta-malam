"""Fit the visitor gown to the posed hooded character in carriage metres.

The garment stream is wardrobe.py's native UV mesh. Keep every triangle,
UV cut, turned edge and baked occlusion sample. The separate skin_visible
array is indexed by the triangles of the input skin, never by garment UVs.
"""
import argparse
from pathlib import Path
import struct

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / ".work/hood"
SOURCE = ROOT / ".work/storyqa/grooms/Rani/ghost-clothes.bin"
# Offsets of the two sleeve patterns and the collar after the lower garment
# has been removed by drape.tailor. Both lining and shell follow the same warp.
SLEEVES = {1: slice(25806, 28917), -1: slice(28917, 32038)}
COLLAR = slice(32038, None)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t*t*(3 - 2*t)


def read_gown(path):
    with path.open('rb') as stream:
        n, count = struct.unpack('<II', stream.read(8))
        v = np.fromfile(stream, '<f4', n*7).reshape(n, 7)
        f = np.fromfile(stream, '<u4', count).reshape(-1, 3)
    if n != 34646 or not (v[:, 3] == 5).all() or f.max() >= n:
        raise ValueError('Expected the MTD gown exported by wardrobe.py')
    return v[:, :3].astype(float), f.astype('i4'), v[:, 4:6], v[:, 6]


def fit_body(p, body):
    # Interpolate the two figures' hem, hip, waist, bust, shoulder and
    # collar levels together to avoid separating sewn pattern boundaries.
    x, y, z = p.copy().T
    h = np.interp(y, [.06, .68, .86, 1.073, 1.133, 1.234, 1.339, 1.43, 1.49, 1.51],
                    [.042,.66, .86, 1.059, 1.111, 1.217, 1.315, 1.397,1.446,1.462])
    # The neck leans forward relative to the shoulder girdle. Measure the
    # base at two levels so the opening follows the actual pitch of the head.
    neck = []
    for level in [1.392, 1.438]:
        band = body[(abs(body[:, 1] - level) < .009) & (abs(body[:, 0]) < .048)]
        if len(band) < 3:
            raise ValueError('Pose does not match the hooded character neck')
        neck.append(.5*(band.min(0) + band.max(0)))
    widths = np.interp(h, [.06,.58,.81,.92,1.06,1.22,1.32,1.40,1.46],
                       [.915,.89,.902,.91,.876,.93,.933,.931,.91])
    depths = np.interp(h, [.06,.71,.91,1.057,1.218,1.326,1.408,1.46],
                       [.91,.846,.83,.805,.876,.919,.966,.942])
    offsets = np.interp(h, [.06,.69,.84,.92,1.055,1.21,1.29,1.345,1.392,1.438],
                        [.013,-.008,-.028,-.025,.001,-.004,-.017,-.032,
                         neck[0][2]-.003,neck[1][2]-.006])
    bias = np.interp(h, [1.03,1.28,1.392,1.438],
                     [0,.0035,neck[0][0],neck[1][0]])
    p[:, 0] = x*widths + bias
    p[:, 1] = h
    p[:, 2] = z*depths + offsets


def fit_sleeve(panel, arm):
    # Match each elbow independently. Do not blend across the armhole.
    # The original bell silhouette belongs to the cloth, not the skin.
    levels = np.linspace(1.105, 1.258, 8)
    residual = []
    for h in levels:
        elbow = arm[abs(arm[:, 1]-h) < .028]
        fabric = panel[abs(panel[:, 1]-h) < .015]
        if len(elbow) < 4 or len(fabric) < 4:
            raise ValueError('Expected a posed arm at the side of the torso')
        residual.append(.5*((elbow.min(0)+elbow.max(0)) -
                            (fabric.min(0)+fabric.max(0))))
    delta = np.array(residual)
    y = panel[:, 1]
    release = smooth(1.289, 1.196, y)
    for axis in (0,2):
        panel[:, axis] += release*np.interp(y, levels, delta[:,axis])


def hand_clearance(p, hand, side):
    # Press the cloth inward only near a thumb or palm. A parabolic
    # envelope spreads contact into the neighbouring folds.
    select = np.flatnonzero((p[:, 0]*side > .115) &
                            (p[:, 1] > .64) & (p[:, 1] < 1.06))
    hand = hand[(hand[:, 1] < 1.095) & (hand[:, 0]*side > .12)]
    for start in range(0, len(select), 256):
        batch = select[start:start+256]
        delta = p[batch, None, 1:] - hand[None, :, 1:]
        limit = np.min(hand[:, 0]*side + np.sum(delta*delta, axis=2)/.085, axis=1)
        amount = p[batch, 0]*side + .005 - limit
        p[batch, 0] -= side*.0019*np.logaddexp(0, amount/.0019)


def skin_mask(points, faces, arms, gown):
    # Leave overlapping strips of skin inside every opening for low and
    # oblique views. Upper arm weights also cover part of each clavicle.
    ankle = .365
    neck = gown[COLLAR,1].min()-.045
    cuff = max(gown[s,1].min() for s in SLEEVES.values())+.085
    x,y,_ = points.T
    show = ((y < ankle) | ((arms != 0) & (y < cuff)) |
            ((y > neck) & ((abs(x)<.112) | (y > 1.422))))
    print(f'ankle < {ankle:.4f}, arms < {cuff:.4f}, neck > {neck:.4f} '
          'within |x| < .112, head > 1.422')
    return show[faces].any(1)


def fit(skin=WORK/'ghost-skin.npz', source=SOURCE, out=WORK/'gown.npz'):
    p, faces, uv, ao = read_gown(source)
    with np.load(skin) as data:
        body, tri, arms = data['p'], data['f'].reshape(-1,3), data['arm']
    fit_body(p, body)
    for side, sleeve in SLEEVES.items():
        arm = body[arms == side]
        fit_sleeve(p[sleeve], arm)
        hand_clearance(p[:25806], arm, side)
    visible = skin_mask(body, tri, arms, p)
    if not np.isfinite(p).all() or len(visible) != len(tri):
        raise ValueError('Invalid wardrobe fit')
    np.savez(out, p=p.astype('f4'), f=faces, uv=uv, ao=ao, skin_visible=visible)
    print(out, p.shape, faces.shape, 'skin triangles', visible.sum(), '/', len(tri))
    print('garment bounds', p.min(0).round(4), p.max(0).round(4))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--skin', type=Path, default=WORK/'ghost-skin.npz')
    parser.add_argument('--source', type=Path, default=SOURCE)
    parser.add_argument('--out', type=Path, default=WORK/'gown.npz')
    fit(**vars(parser.parse_args()))
