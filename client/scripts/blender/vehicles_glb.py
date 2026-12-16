# Builds public/models/vehicles.glb from Meshy community models (CC0).
# blender -b --factory-startup --python scripts/blender/vehicles_glb.py -- <meshy vehicle dir> <out.glb> [preview dir]
# Game frame (Blender side): forward +X, up +Z, ground at z = 0; glTF export turns +Z into +Y.
import bpy, sys, os, glob, math
import numpy as np
from mathutils import Matrix
from mathutils.bvhtree import BVHTree

SRC, OUT, *PREVIEW = sys.argv[sys.argv.index('--') + 1:]

# deck/ring are fractions of the source model (height, length/width); the barrel points to -X in every source file
TANKS = {
    'aegis': dict(file='*M1A2_Abrams*', width=2.6, deck=0.5, ring_x=0.15, ring_r=0.52, barrel_z=(0.38, 0.6)),
    'dominion': dict(file='*Shadow_Vanguard*', width=2.8, deck=0.47, ring_x=0.05, ring_r=0.4, barrel_z=(0.45, 0.62)),
    'militia': dict(file='*Military_Tank*', width=2.6, deck=0.62, ring_x=0.0, ring_r=0.42, barrel_z=(0.65, 0.9)),
}
HELIS = {
    'aegis': dict(file='*Steel_Viper*', length=7.6, cut=0.14),
    'dominion': dict(file='*Combat_Helicopter*', length=7.6, cut=0.3),
    'militia': dict(file='*Desert_Camouflage_Attack*', length=7.2, cut=0.14),
}
# Scud TEL: the erected missile + erector becomes the "gun", hinged at the rear of the bed and laid flat along the truck
SCUD = dict(file='*Desert_Sentinel*', length=6.6, gun_from=0.78, bed=0.13)
# whole-body models: (file, fit 'length' along X or 'span' along Y, metres, triangles, ground (wheels at 0) or centred (aircraft))
RIGID = {
    'apc': ('APC5', 'length', 4.7, 1800, True), 'jeep_aegis': ('JEEP4', 'length', 3.6, 1300, True), 'jeep_militia': ('JEEP1', 'length', 3.6, 1300, True),
    'truck': ('TRUCK2', 'length', 4.8, 1400, True), 'bomber_aegis': ('BOMB2', 'span', 17.0, 900, False), 'bomber': ('BOMB5', 'span', 16.0, 1100, False),
    'drone': ('DRONE2', 'span', 8.0, 700, False), 'cargo': ('CARGO5', 'span', 18.0, 1100, False),
}
HULL_TRIS, TURRET_TRIS, HELI_TRIS, COLOURS = 1500, 700, 1400, 6

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, rgb):
    m = bpy.data.materials.new(name); m.diffuse_color = (*rgb, 1); m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*rgb, 1)
    return m


def load(pattern):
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
    return o


def texture_sampler(o):
    img = next(n.image for m in o.data.materials if m and m.node_tree for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.colorspace_settings.name == 'sRGB')
    w, h = img.size; px = np.array(img.pixels[:]).reshape(h, w, 4)[:, :, :3]; px = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4)
    uv = o.data.uv_layers.active.data
    face_uv = [np.mean([uv[i].uv[:] for i in p.loop_indices], 0) for p in o.data.polygons]
    bvh = BVHTree.FromPolygons([v.co[:] for v in o.data.vertices], [p.vertices[:] for p in o.data.polygons])
    def sample(point):
        _, _, fi, _ = bvh.find_nearest(point); u, v = face_uv[fi]
        return px[int(v * h) % h, int(u * w) % w]
    return sample


def remesh(o, voxel):
    rm = o.modifiers.new('r', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = voxel
    with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply(modifier='r')


def simplify(o, tris):
    o.data.calc_loop_triangles(); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / len(o.data.loop_triangles))
    with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply(modifier='d')


def drop_specks(o, min_faces=24):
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
        if len(island) < min_faces: kill += island
    bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(o.data); bm.free()


