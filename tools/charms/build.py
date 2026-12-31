"""Models the ten charms and writes, for each one:

  apps/web/public/keyring/charms/<id>.glb      what the customer sees
  packages/pipeline/assets/charms/<id>.3mf     what gets printed (one part per filament)

Shapes are signed distance fields in millimetres (negative = inside), so parts blend smoothly
and always come out closed. Every charm hangs from a ring centred on (0, 0, 0) whose hole faces
the front (-y), the same way round as the loop on the can.

  pip install -r tools/charms/requirements.txt && python tools/charms/build.py
"""
import json, os, sys, zipfile
from multiprocessing import Pool
from pathlib import Path
import fast_simplification
import manifold3d
import numpy as np
import trimesh
from skimage.measure import marching_cubes

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "apps/web/public/keyring/charms"
PRINT = ROOT / "packages/pipeline/assets/charms"
STEP = 0.2  # sampling grid, mm

HOLE = 4.4  # same as the loop on the can; 2.4 mm ball chain passes freely
GREEN, DARK, BROWN = "#3f9b35", "#1f6b34", "#8a5a33"
RED, WHITE, BLACK, YELLOW = "#d8232a", "#f7f7f1", "#141416", "#f2b41f"
LIME, SILVER, TEAL = "#b6dc3a", "#a4a7ac", "#2f8f6b"

