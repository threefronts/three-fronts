# Builds public/models/buildings.glb from Meshy community models (CC0).
# blender -b --factory-startup --python scripts/blender/buildings_glb.py -- <dir with <ID>.glb> <out.glb> [preview dir]
# Each model is fitted to its building footprint (W x D cells of 2 m, F floors) and cut along the cell grid so every face
# belongs to one cell; the cell index ((j * W + i) * F + k, matching the sim) is exported as the _CELL vertex attribute.
import bpy, sys, os, math
import numpy as np
from mathutils import Matrix
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from team import mark_team, team_lookup

SRC, OUT, *PREVIEW = sys.argv[sys.argv.index('--') + 1:]

# name: (source id, building type)
MODELS = {
    'hq_aegis': ('HQ1', 'hq'), 'hq_dominion': ('HQ5', 'hq'), 'hq_militia': ('HQ6', 'hq'),
    'barracks': ('BARR2', 'barracks'), 'factory': ('FACT5', 'factory'),
    'radar_militia': ('TOWER3', 'radar'), 'bunker': ('BUNK4', 'bunker'), 'helipad': ('PAD5', 'helipad'), 'flak': ('FLAK1', 'flak'),
    'house_0': ('MEHOUSE1', 'house'), 'house_1': ('MEHOUSE2', 'house'), 'house_2': ('MEHOUSE3', 'house'),
    'house_3': ('MEHOUSE4', 'house'), 'house_4': ('MEHOUSE6', 'house'), 'house_5': ('EUHOUSE1', 'house'), 'house_6': ('EUHOUSE2', 'house'), 'house_7': ('EUHOUSE3', 'house'),
    'apartment_0': ('APART3', 'apartment'), 'apartment_1': ('APART4', 'apartment'), 'apartment_2': ('APART5', 'apartment'),
    'shop_0': ('SHOP8', 'shop'), 'shop_1': ('SHOP5', 'shop'), 'shop_2': ('SHOP6', 'shop'),
}
# w, d, floors, floor height: mirrors BAL.buildings / floorH in src/sim/config.ts
FOOT = {'hq': (5, 5, 3, 2.2), 'barracks': (5, 4, 2, 2.2), 'factory': (5, 4, 2, 2.2), 'radar': (3, 3, 2, 2.2), 'bunker': (3, 3, 1, 1.7), 'helipad': (4, 4, 1, 2.2),
        'flak': (2, 2, 2, 1.15), 'house': (3, 2, 2, 2.2), 'apartment': (4, 3, 4, 2.2), 'shop': (4, 2, 1, 2.2)}
# VSCALE stretches height only: sim cells are 2 m wide but infantry are ~1.4 m tall, so true-proportioned buildings read as sheds
CELL, FILL, VSCALE = 2.0, 0.96, 1.3
TRI_PER_CELL = {'house': 320, 'apartment': 190, 'shop': 320}
# voxel divisions along the longest side; the flak lattice needs finer voxels to stay open
VOXELS_PER_LENGTH = {'FLAK1': 360}
# linear rgb of a slab added under models whose ground floor is open pillars, so the ground does not show through
FLOOR = {'hq_aegis': (0.12, 0.115, 0.1)}
# texture size for models whose atlas detail is too fine for one colour per vertex; the rest keep vertex colours only
TEXTURE = {'hq_aegis': 1024}
# exponent on the linear texture: lifts dark paint that reads as black on the shaded side under the bluish sky light
LIFT = {'hq_aegis': 0.7}
# models stretched to fill the whole footprint instead of keeping their proportions (a square store on a 4 x 2 lot)
STRETCH = {'shop_0', 'house_5', 'house_6', 'house_7'}
# keep only the source faces over this box (shares of its x and y extent, before fit turns it) and drop the flat ground: the
# desert fortress's kasbah without its walled sand yard
CROP = {'hq_militia': (0.40, 0.88, 0.43, 0.95)}
# models whose walls are open single-sided sheets: voxel remesh drops those, so they are thickened first
SOLIDIFY = {'hq_aegis', 'hq_militia'}
# the floor slab has no texture: it gets this UV and the renderer skips the map below u = -2
NO_UV = (-4, -4)
ONLY = set(filter(None, os.environ.get('ONLY', '').split(',')))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, rgb):
    m = bpy.data.materials.new(name); m.diffuse_color = (*rgb, 1); m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*rgb, 1)
    return m


