"""Tailor the original MetaHuman MTD knit after binding it to each pose.

The pattern pieces already have a double-sided hem, seams and a collar.
Re-cut them in 3D without changing triangle adjacency or losing their UVs.
Lengths, ease and fold depths in this file are in metres.
"""
import numpy as np

sin, cos = np.sin, np.cos
SHIRT, SLEEVES, RIB = 20718, 46524, 52756


def ramp(a, b, t):
    u = np.clip((t - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def roll(delta, width):
    return np.exp(-(delta / width) ** 2)


def yoke(guide, garment):
    # Drop the front of the neckline, easing the shoulder into the upper
    # sleeve so the strip light traces a continuous curve across the deltoid.
    p = garment[SHIRT:]
    x, y, z = p.copy().T
    a = abs(x)
    if guide:
        # Open the front and the original rib piece together without a
        # texture cut. The seam climbs from the sternum to the shoulders.
        weight = ramp(1.21, 1.46, y)*ramp(-.012,.040,z)
        slope = np.clip((.092-np.sqrt(a*a+.000026))/.089,0.,1.)
        drop = weight*(.129*slope+.004)
        p[:,1] -= drop
        p[:,2] += drop*.475 + .009*weight
        p[:,0] += .12*x*weight
        p[:,1] += .006*roll(y-1.436,.052)*roll(a-.123,.064)
        return
    centre = ramp(.154,.067,a)*ramp(1.358,1.467,y)
    p[:,1] -= centre*(.009+ramp(-.046,.055,z)*.010)
    p[:,2] += centre*ramp(0,.049,z)*.010
    cap = roll(y-1.345,.086)*roll(a-.182,.053)
    p[:,2] += cap*ramp(-.004,.044,z)*.018
    p[:,0] += cap*np.sign(x)*.008
    p[:,1] += .007*roll(y-1.398,.057)*roll(a-.16,.06)


# Shoulder, elbow and wrist on the posed Aera bind skeleton. Use the same
# curve for the entire pattern so that the fabric bends around the joint.
GUIDE_ARMS = (
    (slice(SLEEVES,49635), (.14528,1.38971,-.01538), (.25575,1.13741,.00328), (.484,1.155,-.114)),
    (slice(49635,RIB), (-.14529,1.3897,-.01538), (-.19957,1.11937,-.00248), (-.23688,.8737,.06389))
)


def long_sleeve(p, shoulder, elbow, wrist, lining):
    shoulder, elbow, wrist = [np.array(v) for v in (shoulder, elbow, wrist)]
    upper, fore = elbow - shoulder, wrist - elbow
    l1, l2 = np.linalg.norm(upper), np.linalg.norm(fore)
    upper /= l1
    fore /= l2
    normal = np.cross(upper, fore)
    normal /= np.linalg.norm(normal)
    tangent = np.cross(normal, upper)
    end_tangent = np.cross(normal, fore)
    radial = p - shoulder
    a = np.arctan2(radial @ normal, radial @ tangent)
    h = radial @ upper
    # Arc length at each original cuff point. Taper the ease in the last
    # five cm so the seam at the hand lies flat and the wrist stays clear.
    edge = h > .125
    basis = np.column_stack([np.ones(len(a)), sin(a), cos(a), sin(2*a), cos(2*a)])
    envelope = []
    for az in np.linspace(-np.pi, np.pi, 45):
        envelope.append(np.argmax(np.where(edge,h-.085*(1.-cos(a-az)),0)))
    end = basis @ np.linalg.lstsq(basis[envelope], h[envelope], rcond=None)[0]
    t = np.maximum(0, 1+(h-end)/.071)
    cuff = l1 + l2 - .019
    s = h + t**1.41*(cuff-end)
    elbow_width = .095
    u = np.clip((s-l1+elbow_width)/(2*elbow_width),0,1)
    # A quadratic fillet makes the inside elbow shorter than the outer,
    # leaving enough space between rows even at the deepest bend.
    change = u*u*elbow_width + np.maximum(0,s-l1-elbow_width)
    centre = shoulder + s[:,None]*upper + change[:,None]*(fore-upper)
    across = tangent + u[:,None]*(end_tangent-tangent)
    across /= np.linalg.norm(across, axis=1, keepdims=True)
    wave = .0041*sin(5*a+7*s) + .0024*cos(8*a-9*s)
    tuck = .004*sin(60*s+2.57*sin(a)+.4)*roll(s-l1-.062,.115)
    cuff_crease = .0036*sin(88*s-2.6*cos(a))*roll(s-cuff+.097,.062)
    fullness = .049 + .34*wave + .53*tuck + .54*cuff_crease - .016*ramp(.318,.491,s)
    fullness -= .024*roll(s-l1,.074)*cos(a) if shoulder[0] > 0 else 0
    rib = ramp(cuff-.082,cuff-.046,s)
    radius = fullness*(1-rib) + (.035+.001*roll(s-cuff+.041,.009))*rib
    radius -= lining * .004
    target = centre + radius[:,None]*(across*cos(a)[:,None] + normal*sin(a)[:,None])
    weight = ramp(.079,.121,h)
    p += weight[:,None]*(target-p)


def bell_sleeve(garment):
    # Open the sleeve at the elbow. Keep the native cap and armscye.
    p = garment[SLEEVES:RIB]
    x, y, z = p.copy().T
    a, side = abs(x), np.sign(x)
    centre = .172 + (1.25-y)*.205
    h = y - .205*(a-centre)
    release = ramp(1.328, 1.251, h)
    angle = np.arctan2(z+.012, a-centre)
    flute = .004*sin(5*angle + 6*h) + .0025*cos(9*angle - 10*h)
    loosen = .016 + flute + .003*roll(h-1.268,.008)
    p[:, 0] += side*release*(.023+loosen*cos(angle))
    p[:, 1] += release*(-.113+.004*cos(3*angle))
    p[:, 2] += release*(loosen*sin(angle)+.009)


def shape_sleeves(points, faces, uv, material):
    # Split long edges in the source pattern before sweeping it around
    # the elbow. Share each new point across adjacent triangles, retaining
    # the authored UV cuts. The game uses 16-bit indices per outfit.
    posed = points.copy()
    lining = np.zeros(len(points))
    for panel, shoulder, elbow, wrist in GUIDE_ARMS:
        # Both fabric surfaces share UVs. Measure the turned-in seam
        # against its matching outer face to preserve a 4 mm fleece edge.
        p = points[panel]
        _, outer, ids = np.unique(uv[panel], axis=0, return_index=True, return_inverse=True)
        ids = ids.ravel()
        inner = np.full(len(outer), len(p))
        indices = np.arange(len(p))
        np.minimum.at(inner, ids, np.where(indices > outer[ids], indices, len(p)))
        outside = p[outer[ids]]
        delta = p[inner[ids]] - outside
        lining[panel] = np.clip(np.sum((p-outside)*delta, 1)/np.sum(delta*delta, 1), 0, 1)
        long_sleeve(posed[panel], shoulder, elbow, wrist, lining[panel])
    sleeve = (faces[:, 0] >= SLEEVES) & (faces[:, 0] < RIB)
    triangles = list(faces[~sleeve])
    split, new = {}, []
    for tri in faces[sleeve]:
        a, b, c = tri
        mids = []
        for i, j in ((a,b), (b,c), (c,a)):
            edge = min(i,j), max(i,j)
            if edge not in split:
                if np.linalg.norm(posed[i] - posed[j]) > .029:
                    split[edge] = len(points) + len(new)
                    new.append(edge)
                else:
                    split[edge] = -1
            mids.append(split[edge])
        count = 3 - mids.count(-1)
        if count == 0:
            triangles.append(tri)
        elif count == 3:
            x, y, z = mids
            triangles.extend([(a,x,z),(b,y,x),(c,z,y),(x,y,z)])
        else:
            # Rotate until edge AB was split, with BC also split if two
            # edges are long. Keep the original winding of the panel.
            while mids[0] < 0 or mids[2] >= 0:
                a,b,c = b,c,a
                mids = mids[1:] + mids[:1]
            x,y,_ = mids
            if count == 1:
                triangles.extend([(a,x,c),(x,b,c)])
            else:
                triangles.extend([(a,x,c),(x,b,y),(x,y,c)])
    extra = np.array(new)
    mid = points[extra].mean(1)
    for panel, shoulder, elbow, wrist in GUIDE_ARMS:
        select = (extra[:,0] >= panel.start) & (extra[:,0] < panel.stop)
        panel_with_midpoints = np.vstack([points[panel],mid[select]])
        layer = np.r_[lining[panel],lining[extra[select]].mean(1)]
        long_sleeve(panel_with_midpoints, shoulder, elbow, wrist, layer)
        posed[panel] = panel_with_midpoints[:panel.stop-panel.start]
        mid[select] = panel_with_midpoints[panel.stop-panel.start:]
    return (np.vstack([posed, mid]), np.asarray(triangles),
            np.vstack([uv,uv[extra].mean(1)]), np.r_[material,material[extra[:,0]]])


def cardigan(garment):
    """Re-cut the two MTD torso panels as a high-hip cardigan."""
    p = garment[SHIRT:SLEEVES]
    x, y, z = p.copy().T
    a = np.arctan2(x, (z-.016)*1.26)
    side, front = sin(a), cos(a)
    # On the original panels the back hem hangs a little lower. Preserve
    # a few millimetres of that difference over the higher denim waistband.
    old_hem = .909+.012*front+.005*cos(2*a+.8)
    cut = (.0 + 1.067 - old_hem + .003*side)*np.clip((1.307-y)/(1.307-old_hem),0,1)**1.27
    h = y + cut
    ease = ramp(1.299,1.169,h)
    top = ramp(1.17,1.25,h)
    shaping = roll(h-1.145,.073)
    shift = .043-.029*top
    width = .155-.018*shaping
    depth = .114-.012*shaping+.008*top
    # Gradual tension waves pull towards the buttons. At the hem a ribbed
    # band keeps the edge in contact with the curved denim waistband.
    placket = ramp(.68,.91,front)*roll(x,.021)
    pull = .0026*sin(92*h+2.8*abs(side))*roll(x,.076)
    crease = .0027*cos(7*a+h*16)+.0024*sin(3*a+72*h+sin(5*a))
    crease *= ramp(1.083,1.132,h)
    tx = (width+crease)*side
    tz = shift+(depth+crease)*front
    # Maintain the facing thickness by retaining the native material
    # clearance in the blend instead of collapsing the panel onto a tube.
    p[:,0] = x*(1-.91*ease)+.91*ease*tx
    p[:,2] = z*(1-.92*ease)+.92*ease*tz
    p[:,1] = h
    a = abs(p[:,0])
    p[:,2] += (.004*placket + pull + .0023*roll(a-.016,.004))*ramp(.06,.13,z)
    p[:,2] -= .009*roll(x,.055)*roll(h-1.293,.058)*ramp(.02,.111,z)
    p[:,2] += .0046*roll(a-.079,.042)*roll(h-1.285,.043)*ramp(.03,.094,z)


def pearls(points, faces, uv, material):
    # Five real domed shell buttons on a ribbed placket. Intersect the
    # actual front panel at each fastening to follow its folded surface.
    triangles = faces[(faces[:,0] >= SHIRT) & (faces[:,0] < SLEEVES)]
    a,b,c = points[triangles].transpose(1,0,2)
    u,v = b-a,c-a
    det = u[:,0]*v[:,1]-v[:,0]*u[:,1]
    det[np.abs(det)<1.e-12]=1.
    turns = 16
    ring = np.arange(turns)*2*np.pi/turns
    profile = np.array([[.001,-.002],[.009,-.002],[.009,.001],[.0085,.0033],
                        [.007,.0039],[.005,.0035],[.003,.0045],[.0001,.005]])
    ix = np.arange(turns*(len(profile)-1)).reshape(-1,turns)
    iy = np.roll(ix,-1,axis=1)
    tri = np.stack((ix,iy,iy+turns, ix,iy+turns,ix+turns),axis=-1).reshape(-1,3)
    for y in [1.094,1.145,1.196,1.247,1.298]:
        dx,dy = -a[:,0],y-a[:,1]
        s,t = (dx*v[:,1]-dy*v[:,0])/det,(dy*u[:,0]-dx*u[:,1])/det
        depth = (a[:,2]+s*u[:,2]+t*v[:,2])[(s>=0)&(t>=0)&(s+t<=1)].max()
        r,d = profile.T
        x = r[:,None]*cos(ring)
        h = r[:,None]*sin(ring)
        z = d[:,None]+np.zeros_like(x)
        button=np.stack([x,y+h,depth+z],axis=-1).reshape(-1,3)
        faces=np.vstack((faces,tri+len(points)))
        points=np.vstack((points,button))
        uv=np.vstack((uv,np.stack([x,h],axis=-1).reshape(-1,2)*100))
        material=np.r_[material,np.full(len(button),7)]
    return points,faces,uv,material


def gown(garment):
    # Lengthen the existing front and rear pattern below the natural waist.
    # At the hip the sides hang close enough to clear both hands. Below the
    # fingers the surplus cloth fans out and breaks into deeper flutes.
    p = garment[SHIRT:SLEEVES]
    x, y, z = p.copy().T
    a = np.arctan2(x, (z-.019)*1.28)
    side, front = sin(a), cos(a)
    hem = .909 + .012*front + .005*cos(2*a+.8)
    fraction = np.maximum(0., (1.174-y)/(1.174-hem))
    drop = fraction * ramp(0., .32, fraction)
    height = y - (.763 + .011*side - .022*front)*drop
    gather = ramp(1.204, 1.057, height)
    flare = ramp(.855, .086, height)
    fold = a + .042*sin(2*a+height*4)*sin(a) + .056*sin(5*height+2*a)
    crease = (.49*cos(11*fold+1.7) + .43*sin(16*fold-1.2)
              + .29*sin(23*fold+.5) - .22*cos(7*fold))
    # The waist seam takes up the excess cloth. Release that ease into
    # the skirt gradually so the folds grow from the stitches.
    waist = roll(height-1.071,.094)
    seam = roll(height-1.071,.021)
    pleat = ((.010+.023*flare) * crease + .0032*sin(35*fold-4*height))*(1-.8*seam)
    hip = ramp(1.095, .825, height)
    width = .169 + .025*hip + .063*flare - .016*roll(height-.795,.13)*roll(front-.19,.59)
    width -= .022*waist + .004*seam
    depth = .141 + .014*hip + .046*flare - .022*waist - .003*seam
    bias = .018*flare*sin(3.2*height+.3)
    loose = ramp(1.315, 1.198, y)*.009
    back = .023 - .046*flare
    p[:, 0] = (x+side*loose)*(1-gather) + gather*(side*(width+pleat)-bias)
    p[:, 2] = (z+front*loose)*(1-gather) + gather*(back+front*(depth+pleat))
    p[:, 1] = height + flare*(.012*sin(4*fold+.6) + .008*sin(13*fold))


def tailor(name, points, faces, uv, material, pose, visible):
    dressed, skin = points.copy(), visible.copy()
    guide = name == 'guide'
    if not guide:
        bell_sleeve(dressed)
    yoke(guide, dressed)
    if guide:
        # Trim skin covered by the long sleeves, keeping overlap at both cuffs.
        x, y, _ = pose.T
        skin[((x>.165) & (x<.444) & (y>1.025)) | ((x<-.157) & (y>.925))] = False
        # Carry the native chest up into the matching head border.
        skin |= (np.arange(len(pose))<30455)&(abs(x)<.142)&(y>1.265)
        cardigan(dressed)
        return (*pearls(*shape_sleeves(dressed, faces, uv, material)), skin)

    gown(dressed)
    # The gown takes the place of the shorts. Discard covered thighs and
    # shins, retaining the ankles well inside the uneven skirt hem.
    skin[(pose[:, 1] > .39) & (pose[:, 1] < .68)] = False
    skin[(pose[:, 1] >= .68) & (pose[:, 1] < .83) & (abs(pose[:, 0]) < .196)] = False
    keep = faces[:, 0] >= SHIRT
    return dressed[SHIRT:], faces[keep] - SHIRT, uv[SHIRT:], material[SHIRT:], skin
