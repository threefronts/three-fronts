# First pass of the team* material (see team.py) on the faction Meshy sources: one rule per model picks the faces that take the
# player colour; hand corrections in Blender come after.
# blender -b --factory-startup --python scripts/blender/seed_team.py -- <meshy dir> [key ...]
# Each run reads the untouched source from <dir>/orig/ (saved there on the first run) and rewrites <dir>/<file>.glb, so rerunning a
# model drops its hand corrections. Keys are substrings of the file names below (also in <dir>/vehicles/).
import bpy, sys, os, glob
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

SRC, *KEYS = sys.argv[sys.argv.index('--') + 1:]
LOW_POLY = 100000
UP, DIRS = Vector((0, 0, 1)), [Vector(d) for d in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0))]


class Model:
    def __init__(self, o):
        me = o.data; self.me = me
        self.v = np.array([v.co[:] for v in me.vertices]); lo, hi = self.v.min(0), self.v.max(0); self.lo, self.ext = lo, hi - lo
        self.c = np.array([p.center[:] for p in me.polygons]); self.n = np.array([p.normal[:] for p in me.polygons])
        self.s = (self.c - lo) / self.ext
        self.fmin = np.array([self.v[list(p.vertices), 2].min() for p in me.polygons]); self.zmin = (self.fmin - lo[2]) / self.ext[2]
        self.bvh = BVHTree.FromPolygons([v[:] for v in self.v], [p.vertices[:] for p in me.polygons]); self._cache = {}

    def origin(self, i): return Vector(self.c[i]) + Vector(self.n[i]) * 1e-3 * self.ext.max()

    def ray(self, name, test):
        if name not in self._cache: self._cache[name] = np.array([test(i) for i in range(len(self.c))])
        return self._cache[name]

    def sky(self):
        # nothing above the face: what the top-down camera sees
        return self.ray('sky', lambda i: self.bvh.ray_cast(self.origin(i), UP)[0] is None)

    def rim(self, lo, hi):
        # parapet ring: faces in the [lo, hi] height share that see out sideways and whose outside drops below the band
        def outer(i):
            if self.zmin[i] < lo or self.s[i, 2] > hi: return False
            o, n = self.origin(i), Vector(self.n[i])
            def off_roof(d):
                hit = self.bvh.ray_cast(o + d * 0.04 * self.ext[:2].max(), -UP)[0]
                return hit is None or hit.z < self.lo[2] + (lo - 0.03) * self.ext[2]
            return any(self.bvh.ray_cast(o, d)[0] is None and off_roof(d) for d in DIRS if d.dot(n) > -0.3)
        return self.ray(f'rim{lo}{hi}', outer)

    def side_line(self, lo, hi, ax=1, up=0.6, outer=0):
        # stripe along the flanks (facing ±Y, or ±X for sources lying sideways): outward faces in the [lo, hi] height share with nothing beside them;
        # up raises how square to the side a face must be, outer keeps only faces this close to the widest point of the band (not inner deck walls)
        band = (self.s[:, 2] > lo) & (self.s[:, 2] < hi); off = self.s[:, ax] - 0.5; edge = np.where(off < 0, off[band].min(), off[band].max())
        cand = (np.abs(self.n[:, ax]) > up) & band & (off / edge >= outer); out = np.zeros(len(cand), bool)
        for i in np.flatnonzero(cand): d = Vector((0, 0, 0)); d[ax] = np.sign(self.n[i, ax]); out[i] = self.bvh.ray_cast(self.origin(i), d)[0] is None
        return out

    def muzzle(self, lo, hi, length=0.05, ax=0, w=1):
        # barrel tip: the barrel points to -X (or -Y with ax=1); the tip is the far end of what lies in the barrel's height band
        # (and within w of the centre line), so guns that stop short of the hull front (AA) still get theirs
        band = (self.s[:, 2] > lo) & (self.s[:, 2] < hi) & (np.abs(self.s[:, 1 - ax] - 0.5) < w)
        return band & (self.s[:, ax] < self.s[band, ax].min() + length)

    def border(self, faces, width):
        # faces within width (share of their own footprint) of the outline of the given faces
        xy = self.c[faces][:, :2]; lo, hi = xy.min(0), xy.max(0); e = (self.c[:, :2] - lo) / (hi - lo)
        return faces & (np.minimum(e, 1 - e).min(1) < width)

    def span(self):
        # signed position along the wing (Y, as vehicles_glb.py fits 'span'), -1 .. 1
        return self.s[:, 1] * 2 - 1


def roof(m, above, up=0.5): return m.sky() & (m.n[:, 2] > up) & (m.s[:, 2] > above)