def paint(o, sample, name):
    rgb = np.array([sample(p.center) for p in o.data.polygons]); area = np.array([p.area for p in o.data.polygons])
    cent = rgb[np.linspace(0, len(rgb) - 1, COLOURS).astype(int)]
    for _ in range(14):
        lab = np.argmin(((rgb[:, None] - cent[None]) ** 2).sum(-1), 1)
        cent = np.array([rgb[lab == k].mean(0) if (lab == k).any() else cent[k] for k in range(COLOURS)])
    body = int(np.argmax([area[lab == k].sum() for k in range(COLOURS)]))
    o.data.materials.clear()
    for k in range(COLOURS): o.data.materials.append(material(f'{name}_{"Body" if k == body else k}', tuple(cent[k])))
    for p, k in zip(o.data.polygons, lab): p.material_index = int(k)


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
for fac, t in TANKS.items():
    o = load(t['file']); sample = texture_sampler(o)
    v = verts(o); remesh(o, (v[:, 0].max() - v[:, 0].min()) / 160)
    v = verts(o); W = v[:, 1].max() - v[:, 1].min(); H = v[:, 2].max() - v[:, 2].min(); z0 = v[:, 2].min()
    L = v[:, 0].max() - v[:, 0].min(); x0 = v[:, 0].min()
    deck, ring = z0 + t['deck'] * H, np.array([t['ring_x'], (v[:, 1].max() + v[:, 1].min()) / 2])
    bz = (z0 + t['barrel_z'][0] * H, z0 + t['barrel_z'][1] * H)
    def is_turret(c):
        inside = np.hypot(*(c[:2] - ring)) < t['ring_r'] * W
        barrel = c[0] < ring[0] - 0.3 * W and bz[0] < c[2] < bz[1] and abs(c[1] - ring[1]) < 0.1 * W
        return (c[2] > deck and inside) or barrel
    turret = split(o, is_turret); hull = o
    for part, tris, name in ((hull, HULL_TRIS, f'tank_{fac}_hull'), (turret, TURRET_TRIS, f'tank_{fac}_turret')):
        simplify(part, tris); paint(part, sample, name); part.name = name
    s = t['width'] / W
    # pivot = turret ring centre at deck height; hull keeps ground at 0 with the ring over the origin
    for part in (hull, turret):
        pv = verts(part); pv[:, 0] -= ring[0]; pv[:, 1] -= ring[1]; pv[:, 2] -= z0
        set_verts(part, np.stack([-pv[:, 0], -pv[:, 1], pv[:, 2]], 1) * s)
    tv = verts(turret); tv[:, 2] -= (deck - z0) * s; set_verts(turret, tv)
    hull['turretY'] = round(float((deck - z0) * s), 3)
    out += [hull, turret]
    print('TANK', fac, 'hull', len(hull.data.polygons), 'turret', len(turret.data.polygons), 'turretY', hull['turretY'])

for fac, h in HELIS.items():
    o = load(h['file']); sample = texture_sampler(o)
    v = verts(o); L = v[:, 0].max() - v[:, 0].min(); remesh(o, L / 220); v = verts(o)
    top = v[:, 2].max()
    H = top - v[:, 2].min(); x0, x1 = np.percentile(v[:, 0], [2, 98]); band = v[(v[:, 2] > top - 0.2 * H) & (v[:, 0] > x0 + 0.2 * (x1 - x0)) & (v[:, 0] < x1 - 0.2 * (x1 - x0))][:, :2]
    hist, xe, ye = np.histogram2d(band[:, 0], band[:, 1], bins=40); i, j = np.unravel_index(hist.argmax(), hist.shape)
    hub = np.array([(xe[i] + xe[i + 1]) / 2, (ye[j] + ye[j + 1]) / 2]); r = np.hypot(*(v[:, :2] - hub).T)
    hub_z = np.median(v[(r > 0.25 * L) & (v[:, 2] > top - 0.2 * H)][:, 2])
    body_r = 0.07 * L
    rotor = split(o, lambda c: c[2] > top - h['cut'] * H and np.hypot(*(c[:2] - hub)) > body_r and not (c[0] < hub[0] - 0.35 * L and abs(c[1] - hub[1]) < 0.05 * L))
    bpy.data.objects.remove(rotor)
    simplify(o, HELI_TRIS); drop_specks(o); paint(o, sample, f'heli_{fac}'); o.name = f'heli_{fac}'
    s = h['length'] / L
    pv = verts(o); pv[:, 0] -= hub[0]; pv[:, 1] -= hub[1]; pv[:, 2] -= hub_z
    pv = np.stack([-pv[:, 0], -pv[:, 1], pv[:, 2]], 1) * s
    set_verts(o, pv)
    o['rotorY'] = 0.0; o['tailX'] = round(float(pv[:, 0].min() + 0.25), 3); o['tailY'] = round(float(pv[pv[:, 0] < pv[:, 0].min() + 0.6, 2].mean()), 3)
    out.append(o)
    print('HELI', fac, len(o.data.polygons), 'tail', o['tailX'], o['tailY'], 'bbox', pv.min(0).round(2), pv.max(0).round(2))

o = load(SCUD['file']); sample = texture_sampler(o)
v = verts(o); L = v[:, 0].max() - v[:, 0].min(); remesh(o, L / 220); v = verts(o)
x0, z0, H = v[:, 0].min(), v[:, 2].min(), v[:, 2].max() - v[:, 2].min()
cut_x, bed_z = x0 + SCUD['gun_from'] * L, z0 + SCUD['bed'] * H
gun = split(o, lambda c: c[0] > cut_x and c[2] > bed_z)
hinge = np.array([verts(gun)[:, 0].mean(), (v[:, 1].max() + v[:, 1].min()) / 2, bed_z])
for part, tris, name in ((o, HULL_TRIS, 'scud_hull'), (gun, TURRET_TRIS, 'scud_gun')):
    simplify(part, tris); drop_specks(part); paint(part, sample, name); part.name = name
