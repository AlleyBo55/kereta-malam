"""Fit only the extracted Kyunti cloth to the hooded visitor's ghost pose.

Input arrays use metres, Y up and +Z forward. The facial, limb and hair
surfaces from the fused source mesh are not used. UVs are V up.
"""
import argparse
from pathlib import Path
import tempfile

import numpy as np

from wardrobe import compile_ao, occlusion
from hooded_gown import smooth

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT/'.work/hood'
SOURCE = ROOT/'.work/kyunti-outfit/garment.npz'


def front_fit(p):
    # Keep the frayed hem, gathers and holes below the belt untouched.
    # The donor leans forward. The visitor holds her chest upright.
    x, y, z = p.copy().T
    front = smooth(.024, .093, z)*smooth(.153, .081, abs(x))
    high = smooth(1.08, 1.255, y)*(1-smooth(1.258, 1.405, y))
    p[:, 0] += front*smooth(.84, 1.32, y)*.015
    p[:, 2] += front*high*.044
    # Hide unsupported tufts above the bodice inside the mended yoke.
    upper = smooth(1.149,1.285,y)
    p[:, 2] -= front*upper*.057
    p[:, 0] *= 1-.135*upper*smooth(.132,.204,abs(x))
    p[:, 2] -= .015*smooth(.71, .98, y)*smooth(.085, -.030, z)
    p[:, 1] += front*.009*smooth(1.12, 1.39, y)


def match_arm(panel, arm, side):
    # Sample independently at the wrist, forearm and elbow. Estimate the
    # original sleeve centre before the section disappears behind hair.
    x,y,z = panel.copy().T
    a = x*side
    falloff = smooth(.148, .17, a)*smooth(.818,.916,y)*smooth(1.343,1.167,y)
    times = np.array([.882,.930,.977,1.022,1.068,1.117,1.167])
    samples = []
    for t in times:
        cut = arm[abs(arm[:,1]-t)<.028]
        samples.append(.5*(cut.max(0)+cut.min(0)))
    cx, _, cz = np.array(samples).T
    # The front and back of each sleeve do not extend equally far. Work
    # from the scanned cuff, retaining the edge's torn silhouette.
    if side > 0:
        dx = [.247,.225,.215,.201,.193,.187,.181]
        dz = [-.008,-.014,-.015,-.021,-.027,-.031,-.032]
    else:
        dx = [.223,.222,.221,.211,.206,.199,.192]
        dz = [.012,.022,.024,.020,.012,.009,.004]
    sx = np.interp(y,times,dx)*side
    sz = np.interp(y,times,dz)
    center_x = np.interp(y,times,cx)
    center_z = np.interp(y,times,cz)
    puffy = smooth(.917,1.046,y)
    panel[:,0] += falloff*(center_x-sx+.073*puffy*(x-sx))
    panel[:,2] += falloff*(center_z-sz+.115*puffy*(z-sz))


def rings(rows, columns, dress=False):
    # A continuous facing below the clipped scan. Interpolate the shoulder
    # and neckline sections smoothly, retaining an actual turned lip.
    angle = np.arange(columns)*2*np.pi/columns
    side, front = np.sin(angle), np.cos(angle)
    path = np.array(rows)
    tangent = .5*(np.roll(path,-1,axis=0)-np.roll(path,1,axis=0))
    tangent[[0,-1]] = 0
    coords = []
    for i in range(len(rows)-1):
        for t in np.arange(5)/5:
            h = t*t*(3-2*t)
            row = (path[i]*(1-h)+path[i+1]*h +
                   t*(1-t)*((1-t)*tangent[i]-t*tangent[i+1]))
            cx,y,cz,w,d,scoop,back = row
            level = y - scoop*np.maximum(0,front)**1.85 + back*np.maximum(0,-front)**2
            a = angle + y*.51
            folds = np.sin(11*a+2*y) + .42*np.cos(16*a-7*y)+.37*np.sin(7*a+4*y)
            if dress:
                ripple = folds*(.0028+.0034*smooth(1.29,.988,level))*smooth(1.419,1.338,y)
            else:
                ripple = folds*.0018*smooth(1.392,1.31,y)
                ripple += .0028*np.sin(49*level+3*front)*smooth(1.309,1.146,y)
            coords.append(np.stack([cx+(w+ripple)*side, level, cz+(d+ripple)*front],1))
    a = np.arange((len(coords)-1)*columns).reshape(-1,columns)
    b = np.roll(a,-1,axis=1)
    tri = np.stack((a,a+columns,b,b,a+columns,b+columns),axis=-1).reshape(-1,3)
    return np.vstack(coords),tri