def verts(o): return np.array([v.co[:] for v in o.data.vertices])
def set_verts(o, a): o.data.vertices.foreach_set('co', a.astype(np.float32).ravel()); o.data.update()


def apply_mod(o, kind, **kw):
    m = o.modifiers.new('m', kind)
    for k, v in kw.items(): setattr(m, k, v)
    with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply(modifier='m')


def load(src_id):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, src_id + '.glb'))
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    for o in meshes: o.data = o.data.copy(); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix()
    o = meshes[0]
    if len(meshes) > 1:
        with bpy.context.temp_override(active_object=o, selected_editable_objects=meshes): bpy.ops.object.join()
    for x in new:
        if x is not o and x.name in bpy.data.objects: bpy.data.objects.remove(x)
    return o


def texture_sampler(o, islands=None):
    from mathutils import Vector
    from mathutils.geometry import barycentric_transform
    img = next(l.from_node.image for m in o.data.materials if m and m.node_tree for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'
               for l in n.inputs['Base Color'].links if l.from_node.type == 'TEX_IMAGE')
    w, h = img.size; px = np.array(img.pixels[:]).reshape(h, w, 4)[:, :, :3]; px = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4)
    uv = o.data.uv_layers.active.data
    corners = [[(o.data.vertices[o.data.loops[i].vertex_index].co.copy(), Vector((*uv[i].uv, 0))) for i in p.loop_indices[:3]] for p in o.data.polygons]
    vs, polys = [v.co[:] for v in o.data.vertices], [p.vertices[:] for p in o.data.polygons]
    bvh, per_island = BVHTree.FromPolygons(vs, polys), {}
    def locate(point, island=None):
        if island is None: hit, _, fi, _ = bvh.find_nearest(point)
        else:
            if island not in per_island: fs = np.flatnonzero(islands == island); per_island[island] = (BVHTree.FromPolygons(vs, [polys[f] for f in fs]), fs)
            t, fs = per_island[island]; hit, _, li, _ = t.find_nearest(point); fi = fs[li]
        (a, ua), (b, ub), (c, uc) = corners[fi]
        u, v, _ = barycentric_transform(hit, a, b, c, ua, ub, uc)
        return u, v, fi
    def sample(point):
        u, v, _ = locate(point)
        return px[int(v * h) % h, int(u * w) % w]
    sample.locate, sample.img = locate, img
    sample.team = team_lookup(o)
    return sample


def uv_islands(me):
    from bpy_extras.mesh_utils import mesh_linked_uv_islands
    isl = np.zeros(len(me.polygons), int)
    for i, faces in enumerate(mesh_linked_uv_islands(me)): isl[faces] = i
    return isl


def bake(o, sample, name):
    # averaging the vertex with its faces keeps single-texel specks out of the vertex colour
    pts = [[v.co] for v in o.data.vertices]
    for p in o.data.polygons:
        for vi in p.vertices: pts[vi].append(p.center)
    rgb = np.array([np.mean([sample(q) for q in qs], 0) for qs in pts])
    o.data.materials.clear(); o.data.materials.append(material(name, (1, 1, 1)))
    o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[rgb, np.ones(len(rgb))].astype(np.float32).ravel())
    mark_team(o, sample.team)


