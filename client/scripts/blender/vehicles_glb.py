# Builds public/models/vehicles.glb from Meshy community models (CC0).
# blender -b --factory-startup --python scripts/blender/vehicles_glb.py -- <meshy vehicle dir> <out.glb> [preview dir]
# Models whose source is missing from the dir (or not in ONLY=name,...) are kept as they are in an existing <out.glb>.
# Game frame (Blender side): forward +X, up +Z, ground at z = 0; glTF export turns +Z into +Y.
import bpy, sys, os, glob, math, re
import numpy as np
from mathutils import Matrix
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from team import mark_team, team_lookup

SRC, OUT, *PREVIEW = sys.argv[sys.argv.index('--') + 1:]

# hull + turret models, exported as <name>_hull and <name>_turret. deck/ring are fractions of the source model (height, length/width);
# the barrel points to -X in the source, after turning it by yaw degrees; barrel_w is the half width of the barrel band (share of the
# width); 'elevate' marks the barrel faces with a "barrel" material that the renderer raises around barrelX/Y (turret frame)
TANKS = {
    'tank_aegis': dict(file='*M1A2_Abrams*', width=2.6, deck=0.5, ring_x=0.15, ring_r=0.52, barrel_z=(0.38, 0.6)),
    'tank_dominion': dict(file='*Shadow_Vanguard*', width=2.8, deck=0.47, ring_x=0.05, ring_r=0.4, barrel_z=(0.52, 0.62)),
    'tank_militia': dict(file='*Rustbound_Battle_Tank*', width=2.4, deck=0.45, ring_x=0.1, ring_r=0.45, barrel_z=(0.5, 0.75)),
    'how_aegis': dict(file='*M109A6*', yaw=-90, width=2.4, deck=0.4, ring_x=0.1, ring_r=0.5, barrel_z=(0.42, 0.62), elevate=True),
    'aa_dominion': dict(file='*Tunguska*', width=2.4, deck=0.48, ring_x=-0.02, ring_r=0.6, barrel_z=(0.5, 0.75), barrel_w=0.5, elevate=True),
    'hunter': dict(file='*AI_Tank_2026*', width=2.5, deck=0.58, ring_x=0.07, ring_r=0.55, barrel_z=(0.55, 0.8)),
}
# multiple rocket launcher: the pod (behind gun_from of the length, above bed of the height) is laid flat on the bed and hinged at
# its rear, pointing forward; the renderer raises it around that hinge like the Scud erector
MLRS = dict(file='*Mlrs_2026*', length=6.0, gun_from=0.5, bed=0.4)
HELIS = {
    'aegis': dict(file='*Steel_Viper*', length=7.6, cut=0.2),
    'dominion': dict(file='*Combat_Helicopter*', length=7.6, cut=0.3),
    'militia': dict(file='*Desert_Camouflage_Attack*', length=7.2, cut=0.14),
}
# Scud TEL: the erector becomes the "gun", hinged at the rear of the bed and laid flat along the truck; the missile (a cylinder of
# missile_r * length around the nose axis, from missile_from * height up) is its own part in the same frame
SCUD = dict(file='*Desert_Sentinel*', length=6.6, gun_from=0.78, bed=0.13, missile_r=0.052, missile_from=0.06)
# whole-body models: (file, fit 'length' along X or 'span' along Y, metres, triangles, ground (wheels at 0) or centred (aircraft))
RIGID = {
    'apc': ('*Mrap_Armored*', 'length', 4.7, 11000, True), 'jeep_aegis': ('*humvee_beige*', 'length', 3.8, 11000, True), 'jeep_militia': ('*rusty_Toyota*', 'length', 3.8, 9600, True),
    'truck': ('*Military_cargo_truck*', 'length', 5.0, 11000, True), 'dozer': ('*Bulldozer_Majesty*', 'length', 4.2, 12800, True), 'bomber_aegis': ('*B_2_Spirit*', 'span', 17.0, 4800, False), 'bomber': ('*b52*', 'span', 16.0, 6400, False),
    'drone': ('*Silent_Sentinel*', 'span', 8.0, 4000, False), 'cargo': ('*C_130*', 'span', 18.0, 6400, False),
    'jeep_dominion': ('*Voxel_Military_Jeep*', 'length', 3.5, 11000, True), 'apc_dominion': ('*Armored_Sentinel*', 'length', 5.4, 11000, True),
    'vbied': ('*zhiguli*', 'length', 3.4, 9600, True),
}
# the busy bulldozer reads cleaner coarse, the thin rusted pickup panels shred fine
VOXELS_PER_LENGTH = {'jeep_aegis': 300, 'jeep_militia': 200, 'truck': 300, 'dozer': 160}
YAW = {'jeep_militia': -90}
HULL_TRIS, TURRET_TRIS, HELI_TRIS, MISSILE_TRIS = 11000, 4800, 11000, 2400
LOD_SHARE = 0.3
ONLY = set(filter(None, os.environ.get('ONLY', '').split(',')))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, rgb):
    m = bpy.data.materials.new(name); m.diffuse_color = (*rgb, 1); m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*rgb, 1)
    return m


