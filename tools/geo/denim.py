"""Refit the guide's Unreal MTD shorts as high-rise straight-leg denim."""

import numpy as np


JOIN = .765
HEM = .064


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0., 1.)
    return t * t * (3 - 2 * t)


def bell(x, width):
    return np.exp(-(x / width) ** 2)


def leg(side):
    # Split the inseam and reserve extra angular samples for the raised
    # outseam. The front quarter of each panel starts a quarter turn in.
    u = np.unique(np.r_[np.linspace(0, 1, 53), .004, .008, .49, .494, .497,
                        .503, .506, .51, .992, .996])
    heights = np.r_[.784, .772, .769, JOIN, .752, .737, .718, .695, .665, .638,
                    .612, .584, .56, .542, .523, .509, .497, .485, .473, .46,
                    .447, .432, .417, .403, .39, .368, .34, .31, .28, .256,
                    .233, .214, .197, .18, .168, .154, .141, .129, .12, .11,
                    .101, .093, .085, .081, .078, .074, .067, HEM, .063, .064, .071, .083]
    u, y = np.meshgrid(u, heights)
    theta = 2 * np.pi * u
    c, s = np.cos(theta), np.sin(theta)
    # Horizontal centres follow Aera's natural A-pose. The same shift as the
    # feet is applied later to the whole leg by the carriage pose transform.
    ankle = smooth(.56, .20, y)
    loose = smooth(.24, .08, y)
    fall = smooth(JOIN, .67, y)
    cx = .102 + .028 * ankle + .005 * fall
    cz = .032 - .036 * ankle + .014 * loose
    taper = smooth(JOIN, .454, y)
    rx = .094 - .026 * taper + .002 * ankle + .002 * loose
    rz = .096 - .028 * taper + .003 * ankle + .007 * loose
    # Long shallow bias creases from the hip, plus compression below the
    # patella and where the wider ankle breaks onto the instep.
    grain = theta + side * .21 + .19 * np.sin(6 * y + side)
    vertical = .0022 * np.sin(4 * grain) + .0016 * np.sin(7 * grain - 4 * y)
    knee = bell(y - .462 - side * .019, .084)
    tuck = .0073 * np.sin(79 * y + side * 1.65 + 2.5 * c + 1.4 * s) * (.55 - .35 * s)
    tuck += .0039 * np.cos(118 * y + 2 * np.sin(theta + 5 * y) - side)
    breakline = .139 + .019 * s + .013 * np.cos(2 * theta + side)
    stack = (.008 * np.sin((y - breakline) * 107 + side) +
             .004 * np.cos(78 * y + 3 * theta + .7 * side))
    stack *= .61 * bell(y - breakline, .063) * smooth(.078, .106, y)
    relief = .002 * bell(u - .5, .005) - .001 * bell(abs(u - .5) - .009, .003)
    relief -= .0016 * bell(np.minimum(u, 1 - u), .004)
    radius = fall * (vertical + tuck * knee + stack + relief)
    radius += .006 * bell(y - .516, .065) * np.maximum(0, s) ** 2
    # A narrow overlap under the cut edge protects the join at grazing angles.
    radius -= .002 * smooth(.771, .784, y)
    # Rolled and turned-in bottom with two rows of topstitching.
    radius += .0014 * bell(y - .079, .003)
    radius[-5:] -= np.array([.0003, .0021, .0043, .005, .0055])[:, None]
    lift = loose * (.018 * s + .005 * np.sin(theta * 3 + side) + .004 * side * c)
    lift += fall * (1 - loose) * .006 * np.sin(theta * 2 + y * 6 + side)
    x = side * (cx - (rx + radius) * c)
    z = cz + (rz + radius) * s
    p = np.stack([x, y + lift, z], axis=-1).reshape(-1, 3)
    # The UV wrap has separate vertices, but the inseam stays closed.
    assert np.allclose(p.reshape(*u.shape, 3)[:, 0], p.reshape(*u.shape, 3)[:, -1])
    uv = np.stack([-.999 + .998 * u, np.maximum(0., y - HEM)], axis=-1).reshape(-1, 2)
    row = u.shape[1]
    a = np.arange(u.size).reshape(u.shape)[:-1, :-1].ravel()
    faces = np.stack([a, a + row, a + 1, a + 1, a + row, a + row + 1], axis=1)
    faces = faces.reshape(-1, 3)
    if side < 0:
        faces = faces[:, ::-1]
    return p, faces, uv