def mend(body, tri, arms):
    # Sections underneath the hair of the donor have no mesh at all.
    # Follow the new shoulder line and bridge the chest with loose fabric,
    # falling away from the collarbone without following skin hollows.
    p,f = rings([
        [.003,1.407,-.033,.070,.073,.043,.010],
        [.003,1.414,-.033,.071,.075,.044,.010],
        [.003,1.415,-.033,.075,.078,.044,.010],
        [.003,1.408,-.032,.084,.082,.045,.010],
        [.003,1.403,-.030,.114,.093,.060,.004],
        [.003,1.391,-.027,.151,.105,.070,-.010],
        [.003,1.367,-.019,.170,.116,.061,-.026],
        [.003,1.313,-.006,.158,.125,.033,-.019],
        [.003,1.249,.004,.147,.124,.000,.000],
        [.003,1.189,.007,.143,.120,.000,.000],
        [.002,1.124,.013,.137,.110,.000,.000],
        [.002,1.046,.014,.134,.104,.000,.000],
        [.002,.987,.010,.134,.096,.000,.000],
        [.002,.932,.006,.126,.084,.000,.000],
        [.002,.897,.000,.119,.084,.000,.000],
        [.002,.819,.000,.150,.107,.000,.000],
        [.002,.715,.000,.163,.108,.000,.000],
        [.002,.636,.000,.118,.086,.000,.000]
    ],80,True)
    for side in [-1,1]:
        arm = body[arms==side]
        rows = []
        for h,width,depth in [(1.399,.012,.015),(1.39,.034,.033),(1.369,.049,.059),
                              (1.342,.054,.066),(1.303,.054,.065),(1.26,.054,.067),
                              (1.212,.052,.062),(1.151,.05,.060),(1.095,.048,.055),
                              (1.04,.047,.052),(1.005,.043,.044),(.981,.029,.035)]:
            band = arm[abs(arm[:,1]-min(h,1.29))<.022]
            x,_,z = (band.max(0)+band.min(0))*.5
            x -= side*.025*smooth(1.296,1.397,h)
            rows.append([x,h,z,width,depth,0,0])
        sleeve,faces = rings(rows,42)
        f = np.vstack((f,faces+len(p)))
        p = np.vstack((p,sleeve))
    x,y,z = p.T
    p[:,1] += .015*smooth(1.325,1.406,y)*smooth(.025,.093,abs(x))
    uv = np.column_stack((np.sin(34*x+17*z),np.cos(27*y+11*z)))
    uv = np.array([.27961467,.92090801]) + .0024*uv
    return p,f.astype('i4'),uv


def clearance(p, body, arms, side):
    # The scanned sleeve transitions into a different wrist. Release the
    # surviving rim where it lies inside the new visitor's forearm.
    arm = body[arms==side]
    rows = []
    for y in np.arange(.875,1.175,.015):
        band = arm[abs(arm[:,1]-y)<.023]
        lo,hi = band.min(0),band.max(0)
        rows.append([y,*(.5*(lo+hi))[[0,2]],*(.5*(hi-lo))[[0,2]]])
    rows = np.array(rows)
    x,y,z = p.T
    mask = (x*side>.136)&(y>.875)&(y<1.15)
    cx,cz,w,d = [np.interp(y[mask],rows[:,0],v) for v in rows.T[1:]]
    dx,dz = x[mask]-cx,z[mask]-cz
    r = np.sqrt((dx/(w+.007))**2+(dz/(d+.007))**2)
    s = np.maximum(0,1/np.maximum(r,.06)-1)*smooth(1.15,1.087,y[mask])
    p[mask,0] += s*dx
    p[mask,2] += s*dz


def shade(p, faces, body, skin_faces):
    # UV splits are not physical seams. Generate normals and trace contact
    # light at each welded point, mapping the result back to each UV corner.
    _, unique, weld = np.unique(p.round(6),axis=0,return_index=True,return_inverse=True)
    weld = weld.ravel()
    with tempfile.TemporaryDirectory() as tmp:
        ao = occlusion(compile_ao(tmp),p[unique],weld[faces],body,skin_faces,np.ones(len(body),bool))
    return ao[weld]


def fit(skin=WORK/'ghost-skin.npz', source=SOURCE, out=WORK/'kyunti.npz'):
    with np.load(skin) as data:
        body, tri, arms = data['p'],data['f'].reshape(-1,3),data['arm']
    with np.load(source) as dress:
        p = dress['p'].astype('f8')
        faces = dress['f'].reshape(-1,3).astype('i4')
        uv = dress['uv']
    if uv.shape!=(len(p),2):
        raise ValueError('Expected native per-vertex UV coordinates')
    front_fit(p)
    for side in [-1,1]:
        match_arm(p,body[arms==side],side)
        clearance(p,body,arms,side)
    m, mf, mu = mend(body,tri,arms)
    print('scanned',len(p),'lining',len(m))
    faces = np.vstack((faces,mf+len(p)))
    p = np.vstack((p,m))
    uv = np.vstack((uv,mu))
    x,y,_ = body.T
    expose = ((y<.575) | ((arms!=0)&(y<1.043)) |
              ((y>1.343)&(abs(x)<.071)) | (y>1.427))
    visible = expose[tri].any(1)
    ao = shade(p,faces,body,tri[visible])
    print('bounds',p.min(0).round(3),p.max(0).round(3))
    print('visible',visible.sum(),'of',len(visible),'skin triangles')
    print('outfit',len(p),len(faces),out)
    if not np.isfinite(p).all() or not np.isfinite(ao).all() or faces.max()>=len(p):
        raise ValueError('Invalid fitted garment')
    np.savez(out,p=p.astype('f4'),f=faces,uv=uv.astype('f4'),ao=ao.astype('f4'),skin_visible=visible,
             isPatch=(np.arange(len(p))>=len(p)-len(m)).astype('f4'))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--skin', type=Path, default=WORK/'ghost-skin.npz')
    parser.add_argument('--source', type=Path, default=SOURCE)
    parser.add_argument('--out', type=Path, default=WORK/'kyunti.npz')
    fit(**vars(parser.parse_args()))