def has(pattern, name): return (not ONLY or name in ONLY) and bool(glob.glob(os.path.join(SRC, pattern + '.glb')))


def load(pattern, yaw=0):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glob.glob(os.path.join(SRC, pattern + '.glb'))[0])
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [x for x in new if x.type == 'MESH']
    for x in meshes: x.data = x.data.copy(); x.data.transform(x.matrix_world); x.parent = None; x.matrix_world = Matrix()
    o = meshes[0]
    if len(meshes) > 1:
        with bpy.context.temp_override(active_object=o, selected_editable_objects=meshes): bpy.ops.object.join()
    for x in new:
        if x is not o and x.name in bpy.data.objects: bpy.data.objects.remove(x)
    if yaw: o.data.transform(Matrix.Rotation(math.radians(yaw), 4, 'Z'))
    return o


def texture_sampler(o):
    from mathutils import Vector
    from mathutils.geometry import barycentric_transform
    img = next(l.from_node.image for m in o.data.materials if m and m.node_tree for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'
               for l in n.inputs['Base Color'].links if l.from_node.type == 'TEX_IMAGE')
    w, h = img.size; px = np.array(img.pixels[:]).reshape(h, w, 4)[:, :, :3]; px = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4)
    uv = o.data.uv_layers.active.data
    corners = [[(o.data.vertices[o.data.loops[i].vertex_index].co.copy(), Vector((*uv[i].uv, 0))) for i in p.loop_indices[:3]] for p in o.data.polygons]
    bvh = BVHTree.FromPolygons([v.co[:] for v in o.data.vertices], [p.vertices[:] for p in o.data.polygons])
    def sample(point):
        hit, _, fi, _ = bvh.find_nearest(point); (a, ua), (b, ub), (c, uc) = corners[fi]
        u, v, _ = barycentric_transform(hit, a, b, c, ua, ub, uc)
        return px[int(v * h) % h, int(u * w) % w]
    sample.team = team_lookup(o)
    return sample


def remesh(o, voxel):
    # voxel remesh fuses Meshy's loose shells; smoothing its stair-steps lets the decimator keep the silhouette instead of shredding it
    rm = o.modifiers.new('r', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = voxel
    with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply(modifier='r')
    sm = o.modifiers.new('s', 'SMOOTH'); sm.factor = 0.5; sm.iterations = 4
    with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply(modifier='s')


def simplify(o, tris):
    o.data.calc_loop_triangles(); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / len(o.data.loop_triangles))
    with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply(modifier='d')


def drop_specks(o, share=0.005):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); seen, kill = set(), []
    for f in bm.faces:
        if f.index in seen: continue
        island, stack = [], [f]; seen.add(f.index)
        while stack:
            g = stack.pop(); island.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen: seen.add(h.index); stack.append(h)
        if len(island) < max(24, share * len(bm.faces)): kill += island
    bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(o.data); bm.free()


def straight_stripe(o, is_team):
    # a narrow source stripe lands on few, large decimated faces as wedges: cut the mesh at the stripe's lower and upper edge (from the
    # flank faces under it) so only the faces between the cuts take it; parts without a flank stripe (turret tips) keep the plain lookup
    import bmesh
    side = [p.center.z for p in o.data.polygons if abs(p.normal.y) > 0.5 and is_team(p.center)]
    if len(side) < 8: return is_team
    lo, hi = np.percentile(side, [10, 90])
    bm = bmesh.new(); bm.from_mesh(o.data)
    for z in (lo, hi): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, 1))
    bm.to_mesh(o.data); bm.free()
    return lambda c: lo <= c[2] <= hi and is_team(c)