def contour(y):
    """Half-width, depth and front offset measured on the posed pelvis."""
    levels = [.80, .855, .89, .928, .96, .99, 1.02, 1.04, 1.06, 1.085]
    width = [.191, .191, .189, .183, .177, .169, .159, .154, .151, .145]
    depth = [.108, .117, .119, .120, .117, .112, .109, .108, .106, .102]
    offset = [.018, .018, .016, .018, .024, .033, .04, .042, .043, .043]
    return tuple(np.interp(y, levels, data) for data in (width, depth, offset))


def waist(points, faces):
    """Raise the native MTD waistband and grade the seven denim panels."""
    panel = points[:20718]
    x, y, z = panel.copy().T
    index = np.arange(len(panel))
    band = index >= 16330
    back_pocket = ((index >= 7039) & (index < 8197)) | ((index >= 15160) & (index < 16330))
    # Separate inner and outer cloth even when the source UVs coincide.
    tri = faces[faces[:, 0] < len(panel)]
    normals = np.zeros_like(panel)
    a, b, c = panel[tri].transpose(1, 0, 2)
    face = np.cross(b - a, c - a)
    for column in tri.T:
        np.add.at(normals, column, face)
    normals /= np.maximum(1e-10, np.linalg.norm(normals, axis=1, keepdims=True))
    angle = np.arctan2(x / .18, (z - .023) / .126)
    s, c = np.sin(angle), np.cos(angle)
    outward = np.clip(normals[:, 0] * s + normals[:, 2] * c, -1., 1.)
    lining = .00125 * (outward - 1)
    bottom = .947 + .011 * s * s + .001 * c
    top = bottom + .039 + .005 * (.5 + .5 * c)
    # The fly meets the band just below the waist. A slight centre-front
    # dip keeps the waistband from reading as a rigid horizontal ring.
    seam = 1.039 - .004 * c + .0014 * np.sin(2 * angle)
    rise = y + smooth(.79, bottom, y) * (seam - bottom + .004)
    rise[band] = (seam + (1.085 - seam) * (y - bottom) / (top - bottom))[band]
    rise[band] = np.clip(rise[band], 1.032, 1.086)
    rise[back_pocket] = .835 + (y[back_pocket] - .78) * 1.13
    # The back pockets keep their original aspect as the hip curves change.
    width, depth, offset = contour(rise)
    radius = 1 + .048 * np.sin(2 * angle) ** 2 * smooth(1.054, .89, rise)
    surface = lining + .0022 * band + .0036 * back_pocket
    surface += .0011 * bell(rise - 1.043 + .004 * c, .004)
    surface += .0009 * bell(rise - 1.081, .003)
    surface += .001 * np.sin(8 * angle + rise * 21) * bell(rise - .951, .10)
    # Low-amplitude diagonal tension where the fitted twill meets the hip.
    crease = np.sin(136 * rise - 52 * abs(x) + 1.8 * np.sin(6 * angle))
    surface += .0026 * crease * bell(rise - .929 + .32 * abs(x), .053) * smooth(0., 1., c)
    shape = smooth(.835, .949, rise)
    shape[back_pocket] = 1.
    panel[:, 0] += ((width * radius + surface) * s - x) * shape
    panel[:, 1] = rise
    panel[:, 2] += (offset + (depth * radius + surface) * c - z) * shape
    # Keep the higher rise from pulling the front of the thigh outwards.
    panel[:, 0] *= 1 - .049 * bell(rise - .833, .064)
    # Twill bridges the original diagonal stretch folds. A turned-back
    # placket gives the centre front a clean line below the fastening.
    a, h, b = panel.copy().T
    front = smooth(.064, .117, b) * smooth(.795, .86, h)
    bridge = .131 + .006 * smooth(.835, .904, h) - .016 * (a / .141) ** 2
    placket = .0025 * bell(a + .006, .013) - .0015 * bell(a + .017, .003)
    crease = .81 * (bridge - b) * smooth(.943, .845, h)
    panel[:, 2] += front * (crease + placket) * smooth(.146, .057, abs(a)) * ~band