def texture(o, sample, islands, size, name):
    # remeshing drops the source UVs: give each new face the source UVs under its corners so the atlas maps on directly;
    # a face straddling an atlas seam takes all its corners from the island under its centre, or it would smear across the atlas
    me = o.data; uv = me.uv_layers.new(name='UV').data
    at = [sample.locate(v.co) for v in me.vertices]
    for p in me.polygons:
        c = [at[vi] for vi in p.vertices]
        if len({islands[fi] for _, _, fi in c}) > 1:
            i = islands[sample.locate(p.center)[2]]; c = [x if islands[x[2]] == i else sample.locate(me.vertices[vi].co, i) for x, vi in zip(c, p.vertices)]
        du, dv = math.floor(np.mean([x[0] for x in c])), math.floor(np.mean([x[1] for x in c]))
        for li, (u, v, _) in zip(p.loop_indices, c): uv[li].uv = (u - du, v - dv)
    me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.ones(len(me.vertices) * 4, np.float32))
    img = sample.img.copy(); img.name = name; w, h = img.size
    px = np.array(img.pixels[:], np.float32).reshape(h, w, 4); dilate(px); px[:, :, :3] **= LIFT.get(name, 1); img.pixels.foreach_set(px.ravel()); img.scale(size, size); img.pack()
    m = material(name, (1, 1, 1)); t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img
    m.node_tree.links.new(t.outputs['Color'], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    me.materials.clear(); me.materials.append(m)
    mark_team(o, sample.team)


def dilate(px, steps=24):
    # the atlas background is black: grow the islands over it so filtering and mipmaps do not pull black into their edges
    known = px[:, :, :3].max(2) > 0.002
    for _ in range(steps):
        acc = np.zeros(px.shape[:2] + (3,), np.float32); n = np.zeros(px.shape[:2], np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            k = np.roll(known, (dy, dx), (0, 1)); acc += np.roll(px[:, :, :3], (dy, dx), (0, 1)) * k[..., None]; n += k
        grow = ~known & (n > 0); px[grow, :3] = acc[grow] / n[grow, None]; known |= grow
    px[~known, :3] = px[known, :3].mean(0)


def fit(o, W, D, stretch=False):
    # longer side along X (= W cells); footprint scaled uniformly to fill the grid, ground at z = 0, centred
    v = verts(o); ext = v.max(0) - v.min(0)
    if (ext[0] < ext[1]) != (W < D): v = np.stack([v[:, 1], -v[:, 0], v[:, 2]], 1); ext = v.max(0) - v.min(0)
    sx, sy = FILL * W * CELL / ext[0], FILL * D * CELL / ext[1]; s = min(sx, sy)
    c = (v.max(0) + v.min(0)) / 2; c[2] = v[:, 2].min()
    set_verts(o, (v - c) * (np.array([sx, sy, s]) if stretch else s) * np.array([1, 1, VSCALE]))


def crop(o, x0, x1, y0, y1):
    import bmesh
    v = verts(o); lo, ext, z0, H = v.min(0), v.max(0) - v.min(0), v[:, 2].min(), np.ptp(v[:, 2])
    bm = bmesh.new(); bm.from_mesh(o.data)
    def drop(f):
        c = (np.array(f.calc_center_median()[:]) - lo) / ext
        return not (x0 < c[0] < x1 and y0 < c[1] < y1) or (c[2] < 0.03 and f.normal.z > 0.9)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if drop(f)], context='FACES'); bm.to_mesh(o.data); bm.free()


def add_floor(o, rgb, top=0.3):
    # top clears the 0.225 m apron in worldView
    import bmesh
    lo, hi = verts(o).min(0) * 0.97, verts(o).max(0) * 0.97
    bm = bmesh.new(); bm.from_mesh(o.data); col = bm.verts.layers.float_color['Col']
    box = bmesh.ops.create_cube(bm, size=1, matrix=Matrix.LocRotScale(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, top / 2), None, (hi[0] - lo[0], hi[1] - lo[1], top)))
    for v in box['verts']: v[col] = (*rgb, 1)
    uv = bm.loops.layers.uv.active
    for f in {f for v in box['verts'] for f in v.link_faces} if uv else ():
        for l in f.loops: l[uv].uv = NO_UV
    bm.to_mesh(o.data); bm.free()