def bake(o, sample, name):
    team = sample.team and straight_stripe(o, sample.team)
    # averaging the vertex with its faces keeps single-texel specks out of the vertex colour
    pts = [[v.co] for v in o.data.vertices]
    for p in o.data.polygons:
        for vi in p.vertices: pts[vi].append(p.center)
    rgb = np.array([np.mean([sample(q) for q in qs], 0) for qs in pts])
    o.data.materials.clear(); o.data.materials.append(material(f'{name}_Body', (1, 1, 1)))
    o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[rgb, np.ones(len(rgb))].astype(np.float32).ravel())
    mark_team(o, team)


def verts(o): return np.array([v.co[:] for v in o.data.vertices])
def set_verts(o, a): o.data.vertices.foreach_set('co', a.astype(np.float32).ravel()); o.data.update()


def split(o, select):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    keep = [f for f in bm.faces if not select(np.array(f.calc_center_median()[:]))]
    bmesh.ops.delete(bm, geom=keep, context='FACES')
    part = bpy.data.meshes.new(o.name + '_part'); bm.to_mesh(part); bm.free()
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if select(np.array(f.calc_center_median()[:]))], context='FACES'); bm.to_mesh(o.data); bm.free()
    p = bpy.data.objects.new(o.name + '_part', part); scene.collection.objects.link(p)
    return p


out = []
for key, t in TANKS.items():
    if not has(t['file'], key): continue
    o = load(t['file'], t.get('yaw', 0)); sample = texture_sampler(o)
    v = verts(o); remesh(o, (v[:, 0].max() - v[:, 0].min()) / 260)
    v = verts(o); W = v[:, 1].max() - v[:, 1].min(); H = v[:, 2].max() - v[:, 2].min(); z0 = v[:, 2].min()
    L = v[:, 0].max() - v[:, 0].min(); x0 = v[:, 0].min()
    deck, ring = z0 + t['deck'] * H, np.array([t['ring_x'], (v[:, 1].max() + v[:, 1].min()) / 2])
    bz = (z0 + t['barrel_z'][0] * H, z0 + t['barrel_z'][1] * H)
    def is_barrel(c): return c[0] < ring[0] - 0.3 * W and bz[0] < c[2] < bz[1] and abs(c[1] - ring[1]) < t.get('barrel_w', 0.1) * W
    def is_turret(c): return (c[2] > deck and np.hypot(*(c[:2] - ring)) < t['ring_r'] * W) or is_barrel(c)
    turret = split(o, is_turret); hull = o
    for part, tris, name in ((hull, HULL_TRIS, f'{key}_hull'), (turret, TURRET_TRIS, f'{key}_turret')):
        simplify(part, tris); drop_specks(part); bake(part, sample, name); part.name = name
    if t.get('elevate'):
        # barrel faces elevate; a team tip on them becomes "team_barrel" so it keeps the player colour and moves with the barrel
        me = turret.data; base = len(me.materials); team = {i for i, m in enumerate(me.materials) if m.name.startswith('team')}
        for n in ('barrel', 'team_barrel'): m = me.materials[0].copy(); m.name = n; me.materials.append(m)
        for p in me.polygons:
            if is_barrel(np.array(p.center[:])): p.material_index = base + (p.material_index in team)
    s = t['width'] / W
    # pivot = turret ring centre at deck height; hull keeps ground at 0 with the ring over the origin
    for part in (hull, turret):
        pv = verts(part); pv[:, 0] -= ring[0]; pv[:, 1] -= ring[1]; pv[:, 2] -= z0
        set_verts(part, np.stack([-pv[:, 0], -pv[:, 1], pv[:, 2]], 1) * s)
    tv = verts(turret); tv[:, 2] -= (deck - z0) * s; set_verts(turret, tv)
    hull['turretY'] = round(float((deck - z0) * s), 3)
    if t.get('elevate'):
        bv = tv[[vi for p in turret.data.polygons if 'barrel' in turret.data.materials[p.material_index].name for vi in p.vertices]]
        turret['barrelX'], turret['barrelY'] = round(float(bv[:, 0].min()), 3), round(float(np.median(bv[:, 2])), 3)
    out += [hull, turret]
    print('TANK', key, 'hull', len(hull.data.polygons), 'turret', len(turret.data.polygons), 'turretY', hull['turretY'], {k: turret[k] for k in ('barrelX', 'barrelY') if k in turret})