gv = verts(gun) - hinge; gv = np.stack([-gv[:, 2], gv[:, 1], gv[:, 0]], 1)  # lay the missile down, nose toward the cab (-X)
s = SCUD['length'] / L; ctr = np.array([(v[:, 0].max() + v[:, 0].min()) / 2, hinge[1], z0])
hv = verts(o) - ctr
set_verts(o, np.stack([-hv[:, 0], -hv[:, 1], hv[:, 2]], 1) * s); set_verts(gun, np.stack([-gv[:, 0], -gv[:, 1], gv[:, 2]], 1) * s)
o['gunX'] = round(float(-(hinge[0] - ctr[0]) * s), 3); o['gunY'] = round(float((bed_z - z0) * s), 3)
out += [o, gun]
print('SCUD', len(o.data.polygons), len(gun.data.polygons), 'gun', o['gunX'], o['gunY'])

for name, (src_id, axis, size, tris, ground) in RIGID.items():
    o = load(f'{src_id}'); sample = texture_sampler(o)
    v = verts(o); L = (v.max(0) - v.min(0)).max(); remesh(o, L / 180)
    simplify(o, tris); drop_specks(o); paint(o, sample, name); o.name = name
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
o = load('*Chinook*'); sample = texture_sampler(o)
v = verts(o); L = v[:, 0].max() - v[:, 0].min(); remesh(o, L / 220); v = verts(o)
top, H = v[:, 2].max(), v[:, 2].max() - v[:, 2].min(); x0, x1 = v[:, 0].min(), v[:, 0].max()
def hub(lo, hi):
    band = v[(v[:, 2] > top - 0.3 * H) & (v[:, 0] > lo) & (v[:, 0] < hi)]
    hist, xe, ye = np.histogram2d(band[:, 0], band[:, 1], bins=30); i, j = np.unravel_index(hist.argmax(), hist.shape)
    p = np.array([(xe[i] + xe[i + 1]) / 2, (ye[j] + ye[j + 1]) / 2]); near = v[np.hypot(*(v[:, :2] - p).T) < 0.03 * L]
    return np.array([p[0], p[1], near[:, 2].max()])
ha, hb = hub(x0, x0 + 0.45 * L), hub(x1 - 0.45 * L, x1)
front, rear = (ha, hb) if ha[2] < hb[2] else (hb, ha)
rotor = split(o, lambda c: c[2] > top - 0.12 * H and min(np.hypot(*(c[:2] - front[:2])), np.hypot(*(c[:2] - rear[:2]))) > 0.05 * L)
bpy.data.objects.remove(rotor)
simplify(o, 1600); drop_specks(o); paint(o, sample, 'chinook'); o.name = 'chinook'
s = 7.9 / np.hypot(*(front[:2] - rear[:2])); fwd = (front[:2] - rear[:2]) / np.hypot(*(front[:2] - rear[:2]))
v = verts(o) - front; x = v[:, 0] * fwd[0] + v[:, 1] * fwd[1]; y = -v[:, 0] * fwd[1] + v[:, 1] * fwd[0]
set_verts(o, np.stack([x, y, v[:, 2]], 1) * s + [3.9, 0, 1.88])
out.append(o); v = verts(o); print('CHINOOK', len(o.data.polygons), v.min(0).round(2), v.max(0).round(2))

for o in list(bpy.data.objects):
    if o not in out: bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_texcoords=False, export_yup=True, export_extras=True, export_apply=True)

if PREVIEW:
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.type = 'ORTHO'; scene.render.engine = 'BLENDER_WORKBENCH'; scene.display.shading.color_type = 'MATERIAL'; scene.display.shading.show_cavity = True
    scene.render.resolution_x = 520; scene.render.resolution_y = 360; scene.render.image_settings.media_type = 'IMAGE'; scene.render.image_settings.file_format = 'PNG'
    for o in out: o.hide_render = True
    groups = [[o for o in out if o.name.startswith(f'tank_{f}')] for f in TANKS] + [[o for o in out if o.name == f'heli_{f}'] for f in HELIS]
    for g in groups:
        for o in g: o.hide_render = False
        turret = next((o for o in g if o.name.endswith('turret')), None)
        if turret: turret.location = (0, 0, g[0]['turretY'] + 0.6)
        for k, (az, el) in enumerate(((-0.7, 0.45), (-math.pi / 2, 0.0))):
            cam.location = (12 * math.cos(az) * math.cos(el), 12 * math.sin(az) * math.cos(el), 12 * math.sin(el) + 1)
            cam.rotation_euler = (math.pi / 2 - el, 0, az + math.pi / 2); cam.data.ortho_scale = 9
            scene.render.filepath = os.path.join(PREVIEW[0], f'{g[0].name}_{k}.png'); bpy.ops.render.render(write_still=True)
        for o in g: o.hide_render = True
        if turret: turret.location = (0, 0, 0)