def details():
    """Cut belt loops and rolled pocket edges against the finished waist."""
    def drape(angle, h, surface):
        width, depth, offset = contour(h)
        s, c = np.sin(angle), np.cos(angle)
        bulge = 1 + .048 * np.sin(2 * angle) ** 2 * smooth(1.054, .89, h)
        surface = surface + .0011 * bell(h - 1.043 + .004 * c, .004)
        surface += .0009 * bell(h - 1.081, .003)
        surface += .001 * np.sin(8 * angle + h * 21) * bell(h - .951, .10)
        return np.stack([(width * bulge + surface) * s, h,
                         offset + (depth * bulge + surface) * c], axis=-1)

    def patch(p, tex, part=6, reverse=False):
        cols = p.shape[1]
        start = np.arange(p.size // 3).reshape(p.shape[:2])[:-1, :-1].ravel()
        indices = np.stack([start, start + 1, start + cols, start + cols,
                            start + 1, start + cols + 1], axis=1).reshape(-1, 3)
        if reverse:
            indices = indices[:, ::-1]
        return p.reshape(-1, 3), indices, tex.reshape(-1, 2), part

    # The loop ends disappear into the belt stitching. Higher relief in
    # the centre leaves enough clearance for the denim beneath it.
    for theta in (-2.36, -1.44, -.52, .52, 1.44, 2.36, np.pi):
        u, t = np.meshgrid([-.5, -.43, -.22, .22, .43, .5],
                           [0, .07, .14, .23, .57, .86, .96, 1])
        h = 1.023 + .058 * t + .001 * u
        a = theta + .08 * u + .016 * (t - .5) * np.sin(theta)
        stand = .0054 + .0027 * np.sin(t * np.pi) - .0021 * (2 * u) ** 8
        stand -= .007 * (bell(t, .086) + bell(1 - t, .043))
        tex = np.stack([-.50 + .018 * u, .21 + .058 * t], axis=-1)
        yield patch(drape(a, h, stand), tex)

    # Shaped front scoop pockets with a double-fold welt and corner rivets.
    for side in (-1, 1):
        u, t = np.meshgrid([-.5, -.43, -.315, .08, .42, .5], np.linspace(0, 1, 20))
        a = side * (.44 + .888 * t + .066 * u * (1 - t))
        h = 1.036 - .069 * t * (2 - t) - .004 * t + .010 * u * (.55 + .45 * t)
        lift = .0027 - .0037 * (2 * u) ** 6 + .0007 * np.sin(7 * t)
        lift -= .003 * (bell(t, .09) + bell(t - 1, .073))
        tex = np.stack([-.50 + .016 * u, .15 + .136 * t], axis=-1)
        yield patch(drape(a, h, lift), tex, reverse=side == 1)

    # The top button has a rolled lip. Both copper rivets sit on the
    # outsides of the scoop pocket and follow the local panel tangent.
    for theta, height, r in [(0., 1.053, .0095), (-1.27, .964, .004), (1.27, .964, .004)]:
        centre = drape(theta, height, .0023 if not theta else .0016)
        n = np.array([np.sin(theta), 0., np.cos(theta)])
        across = np.array([n[2], 0., -n[0]])
        vertical = np.array([0., 1., 0.])
        ring, depth = np.array([[.87, -.4], [1., .21], [.95, .38],
                                [.83, .46], [.69, .32], [.02, .33]]).T
        phi = np.linspace(0, np.pi * 2, 17 if not theta else 11)
        disc = np.cos(phi[:, None]) * across + np.sin(phi[:, None]) * vertical
        p = centre + r * (disc[None, :, :] * ring[:, None, None] + n * depth[:, None, None])
        tex = .5 + .35 * disc[None, :, :2] * ring[:, None, None]
        yield patch(p, tex, 7)


def jeans(points, faces, uv, material, pose, skin):
    # Keep the source waistband, hip and pocket panels with their UVs.
    # Cut off the old hem and ease its last few centimetres to the new legs.
    points = points.copy()
    lower = material == 6
    waist(points, faces)
    y = points[:, 1]
    cut = lower & (y < JOIN)
    faces = faces[~cut[faces].all(axis=1)]
    y[cut] = JOIN
    lower_hip = (np.arange(len(points)) < 7039) | (
        (np.arange(len(points)) >= 8197) & (np.arange(len(points)) < 15160)
    )
    blend = lower_hip & (y < .899)
    x, h, z = points[blend].T
    side = np.sign(points[blend, 0])
    # Each original front and rear panel belongs to exactly one leg.
    ids = np.flatnonzero(blend)
    side[ids < 8197] = 1
    side[(ids >= 8197) & (ids < 16330)] = -1
    angle = np.arctan2(z - .032, .102 - side * x)
    # The exported shorts have two cloth layers. Separate the two radii
    # at the join so the inner facing cannot show through the outer panel.
    panel_faces = faces[lower[faces[:, 0]]]
    a, b, c = points[panel_faces].transpose(1, 0, 2)
    normals = np.zeros_like(points)
    normal = np.cross(b - a, c - a)
    for column in panel_faces.T:
        np.add.at(normals, column, normal)
    nx, _, nz = normals[blend].T
    outside = nz * np.sin(angle) - side * nx * np.cos(angle) > 0
    rim = np.where(outside, .00038, -.0025)
    # Distribute the change of section across the thigh, retaining the
    # crotch and pocket shaping near the centre front and back.
    reach = .831 + .055 * smooth(.022, .086, abs(x))
    ease = smooth(reach, .773, h)
    points[blend, 0] += (side * (.102 - (.094 + rim) * np.cos(angle)) - x) * ease
    points[blend, 2] += (.032 + (.096 + rim) * np.sin(angle) - z) * ease
    # Pin the top and bottom boundaries and relax the cut panels around
    # the side of the thigh so the change of profile stays tangent.
    weight = .53 * smooth(.775, .786, h) * smooth(.903, .845, h)
    active = np.flatnonzero(blend)
    corner, neighbor = panel_faces.ravel(), np.roll(panel_faces, 1, axis=1).ravel()
    count = np.maximum(1, np.bincount(corner))
    for _ in range(5):
        for axis in (0, 2):
            avg = np.bincount(corner, points[neighbor, axis]) / count
            points[active, axis] += weight * (avg[active] - points[active, axis])
    used, index = np.unique(faces.ravel(), return_inverse=True)
    geometry, pattern, parts = points[used], uv[used], material[used]
    triangles = index.reshape(-1, 3)
    for side in (1, -1):
        panel, tris, texture = leg(side)
        triangles = np.vstack([triangles, tris + len(geometry)])
        geometry = np.vstack([geometry, panel])
        pattern = np.vstack([pattern, texture])
        parts = np.r_[parts, np.full(len(panel), 6)]
    for item, tris, texture, part in details():
        triangles = np.vstack([triangles, tris + len(geometry)])
        geometry = np.vstack([geometry, item])
        pattern = np.vstack([pattern, texture])
        parts = np.r_[parts, np.full(len(item), part)]
    # The shorts mask includes the upper thighs up to y=.868. Tuck those
    # points inside the jeans and retain the fingers of the hanging hand.
    x, y, z = pose.T
    fingers = (abs(x) > .154) & (z > -.008) & (y > .669)
    exposed = skin & ((y < .146) | (y > .88) | fingers)
    return geometry, triangles, pattern, parts, exposed