for fac, h in HELIS.items():
    if not has(h['file'], f'heli_{fac}'): continue
    o = load(h['file']); sample = texture_sampler(o)
    v = verts(o); L = v[:, 0].max() - v[:, 0].min(); remesh(o, L / 300); v = verts(o)
    top = v[:, 2].max()
    H = top - v[:, 2].min(); x0, x1 = np.percentile(v[:, 0], [2, 98]); band = v[(v[:, 2] > top - 0.2 * H) & (v[:, 0] > x0 + 0.2 * (x1 - x0)) & (v[:, 0] < x1 - 0.2 * (x1 - x0))][:, :2]
    hist, xe, ye = np.histogram2d(band[:, 0], band[:, 1], bins=40); i, j = np.unravel_index(hist.argmax(), hist.shape)
    hub = np.array([(xe[i] + xe[i + 1]) / 2, (ye[j] + ye[j + 1]) / 2]); r = np.hypot(*(v[:, :2] - hub).T)
    hub_z = np.median(v[(r > 0.25 * L) & (v[:, 2] > top - 0.2 * H)][:, 2])
    body_r = 0.07 * L
    rotor = split(o, lambda c: c[2] > top - h['cut'] * H and np.hypot(*(c[:2] - hub)) > body_r and not (c[0] < hub[0] - 0.35 * L and abs(c[1] - hub[1]) < 0.05 * L))
    bpy.data.objects.remove(rotor)
    simplify(o, HELI_TRIS); drop_specks(o); bake(o, sample, f'heli_{fac}'); o.name = f'heli_{fac}'
    s = h['length'] / L
    pv = verts(o); pv[:, 0] -= hub[0]; pv[:, 1] -= hub[1]; pv[:, 2] -= hub_z
    pv = np.stack([-pv[:, 0], -pv[:, 1], pv[:, 2]], 1) * s
    set_verts(o, pv)
    o['rotorY'] = 0.0; o['tailX'] = round(float(pv[:, 0].min() + 0.25), 3); o['tailY'] = round(float(pv[pv[:, 0] < pv[:, 0].min() + 0.6, 2].mean()), 3)
    out.append(o)
    print('HELI', fac, len(o.data.polygons), 'tail', o['tailX'], o['tailY'], 'bbox', pv.min(0).round(2), pv.max(0).round(2))

if has(SCUD['file'], 'scud_hull'):
    o = load(SCUD['file']); sample = texture_sampler(o)
    v = verts(o); L = v[:, 0].max() - v[:, 0].min(); x0, z0, H = v[:, 0].min(), v[:, 2].min(), v[:, 2].max() - v[:, 2].min()
    # cut before the remesh, which would fuse the missile to its erector; the missile's open shell would not survive a remesh of its own
    axis = v[v[:, 2] > z0 + 0.85 * H][:, :2].mean(0)
    missile = split(o, lambda c: c[2] > z0 + SCUD['missile_from'] * H and np.hypot(*(c[:2] - axis)) < SCUD['missile_r'] * L)
    remesh(o, L / 300)
    cut_x, bed_z = x0 + SCUD['gun_from'] * L, z0 + SCUD['bed'] * H
    gun = split(o, lambda c: c[0] > cut_x and c[2] > bed_z)
    hinge = np.array([axis[0], (v[:, 1].max() + v[:, 1].min()) / 2, bed_z])
    for part, tris, name in ((o, HULL_TRIS, 'scud_hull'), (gun, TURRET_TRIS, 'scud_gun'), (missile, MISSILE_TRIS, 'scud_missile')):
        simplify(part, tris)
        if part is not missile: drop_specks(part)
        bake(part, sample, name); part.name = name
    s = SCUD['length'] / L; ctr = np.array([(v[:, 0].max() + v[:, 0].min()) / 2, hinge[1], z0])
    hv = verts(o) - ctr; set_verts(o, np.stack([-hv[:, 0], -hv[:, 1], hv[:, 2]], 1) * s)
    for part in (gun, missile):
        gv = verts(part) - hinge; gv = np.stack([-gv[:, 2], gv[:, 1], gv[:, 0]], 1)  # lay it down, nose toward the cab (-X)
        set_verts(part, np.stack([-gv[:, 0], -gv[:, 1], gv[:, 2]], 1) * s)
    o['gunX'] = round(float(-(hinge[0] - ctr[0]) * s), 3); o['gunY'] = round(float((bed_z - z0) * s), 3)
    out += [o, gun, missile]
    print('SCUD', len(o.data.polygons), len(gun.data.polygons), len(missile.data.polygons), 'gun', o['gunX'], o['gunY'])