RULES = {
    # buildings
    'HQ1': lambda m: m.rim(0.40, 0.475),
    'HQ5': lambda m: m.border(roof(m, 0.5), 0.07),
    'BARR3': lambda m: m.border(roof(m, 0.5), 0.07),
    'HQ6': lambda m: m.border(roof(m, 0.7), 0.05),  # the kasbah roofs (buildings_glb.py CROP)
    # neutral houses: the whole roof shows who garrisons them, as on the other neutral buildings
    'EUHOUSE1': lambda m: roof(m, 0.45, 0.3),
    'EUHOUSE2': lambda m: roof(m, 0.45, 0.3),
    'EUHOUSE3': lambda m: roof(m, 0.45, 0.3),
    'BARR2': lambda m: roof(m, 0.6, 0.3),
    'FACT5': lambda m: roof(m, 0.955, 0.3),
    'BUNK4': lambda m: roof(m, 0.8, 0.7),
    'FLAK1': lambda m: (m.n[:, 2] > 0.6) & (m.s[:, 2] < 0.45) & (np.hypot(m.s[:, 0] - 0.5, m.s[:, 1] - 0.5) > 0.36),
    'PAD5': lambda m: m.border((m.n[:, 2] > 0.8) & (m.s[:, 2] < 0.2), 0.04),
    'TOWER3': lambda m: roof(m, 0.82, 0.3),
    # tanks: a stripe along the hull flanks just under the deck share used by vehicles_glb.py TANKS, and the barrel tip (its barrel_z)
    'M1A2_Abrams': lambda m: m.side_line(0.40, 0.48) | m.muzzle(0.38, 0.6),
    'Shadow_Vanguard': lambda m: m.side_line(0.37, 0.45) | m.muzzle(0.52, 0.62),
    'Military_Tank_': lambda m: m.side_line(0.40, 0.48) | m.muzzle(0.65, 0.9),
    'Rustbound_Battle_Tank': lambda m: m.side_line(0.40, 0.48, up=0.8, outer=0.75) | m.muzzle(0.55, 0.8),
    'Tunguska': lambda m: m.side_line(0.38, 0.43, up=0.8, outer=0.9) | m.muzzle(0.58, 0.7, 0.08),
    'AI_Tank_2026': lambda m: m.side_line(0.36, 0.41, up=0.8, outer=0.9) | m.muzzle(0.72, 0.84, 0.08, w=0.12),
    'M109A6': lambda m: m.side_line(0.26, 0.31, ax=0, up=0.8, outer=0.9) | m.muzzle(0.35, 0.6, 0.04, ax=1),  # lies along Y (vehicles_glb.py yaw)
    'Mlrs_2026': lambda m: m.side_line(0.42, 0.48, up=0.8, outer=0.85),
    'Armored_Sentinel': lambda m: m.side_line(0.38, 0.45, up=0.8, outer=0.9),
    'Voxel_Military_Jeep': lambda m: m.side_line(0.45, 0.52, up=0.8, outer=0.9),
    'zhiguli': lambda m: m.side_line(0.33, 0.40, up=0.8, outer=0.9),
    # helicopters: a line along both flanks of the fuselage and tail boom, like the cars
    'Steel_Viper': lambda m: m.side_line(0.42, 0.5),
    'Combat_Helicopter': lambda m: m.side_line(0.38, 0.46),
    'Desert_Camouflage_Attack': lambda m: m.side_line(0.42, 0.5),
    'Chinook': lambda m: m.side_line(0.42, 0.49),  # a line along both flanks, like the cars
    # cars: a stripe along both flanks above the wheels; the dozer keeps its cab roof
    'Mrap_Armored': lambda m: m.side_line(0.5, 0.58),
    'humvee_beige': lambda m: m.side_line(0.48, 0.56),
    'rusty_Toyota': lambda m: m.side_line(0.56, 0.66, ax=0),  # lies along Y (vehicles_glb.py YAW)
    'Military_cargo_truck': lambda m: m.side_line(0.5, 0.58),
    'Bulldozer_Majesty': lambda m: roof(m, 0.85),
    'Desert_Sentinel': lambda m: m.side_line(0.12, 0.16),
    # aircraft: wingtips
    'B_2_Spirit': lambda m: (m.n[:, 2] > 0.3) & (np.abs(m.span()) > 0.45),
    'b52': lambda m: (m.n[:, 2] > 0.3) & (np.abs(m.span()) > 0.6),
    'C_130': lambda m: (m.n[:, 2] > 0.3) & (np.abs(m.span()) > 0.6),
    'Silent_Sentinel': lambda m: (m.n[:, 2] > 0.3) & (np.abs(m.span()) > 0.6),
}


def source(key):
    hits = [f for d in (SRC, os.path.join(SRC, 'vehicles')) for f in glob.glob(os.path.join(d, '*.glb')) if key in os.path.basename(f)]
    if len(hits) != 1: raise SystemExit(f'{key}: {len(hits)} source files match')
    return hits[0]


for key in KEYS or RULES:
    path = source(key); orig = os.path.join(os.path.dirname(path), 'orig', os.path.basename(path))
    if not os.path.exists(orig): os.makedirs(os.path.dirname(orig), exist_ok=True); os.replace(path, orig)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=orig)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    for o in meshes: o.data = o.data.copy(); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix()
    o = meshes[0]
    if len(meshes) > 1:
        with bpy.context.temp_override(active_object=o, selected_editable_objects=meshes): bpy.ops.object.join()
    for x in list(bpy.data.objects):
        if x is not o: bpy.data.objects.remove(x)
    if len(o.data.polygons) < LOW_POLY:
        # big source triangles make a jagged stripe: split them so the band follows its height limits
        with bpy.context.temp_override(active_object=o, object=o):
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.subdivide(number_cuts=3); bpy.ops.object.mode_set(mode='OBJECT')
    team = RULES[key](Model(o))
    o.data.materials.append(bpy.data.materials.new('team')); slot = len(o.data.materials) - 1
    for i in np.flatnonzero(team): o.data.polygons[i].material_index = slot
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_image_format='AUTO', export_yup=True)
    print('TEAM', key, int(team.sum()), 'of', len(team))