def cut_cells(o, W, D, F, FH):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    planes = [((x * CELL - W, 0, 0), (1, 0, 0)) for x in range(1, W)] + [((0, y * CELL - D, 0), (0, 1, 0)) for y in range(1, D)] + [((0, 0, k * FH), (0, 0, 1)) for k in range(1, F)]
    for co, no in planes:
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no)
    cell_of = {}
    for f in bm.faces:
        c = f.calc_center_median()
        i = min(W - 1, max(0, int((c.x + W) // CELL))); j = min(D - 1, max(0, int((D - c.y) // CELL)))  # game z = -Blender y
        k = min(F - 1, max(0, int(c.z // FH)))
        cell_of[f.index] = (j * W + i) * F + k
    bm.faces.ensure_lookup_table()
    boundary = [e for e in bm.edges if len({cell_of[f.index] for f in e.link_faces}) > 1]
    cells = {f.index: cell_of[f.index] for f in bm.faces}
    centres = {f.index: f.calc_center_median().copy() for f in bm.faces}
    bmesh.ops.split_edges(bm, edges=boundary)
    bm.to_mesh(o.data); bm.free()
    attr = o.data.attributes.new('_CELL', 'FLOAT', 'POINT'); vals = np.zeros(len(o.data.vertices))
    for p in o.data.polygons:
        for vi in p.vertices: vals[vi] = cells[p.index] if p.index in cells else vals[vi]
    attr.data.foreach_set('value', vals.astype(np.float32))
    return centres


out = []
for name, (src_id, btype) in MODELS.items():
    if ONLY and name not in ONLY: continue
    if not os.path.exists(os.path.join(SRC, src_id + '.glb')): print('MISSING', name, src_id); continue
    W, D, F, FH = FOOT[btype]
    o = load(src_id); islands = uv_islands(o.data) if name in TEXTURE else None; sample = texture_sampler(o, islands)
    if name in CROP: crop(o, *CROP[name])
    L = float(np.ptp(verts(o), 0).max())
    if name in SOLIDIFY: apply_mod(o, 'SOLIDIFY', thickness=L / VOXELS_PER_LENGTH.get(src_id, 260) * 2, offset=0)
    apply_mod(o, 'REMESH', mode='VOXEL', voxel_size=L / VOXELS_PER_LENGTH.get(src_id, 260))
    apply_mod(o, 'SMOOTH', factor=0.5, iterations=4)
    o.data.calc_loop_triangles(); apply_mod(o, 'DECIMATE', ratio=min(1, TRI_PER_CELL.get(btype, 400) * W * D * F / len(o.data.loop_triangles)))
    # colours are sampled in source space, so bake before moving the mesh
    if name in TEXTURE: texture(o, sample, islands, TEXTURE[name], name)
    else: bake(o, sample, name)
    fit(o, W, D, name in STRETCH)
    if name in FLOOR: add_floor(o, FLOOR[name])
    cut_cells(o, W, D, F, FH)
    o.name = name; o['w'], o['d'], o['floors'], o['floorH'] = W, D, F, FH
    out.append(o)
    v = verts(o); print('BUILDING', name, src_id, len(o.data.polygons), (v.max(0) - v.min(0)).round(2))

for o in list(bpy.data.objects):
    if o not in out: bpy.data.objects.remove(o)
for i, o in enumerate(out): o.location = (0, 0, 0)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_texcoords=True, export_image_format='JPEG', export_yup=True, export_extras=True, export_attributes=True, export_vertex_color='ACTIVE', export_normals=False)

if PREVIEW:
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.type = 'ORTHO'; scene.render.engine = 'BLENDER_WORKBENCH'; scene.display.shading.color_type = 'MATERIAL'; scene.display.shading.show_cavity = True
    scene.render.resolution_x = 360; scene.render.resolution_y = 300; scene.render.image_settings.media_type = 'IMAGE'; scene.render.image_settings.file_format = 'PNG'
    for o in out: o.hide_render = True
    for o in out:
        o.hide_render = False; v = verts(o); s = float((v.max(0) - v.min(0)).max()) * 1.25; c = (v.max(0) + v.min(0)) / 2
        cam.data.ortho_scale = s; cam.location = (c[0] + s * 1.2, c[1] - s * 1.6, c[2] + s * 1.1); cam.rotation_euler = (math.radians(58), 0, math.radians(37))
        scene.render.filepath = os.path.join(PREVIEW[0], f'{o.name}.png'); bpy.ops.render.render(write_still=True); o.hide_render = True