if has(MLRS['file'], 'how_dominion_hull'):
    o = load(MLRS['file']); sample = texture_sampler(o)
    v = verts(o); L = v[:, 0].max() - v[:, 0].min(); remesh(o, L / 300)
    v = verts(o); x0, z0, H = v[:, 0].min(), v[:, 2].min(), v[:, 2].max() - v[:, 2].min()
    gun = split(o, lambda c: c[0] > x0 + MLRS['gun_from'] * L and c[2] > z0 + MLRS['bed'] * H)
    for part, tris, name in ((o, HULL_TRIS, 'how_dominion_hull'), (gun, TURRET_TRIS, 'how_dominion_gun')):
        simplify(part, tris); drop_specks(part); bake(part, sample, name); part.name = name
    # the pod's long axis in the side plane; turn it level about its centre, then rest it on the bed, its rear end over the hinge
    gv = verts(gun); xz = gv[:, [0, 2]] - gv[:, [0, 2]].mean(0); ax = np.linalg.svd(xz, full_matrices=False)[2][0]; ax = ax if ax[0] > 0 else -ax; a = math.atan2(ax[1], ax[0])
    c, sn = math.cos(a), math.sin(a); xz = xz @ np.array([[c, -sn], [sn, c]])
    hinge = np.array([v[:, 0].max(), (v[:, 1].max() + v[:, 1].min()) / 2, z0 + MLRS['bed'] * H])
    gv[:, 0], gv[:, 2] = xz[:, 0] - xz[:, 0].max() + hinge[0], xz[:, 1] - xz[:, 1].min() + hinge[2]
    s = MLRS['length'] / L; ctr = np.array([(v[:, 0].max() + v[:, 0].min()) / 2, hinge[1], z0])
    hv = verts(o) - ctr; set_verts(o, np.stack([-hv[:, 0], -hv[:, 1], hv[:, 2]], 1) * s)
    gv -= hinge; set_verts(gun, np.stack([-gv[:, 0], -gv[:, 1], gv[:, 2]], 1) * s)
    o['gunX'] = round(float(-(hinge[0] - ctr[0]) * s), 3); o['gunY'] = round(float((hinge[2] - z0) * s), 3)
    out += [o, gun]
    print('MLRS', len(o.data.polygons), len(gun.data.polygons), 'gun', o['gunX'], o['gunY'])

for name, (src_id, axis, size, tris, ground) in RIGID.items():
    if not has(src_id, name): continue
    o = load(f'{src_id}'); sample = texture_sampler(o)
    v = verts(o); L = (v.max(0) - v.min(0)).max()
    remesh(o, L / VOXELS_PER_LENGTH.get(name, 260))
    simplify(o, tris); drop_specks(o); bake(o, sample, name); o.name = name
    if name in YAW: a = math.radians(YAW[name]); set_verts(o, verts(o) @ np.array([[math.cos(a), math.sin(a), 0], [-math.sin(a), math.cos(a), 0], [0, 0, 1]]))
    v = verts(o); ext = v.max(0) - v.min(0); s = size / ext[0 if axis == 'length' else 1]
    c = (v.max(0) + v.min(0)) / 2
    if ground: c[2] = v[:, 2].min()
    v = (v - c) * s; v = np.stack([-v[:, 0], -v[:, 1], v[:, 2]], 1); set_verts(o, v)
    if name.startswith('jeep'):
        mid = v[(np.abs(v[:, 0]) < 0.25 * size) & (np.abs(v[:, 1]) < 0.3 * ext[1] * s)]
        o['gunX'], o['gunY'] = round(float(-0.12 * size), 3), round(float(np.percentile(mid[:, 2], 90) - 0.3), 3)
    out.append(o)
    print('RIGID', name, len(o.data.polygons), (v.max(0) - v.min(0)).round(2), {k: o[k] for k in ('gunX', 'gunY') if k in o})

