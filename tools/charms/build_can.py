"""The can the browser shows: apps/web/public/keyring/can.glb

A light stand-in drawn from the can's overall dimensions. It is only ever looked at. The print
file is built from the approved prototype instead (see packages/pipeline/src/providers/keyring).

Meshes: `label` (gets the artwork), `inside` (the lever pocket), `metal`.
"""
from pathlib import Path

import numpy as np
import trimesh
from manifold3d import CrossSection, Manifold

OUT = Path(__file__).resolve().parents[2] / "apps/web/public/keyring/can.glb"
SEG = 144

profile = [(0, 0), (12.1, 0), (12.55, 0.2), (13.0, 1.15), (13.7, 2.0), (13.9, 2.4), (14, 3.4), (14, 44.6), (13.8, 45.4),
           (13.0, 46.9), (12.7, 47.7), (12.95, 48.1), (12.95, 48.9), (12.75, 49.3), (12.5, 49.4), (11.8, 49.4),
           (11.5, 49.15), (11.4, 48.4), (11.2, 48.25), (0, 48.25)]
poly = lambda pts: CrossSection.non_zero([np.array(pts, float)])
can = Manifold.revolve(poly(profile), SEG)

# Lever pocket: a round-backed slot whose roof opens outwards, with a blade left underneath.
slot = CrossSection.circle(10, 96).translate((0, 8.7)) + CrossSection.square((20, 20)).translate((-10, 8.7))
roof = poly([(-30, 1.7), (30, 1.7), (30, 20), (21.7, 18), (11.55, 7.85), (-30, 7.85)]).extrude(60).translate((0, 0, -30))
roof = roof.transform(np.array([[0, 0, 1, 0], [1, 0, 0, 0], [0, 1, 0, 0]], float))  # (y, z) section swept along x
can = can - (slot.extrude(30) ^ roof)
blade = Manifold.revolve(poly([(0, 0), (12.3, 0), (12.7, 0.3), (12.5, 0.8), (10.4, 1.7), (0, 1.7)]), SEG).translate((0, 3.8, 0))
can = can + blade

# Hanging loop with its small foot, copying a ring pull.
arch = CrossSection.square((9.4, 4)).translate((-4.7, 47.9)) + CrossSection.circle(4.7, 72).translate((0, 51.87))
arch = arch - CrossSection.circle(2.2, 48).translate((0, 51.87))
plate = arch.extrude(4.2).rotate((90, 0, 0)).translate((0, 9.92, 0))
foot = CrossSection.square((9.4, 9.5)).translate((-4.7, -1.97)) - CrossSection.circle(2.1, 48).translate((0, 1.9)).scale((1.25, 1))
loop = plate + foot.extrude(1.4).translate((0, 0, 48.03))


def tri(m):
    q = m.to_mesh64()
    return trimesh.Trimesh(q.vert_properties[:, :3], q.tri_verts, process=False)


upper, foot_end = can.split_by_plane((0, 0, 1), 3.5)
top, band = upper.split_by_plane((0, 0, 1), 44.6)
band = tri(band)
c = band.triangles_center
flat = np.abs(band.face_normals[:, 2]) > 0.99
outer = (np.hypot(c[:, 0], c[:, 1]) > 13.8) & ~flat
cap = flat & ((np.abs(c[:, 2] - 3.5) < 1e-6) | (np.abs(c[:, 2] - 44.6) < 1e-6))
pick = lambda keep: band.submesh([np.nonzero(keep)[0]], append=True)
scene = trimesh.Scene()
for name, mesh in dict(label=pick(outer), inside=pick(~outer & ~cap), metal=tri(top + foot_end + loop)).items():
    scene.add_geometry(mesh, node_name=name, geom_name=name)
    print(name, len(mesh.faces), mesh.bounds.round(2).tolist())
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_bytes(scene.export(file_type="glb", include_normals=False))
print(OUT.stat().st_size // 1024, "KB")