# ---- distance fields ---------------------------------------------------------------------------
V = lambda *a: np.array(a, float)
norm = lambda x, y, z=0: np.sqrt(x * x + y * y + z * z)
sphere = lambda p, c, r: norm(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r


def ellipsoid(p, c, r):
    q = [(p[i] - c[i]) / r[i] for i in range(3)]
    k0 = norm(*q)
    k1 = norm(*[q[i] / r[i] for i in range(3)])
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def capsule(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    a, b = V(*a), V(*b)
    d = b - a
    t = np.clip(sum((p[i] - a[i]) * d[i] for i in range(3)) / d.dot(d), 0, 1)
    return norm(*[p[i] - a[i] - t * d[i] for i in range(3)]) - (ra + (rb - ra) * t)


def path(p, pts, radii):
    out = None
    for (a, b), (ra, rb) in zip(zip(pts, pts[1:]), zip(radii, radii[1:])):
        d = capsule(p, a, b, ra, rb)
        out = d if out is None else np.minimum(out, d)
    return out


def disc(p, c, r, half, bevel=0.6):
    """A coin facing the front, with rounded edges."""
    dx = norm(p[0] - c[0], p[2] - c[2]) - r + bevel
    dy = np.abs(p[1] - c[1]) - half + bevel
    return np.minimum(np.maximum(dx, dy), 0) + norm(np.maximum(dx, 0), np.maximum(dy, 0)) - bevel


def torus(p, c, R, r):
    return norm(norm(p[0] - c[0], p[2] - c[2]) - R, p[1] - c[1]) - r


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


union = lambda *ds: np.minimum.reduce(ds)
both = lambda a, b: np.maximum(a, b)
cut = lambda a, b: np.maximum(a, -b)


def bezier(a, b, c, n=9):
    a, b, c = V(*a), V(*b), V(*c)
    return [(1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c for t in np.linspace(0, 1, n)]


def ring(p, neck=-5.0, r=1.35):
    """The hanging ring, plus a short neck down into the charm. The hole stays clear."""
    R = HOLE / 2 + r
    body = smin(torus(p, (0, 0, 0), R, r), capsule(p, (0, 0, -R), (0, 0, neck), r * 1.1), 1.2)
    return cut(body, both(norm(p[0], p[2]) - HOLE / 2, np.abs(p[1]) - 6))


# ---- charms: each returns [(part name, colour, field)]; earlier parts win where they overlap -----
def palm(p):
    foot = V(-2.6, 0, -31)
    spine = bezier((0, 0, -9), (0.6, 0, -20), foot, 10)
    trunk = path(p, spine, np.linspace(1.9, 3.7, 10))
    along = -p[2]
    trunk = trunk - 0.28 * np.abs(((along / 2.6) % 1) - 0.5) * 2 * (p[2] < -10)
    trunk = union(trunk, both(capsule(p, foot, foot + V(-0.01, 0, 0.01), 4.4), np.abs(p[2] + 31.6) - 1.3))
    trunk = both(trunk, -32.4 - p[2])
    leaves = ellipsoid(p, (0, 0, -7.4), (3.2, 3.2, 2.2))
    # Each frond is a folded blade that arches out and over, with nicks along its edges.
    for angle, reach, droop in ((218, 13.5, 1.12), (322, 13.5, 1.12), (172, 12.5, 0.86), (8, 12.5, 0.86), (270, 9.5, 0.92), (60, 11, 1.0), (120, 11, 1.0)):
        d = V(np.cos(np.radians(angle)), np.sin(np.radians(angle)))
        run = p[0] * d[0] + p[1] * d[1]
        across = np.abs(p[0] * d[1] - p[1] * d[0])
        t = np.clip(run / reach, 0, 1)
        spine = -7.6 + 0.85 * reach * t - 1.38 * droop * reach * t ** 2
        slope = 0.85 - 2.76 * droop * t
        width = 3.1 * np.sin(np.pi * np.clip(0.16 + 0.84 * t, 0, 1)) ** 0.75
        nick = np.clip(1 - np.abs(((run + across * 0.5) / 3.1) % 1 - 0.5) * 9, 0, 1) * 1.3 * (t > 0.25)
        thick = 0.85 - 0.12 * np.cos((run - across * 0.7) * 3.6)
        blade = np.abs(p[2] - spine + 0.42 * across) / np.sqrt(1.18 + slope ** 2) - thick
        blade = np.maximum.reduce([blade, (across - np.maximum(width - nick, 1.1)) * 0.8, run - reach, -run - 0.5])
        rib = np.maximum.reduce([norm(across, (p[2] - spine - 0.5) / np.sqrt(1 + slope ** 2)) - 0.85, run - reach * 0.93, -run])
        leaves = union(leaves, blade, rib)
    nuts = union(sphere(p, (-2.3, -3.2, -11.6), 2.2), sphere(p, (2.2, -3.1, -12.0), 2.2), sphere(p, (0, 2.9, -11.8), 2.1))
    return [("Fronds and ring", GREEN, smin(leaves, ring(p), 1.0)), ("Trunk", BROWN, trunk), ("Coconuts", "#5b371f", nuts)]


def citrus(p, rind, flesh, pith):
    c, R, h = (0, 0, -15.5), 11.5, 2.6
    whole = disc(p, c, R, h, 1.0)
    r, a = norm(p[0], p[2] - c[2]), np.arctan2(p[2] - c[2], p[0])
    seg = (a / (2 * np.pi) * 9) % 1 - 0.5
    wall = 0.55 - np.abs(np.abs(seg) - 0.5) * 2 * np.pi / 9 * np.maximum(r, 0.1)
    wedge = np.maximum.reduce([r - (R - 2.3), wall, 1.3 - r])
    wedge = both(wedge, np.abs(np.abs(p[1]) - h) - 0.9)
    pulp = both(wedge, whole + 0.05 + 0.12 * np.sin(p[0] * 4) * np.sin(p[2] * 4))
    inner = both(disc(p, c, R - 1.1, h + 1, 0.3), whole)
    return [("Segments", flesh, pulp), ("Pith", pith, inner), ("Rind and ring", rind, smin(whole, ring(p, -5.5), 0.8))]


def lime(p):
    return citrus(p, DARK, LIME, WHITE)


def cherries(p):
    a, b = V(-5.2, 0.2, -23), V(5.6, -0.2, -20.5)
    fruit = None
    for c in (a, b):
        d = sphere(p, c, 5.7)
        d = d + 1.3 * np.exp(-((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2) / 3.2) * (p[2] > c[2])
        fruit = d if fruit is None else smin(fruit, d, 0.5)
    stems = union(
        path(p, bezier((0, 0, -4.5), (-1.2, 0, -11), a + V(0, 0, 4), 8), np.full(8, 1.25)),
        path(p, bezier((0, 0, -4.5), (3.2, 0, -9), b + V(0, 0, 4), 8), np.full(8, 1.25)),
    )
    leaf = ellipsoid((p[0] * 0.87 + p[2] * 0.5, p[1], -p[0] * 0.5 + p[2] * 0.87), (3.2, 0, -7.6), (6.2, 1.5, 2.9))
    vein = np.abs(-p[0] * 0.5 + p[2] * 0.87 + 7.6) - 0.22
    leaf = cut(leaf, both(vein, 1.0 - np.abs(p[1])))
    return [("Fruit", RED, fruit), ("Stems, leaf and ring", GREEN, smin(smin(stems, ring(p), 1.2), leaf, 0.8))]


def olive(p):
    c = (0, 0, -15.5)
    body = ellipsoid(p, c, (7.4, 6.6, 9.4))
    pimento = both(ellipsoid(p, c, (7.7, 6.9, 9.8)), both(norm(p[0], p[2] + 15.5) - 3.0, p[1]))
    lip = both(torus(p, (0, -6.0, -15.5), 3.6, 0.9), p[1])
    pick = capsule(p, (0, 0, -4), (0, 0, -30), 1.15)
    knob = sphere(p, (0, 0, -30), 2.1)
    return [("Pimento", RED, pimento), ("Olive", "#8c9a2b", smin(body, lip, 0.8)), ("Pick and ring", SILVER, union(ring(p, -7), pick, knob))]


def coffee(p):
    c = (0, 0, -16)
    q = (p[0] * 0.95 + (p[2] + 16) * 0.31, p[1], -p[0] * 0.31 + (p[2] + 16) * 0.95)
    body = ellipsoid(q, (0, 0, 0), (8.2, 5.6, 11.6))
    crease = np.abs(q[0] - 1.7 * np.sin(q[2] / 11.6 * np.pi)) - (0.85 + 0.25 * np.cos(q[2] * 0.25))
    groove = both(crease, both(body + 0.0, -(body + 1.8)))
    groove = both(groove, 1.2 - np.abs(q[1]))
    bean = cut(body, both(crease, both(-(body + 1.8), 1.2 - np.abs(q[1]))))
    seam = both(both(crease - 0.15, 1.2 - np.abs(q[1])), both(body + 1.5, -(body + 2.8)))
    return [("Crease", "#2b170d", seam), ("Bean and ring", "#6b3f22", smin(bean, ring(p, -6), 1.0))]


def cactus(p):
    def rib(d, x, y):
        return d + 0.32 * np.cos(8 * np.arctan2(y, x))

    trunk = rib(capsule(p, (0, 0, -9.5), (0, 0, -24), 4.0), p[0], p[1])
    left = union(capsule(p, (-2, 0, -18.5), (-7.6, 0, -18), 2.1), capsule(p, (-7.6, 0, -18), (-7.6, 0, -12.5), 2.2))
    right = union(capsule(p, (2, 0, -15.5), (7.2, 0, -15), 1.9), capsule(p, (7.2, 0, -15), (7.2, 0, -10.6), 2.0))
    body = smin(smin(trunk, left, 1.2), right, 1.2)
    taper = 5.0 + (p[2] + 31) * 0.16
    pot = both(norm(p[0], p[1]) - taper, np.abs(p[2] + 27) - 4.2)
    rim = both(norm(p[0], p[1]) - 6.5, np.abs(p[2] + 23.6) - 1.3)
    flower = sphere(p, (-7.6, 0, -9.9), 1.1)
    for k in range(5):
        t = k * 2 * np.pi / 5
        flower = np.minimum(flower, sphere(p, (-7.6 + 1.5 * np.cos(t), 1.5 * np.sin(t), -10.1), 1.05))
    return [("Flower", "#f06a9b", flower), ("Pot", "#c8643c", union(pot, rim) - 0.25), ("Cactus and ring", TEAL, smin(body, ring(p, -6), 1.0))]


def pineapple(p):
    c = (0, 0, -21)
    body = ellipsoid(p, c, (6.9, 6.9, 9.3))
    a, h = np.arctan2(p[1], p[0]), p[2] - c[2]
    u, v = a * 10 / (2 * np.pi) + h / 5.2, a * 10 / (2 * np.pi) - h / 5.2
    tri = lambda t: np.abs((t % 1) - 0.5) * 2
    body = body + 0.75 * np.maximum(tri(u), tri(v)) ** 3
    crown = capsule(p, (0, 0, -5), (0, 0, -13), 1.9, 2.4)
    for lift, n, out, r in ((-11.8, 7, 6.2, 1.5), (-9.5, 6, 4.6, 1.35)):
        for k in range(n):
            t = 2 * np.pi * (k + (0.5 if n == 6 else 0)) / n
            d = V(np.cos(t), np.sin(t), 0)
            crown = np.minimum(crown, path(p, bezier(V(0, 0, lift), d * out * 0.6 + V(0, 0, lift + 0.8), d * out + V(0, 0, lift + 4.4), 6), np.linspace(r + 0.2, 0.6, 6)))
    leaves = smin(cut(crown, sphere(p, (0, 0, 0), 4.7)), ring(p, -6), 0.6)
    return [("Leaves and ring", GREEN, leaves), ("Fruit", YELLOW, body)]


def chilli(p):
    pts = bezier((0, 0, -12), (6.6, 0, -21), (-5.5, 0, -32), 14)
    t = np.linspace(0, 1, 14)
    pod = path(p, pts, 4.1 * (1 - t ** 2.2) + 0.7)
    cap = both(ellipsoid(p, (0.2, 0, -10.4), (5.4, 5.4, 4.2)), -11.6 - 0.9 * np.cos(5 * np.arctan2(p[1], p[0])) - p[2])
    stem = capsule(p, (0, 0, -4), (0, 0, -8.5), 1.5, 1.8)
    return [("Cap, stem and ring", GREEN, smin(smin(cap, stem, 1.0), ring(p), 0.8)), ("Pod", RED, pod)]


def disco(p):
    c = V(0, 0, -15.5)
    R = 9.6
    x, y, z = (p[i] - c[i] for i in range(3))
    r = np.maximum(norm(x, y, z), 1e-6)
    lat, lon = np.arcsin(np.clip(z / r, -1, 1)), np.arctan2(y, x)
    rows = 11
    row = np.floor((lat / np.pi + 0.5) * rows)
    mid = (row + 0.5) / rows * np.pi - np.pi / 2
    count = np.maximum(np.round(2 * rows * np.cos(mid)), 4)
    flat = np.pi / rows / 2
    dl = lat - mid
    do = ((lon / (2 * np.pi) * count) % 1 - 0.5) * 2 * np.pi / count
    # Each tile is flat, and sits proud of the grout between tiles.
    face = r * np.cos(np.minimum(np.hypot(dl, do * np.cos(mid)), 0.5)) - R
    gap = 0.34 - r * np.minimum(flat - np.abs(dl), (np.pi / count - np.abs(do)) * np.cos(mid))
    tiles = both(np.maximum(face, gap), R - 1.4 - r)
    core = both(r - (R - 0.55), -np.inf * np.ones_like(r))
    cap = both(norm(x, y) - 2.6, np.abs(p[2] + 6.2) - 1.0)
    return [("Mirror tiles", "#d5dae2", tiles), ("Core, cap and ring", "#5a5e66", union(core, cap, ring(p, -7)))]


def moth(p):
    ax = np.abs(p[0])
    q = (ax, p[1], p[2])

    def wing(c, r, tilt):
        ca, sa = np.cos(tilt), np.sin(tilt)
        u, v = ax - c[0], p[2] - c[1]
        d = norm((u * ca + v * sa) / r[0], (-u * sa + v * ca) / r[1])
        edge = (d - 1) * min(r)
        scallop = 0.28 * np.cos(9 * np.arctan2(v, u))
        return edge + scallop, norm(u, v)

    upper, _ = wing((7.8, -12.2), (8.4, 5.4), 0.5)
    lower, _ = wing((5.8, -20.6), (5.6, 5.2), -0.6)
    outline = np.minimum(upper, lower)
    plate = both(outline, np.abs(p[1]) - 1.3)
    face = 1.3 - np.abs(p[1])
    # Raised rays in the wings, a nod to the starburst on the can.
    rays = None
    for (cx, cz), edge in (((3.6, -13.6), upper), ((3.0, -18.8), lower)):
        a = np.arctan2(p[2] - cz, ax - cx)
        rr = norm(ax - cx, p[2] - cz)
        beam = (0.5 - np.abs(((a / (2 * np.pi) * 18) % 1) - 0.5) * 2) * 2 * np.pi / 36 * rr
        d = np.maximum.reduce([-beam, edge + 1.0, 1.6 - rr, np.abs(p[1]) - 1.75, 0.9 - np.abs(p[1])])
        rays = d if rays is None else np.minimum(rays, d)
    body = union(ellipsoid(p, (0, 0, -18), (2.2, 2.6, 7.6)), ellipsoid(p, (0, 0, -11.5), (2.7, 2.8, 3.4)))
    head = sphere(p, (0, 0, -7.6), 2.2)
    antenna = path(q, bezier((0.8, 0, -7), (3.4, 0, -5.4), (6.2, 0, -4.6), 6), np.linspace(0.95, 0.85, 6))
    dark = union(smin(smin(body, head, 1), plate, 0.6), antenna, ring(p, -6))
    return [("Wing rays", WHITE, rays), ("Body, wings and ring", BLACK, dark)]


CHARMS = dict(palm=palm, lime=lime, cherries=cherries, olive=olive, coffee=coffee, cactus=cactus,
              pineapple=pineapple, chilli=chilli, disco=disco, moth=moth)


# ---- meshing and files -------------------------------------------------------------------------
def solids(field):
    axes = [np.arange(-19, 19.01, STEP), np.arange(-13, 13.01, STEP), np.arange(-35, 6.01, STEP)]
    p = np.meshgrid(*axes, indexing="ij")
    taken = None
    for name, colour, d in field(p):
        d = np.nan_to_num(d, neginf=-50, posinf=50)
        # Carve out what earlier parts already fill, so no two filaments claim the same space.
        d_own = d if taken is None else np.maximum(d, -taken)
        taken = d if taken is None else np.minimum(taken, d)
        # A sample exactly on the surface makes zero-size triangles that break the mesh open.
        d_own = np.where(np.abs(d_own) < 0.004, 0.004, d_own)
        v, f, _, _ = marching_cubes(np.pad(d_own, 1, constant_values=5.0), 0, spacing=(STEP,) * 3)
        v = v + np.array([a[0] - STEP for a in axes])
        mesh = trimesh.Trimesh(v, f[:, ::-1])
        if mesh.volume < 0:
            mesh.invert()
        keep = [b for b in mesh.split(only_watertight=True) if b.volume > 0.4]  # drop slivers too small to print
        if not keep:
            raise SystemExit(f"{name}: nothing printable was left (closed: {mesh.is_watertight}, volume {mesh.volume:.1f})")
        yield name, colour, trimesh.util.concatenate(keep)


def print_mesh(mesh):
    """Fewer triangles without opening the surface; accurate to 0.02 mm."""
    solid = manifold3d.Manifold(manifold3d.Mesh64(np.asarray(mesh.vertices, float), np.asarray(mesh.faces, np.uint64)))
    assert solid.status() == manifold3d.Error.NoError, solid.status()
    out = solid.simplify(0.02).to_mesh64()
    return trimesh.Trimesh(out.vert_properties[:, :3], out.tri_verts, process=False)


def simplify(mesh, faces):
    if len(mesh.faces) <= faces:
        return mesh
    v, f = fast_simplification.simplify(mesh.vertices, mesh.faces, 1 - faces / len(mesh.faces), agg=4)
    return trimesh.Trimesh(v, f)


def srgb(h):
    c = [int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1.0]


def write_glb(parts, file):
    scene = trimesh.Scene()
    for name, colour, m in parts:
        m = simplify(m, max(1500, min(9000, len(m.faces) // 6)))
        m.visual = trimesh.visual.TextureVisuals(
            material=trimesh.visual.material.PBRMaterial(name=name, baseColorFactor=srgb(colour), metallicFactor=0.0, roughnessFactor=0.5)
        )
        m.vertex_normals  # make sure normals are exported
        scene.add_geometry(m, node_name=name, geom_name=name)
    file.write_bytes(scene.export(file_type="glb", include_normals=True))


def write_3mf(title, parts, file):
    objs, n = [], len(parts) + 1
    for i, (name, _, m) in enumerate(parts):
        vs = "".join('<vertex x="%.4f" y="%.4f" z="%.4f"/>' % tuple(v) for v in m.vertices)
        ts = "".join('<triangle v1="%d" v2="%d" v3="%d"/>' % tuple(t) for t in m.faces)
        objs.append(f'<object id="{i+1}" name="{name}" type="model" pid="100" pindex="{i}"><mesh><vertices>{vs}</vertices><triangles>{ts}</triangles></mesh></object>')
    low = min(m.bounds[0][2] for _, _, m in parts)
    model = (
        '<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">'
        f'<metadata name="Title">{title}</metadata><resources><basematerials id="100">'
        + "".join(f'<base name="{n_}" displaycolor="{c.upper()}FF"/>' for n_, c, _ in parts)
        + "</basematerials>" + "".join(objs)
        + f'<object id="{n}" name="{title}" type="model"><components>' + "".join(f'<component objectid="{i+1}"/>' for i in range(len(parts)))
        + f'</components></object></resources><build><item objectid="{n}" transform="1 0 0 0 1 0 0 0 1 90 90 {-low:.4f}"/></build></model>'
    )
    meta = lambda k, v: f'<metadata key="{k}" value="{v}"/>'
    settings = f'<?xml version="1.0" encoding="UTF-8"?><config><object id="{n}">{meta("name", title)}{meta("extruder", 1)}' + "".join(
        f'<part id="{i+1}" subtype="normal_part">{meta("name", nm)}{meta("extruder", i+1)}</part>' for i, (nm, _, _) in enumerate(parts)) + "</object></config>"
    project = dict(filament_colour=[c.upper() for _, c, _ in parts], filament_type=["PLA"] * len(parts), filament_settings_id=["Generic PLA"] * len(parts), layer_height="0.10", enable_support="1")
    files = {
        "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="application/xml"/></Types>',
        "_rels/.rels": '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
        "3D/3dmodel.model": model, "Metadata/model_settings.config": settings, "Metadata/project_settings.config": json.dumps(project),
    }
    with zipfile.ZipFile(file, "w", zipfile.ZIP_DEFLATED) as z:
        for name, text in files.items():
            z.writestr(zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)), text, zipfile.ZIP_DEFLATED)


def build(key):
    parts = list(solids(CHARMS[key]))
    printable = [(n, c, print_mesh(m)) for n, c, m in parts]
    for n, _, m in printable:
        assert m.is_watertight, f"{key}: {n} is not closed"
    whole = trimesh.util.concatenate([m for _, _, m in parts])
    write_glb(parts, WEB / f"{key}.glb")
    write_3mf(f"Charm - {key}", printable, PRINT / f"{key}.3mf")
    size, com = whole.extents.round(1).tolist(), whole.center_mass.round(1).tolist()
    return f"{key:10} {size} mm  centre {com}  glb {(WEB / f'{key}.glb').stat().st_size // 1024} KB  pieces {[(n, m.body_count) for n, _, m in printable]}"


if __name__ == "__main__":
    WEB.mkdir(parents=True, exist_ok=True)
    PRINT.mkdir(parents=True, exist_ok=True)
    with Pool(min(4, os.cpu_count() or 1)) as pool:
        for line in pool.imap(build, sys.argv[1:] or list(CHARMS)):
            print(line, flush=True)