# Chinook: both rotor sets removed; hubs aligned to CHINOOK_ROTORS (front (3.9, 1.88), rear (-4.0, 2.6)) in unitModels.ts
if has('*Chinook*', 'chinook'):
    o = load('*Chinook*'); sample = texture_sampler(o)
    v = verts(o); L = v[:, 0].max() - v[:, 0].min(); remesh(o, L / 300); v = verts(o)
    top, H = v[:, 2].max(), v[:, 2].max() - v[:, 2].min(); x0, x1 = v[:, 0].min(), v[:, 0].max()
    def hub(lo, hi):
        band = v[(v[:, 2] > top - 0.3 * H) & (v[:, 0] > lo) & (v[:, 0] < hi)]
        hist, xe, ye = np.histogram2d(band[:, 0], band[:, 1], bins=30); i, j = np.unravel_index(hist.argmax(), hist.shape)
        p = np.array([(xe[i] + xe[i + 1]) / 2, (ye[j] + ye[j + 1]) / 2]); near = v[np.hypot(*(v[:, :2] - p).T) < 0.03 * L]
        return np.array([p[0], p[1], near[:, 2].max()])
    ha, hb = hub(x0, x0 + 0.45 * L), hub(x1 - 0.45 * L, x1)
    front, rear = (ha, hb) if ha[2] < hb[2] else (hb, ha)
    def is_blade(c):
        hub = min((front, rear), key=lambda h: np.hypot(*(c[:2] - h[:2])))
        return c[2] > hub[2] - 0.07 * H and np.hypot(*(c[:2] - hub[:2])) > 0.05 * L
    rotor = split(o, is_blade)
    bpy.data.objects.remove(rotor)
    simplify(o, 9600); drop_specks(o); bake(o, sample, 'chinook'); o.name = 'chinook'
    s = 7.9 / np.hypot(*(front[:2] - rear[:2])); fwd = (front[:2] - rear[:2]) / np.hypot(*(front[:2] - rear[:2]))
    v = verts(o) - front; x = v[:, 0] * fwd[0] + v[:, 1] * fwd[1]; y = -v[:, 0] * fwd[1] + v[:, 1] * fwd[0]
    set_verts(o, np.stack([x, y, v[:, 2]], 1) * s + [3.9, 0, 1.88])
    out.append(o); v = verts(o); print('CHINOOK', len(o.data.polygons), v.min(0).round(2), v.max(0).round(2))

built = list(out)
if os.path.exists(OUT):
    # imported names that clash with a rebuilt model get a .001 suffix, so the base name tells the stale copies apart
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=OUT)
    out += [o for o in bpy.data.objects if o not in before and o.type == 'MESH' and re.sub(r'(_lod)?(\.\d+)?$', '', o.name) not in {b.name for b in built}]
for o in list(bpy.data.objects):
    if o not in out: bpy.data.objects.remove(o)
# the renderer swaps to these when zoomed out
for o in built:
    lod = o.copy(); lod.data = o.data.copy(); lod.name = f'{o.name}_lod'; scene.collection.objects.link(lod)
    simplify(lod, LOD_SHARE * len(lod.data.polygons)); out.append(lod)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_texcoords=False, export_yup=True, export_extras=True, export_apply=True, export_vertex_color="ACTIVE", export_normals=False)

if PREVIEW:
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.type = 'ORTHO'; scene.render.engine = 'BLENDER_WORKBENCH'; scene.display.shading.color_type = 'MATERIAL'; scene.display.shading.show_cavity = True
    scene.render.resolution_x = 520; scene.render.resolution_y = 360; scene.render.image_settings.media_type = 'IMAGE'; scene.render.image_settings.file_format = 'PNG'
    for o in out: o.hide_render = True
    groups = [[o for o in out if o.name in (f'{k}_hull', f'{k}_turret')] for k in TANKS] + [[o for o in out if o.name == f'heli_{f}'] for f in HELIS]
    groups += [[o for o in out if o.name.startswith('how_dominion')]] + [[o] for o in out if o.name in RIGID]
    for g in filter(None, groups):
        for o in g: o.hide_render = False
        turret = next((o for o in g if o.name.endswith(('turret', '_gun'))), None)
        if turret: turret.location = (g[0].get('gunX', 0), 0, g[0].get('turretY', g[0].get('gunY', 0)) + 0.6)
        for k, (az, el) in enumerate(((-0.7, 0.45), (-math.pi / 2, 0.0))):
            cam.location = (12 * math.cos(az) * math.cos(el), 12 * math.sin(az) * math.cos(el), 12 * math.sin(el) + 1)
            cam.rotation_euler = (math.pi / 2 - el, 0, az + math.pi / 2); cam.data.ortho_scale = 9
            scene.render.filepath = os.path.join(PREVIEW[0], f'{g[0].name}_{k}.png'); bpy.ops.render.render(write_still=True)
        for o in g: o.hide_render = True
        if turret: turret.location = (0, 0, 0)
