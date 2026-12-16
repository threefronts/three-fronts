# Builds public/models/infantry.glb: rigged soldier + rifle clips.
# blender -b --factory-startup --python scripts/blender/infantry_glb.py -- <UAL1_Standard.glb> <clothing_character_kit.blend> <military_character_kit_1.1.blend> <meshy weapon dir> <out.glb> [preview dir]
# Sources (all CC0): Quaternius Universal Animation Library (rig + clips), Britdawgmasterfunk clothing and character kit_1.0 / military_character_kit_1.1 (BlendSwap 28676 / 27959),
# Meshy community weapons (AK-47, M4A1, Rifle Rocket Launcher, Tactical Bullpup Rifle X).
import bpy, sys, math
import numpy as np
from mathutils import Matrix, Vector

UAL, KIT, MIL, MESHY, OUT, *PREVIEW = sys.argv[sys.argv.index('--') + 1:]
TRIS = {'shirt': 900, 'pants': 800, 'vest': 320, 'helmet': 220, 'body': 900}
COVERED = ('pelvis', 'spine', 'thigh', 'calf', 'clavicle', 'upperarm')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=UAL)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.name != 'Mannequin': bpy.data.objects.remove(o)
arm, man = bpy.data.objects['Armature'], bpy.data.objects['Mannequin']
arm.animation_data.action = None
for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); pb.scale = (1, 1, 1)
bpy.context.view_layer.update()
base_actions = {a.name: a for a in bpy.data.actions}


def append(path, names):
    with bpy.data.libraries.load(path) as (src, dst): dst.objects = names
    out = []
    for o in dst.objects:
        scene.collection.objects.link(o); o.animation_data_clear(); o.data = o.data.copy(); o.modifiers.clear()
        o.data.transform(o.matrix_basis); o.parent = None; o.matrix_basis = Matrix(); out.append(o)
    return out


def verts(o): return np.array([v.co[:] for v in o.data.vertices])
def set_verts(o, a): o.data.vertices.foreach_set('co', a.astype(np.float32).ravel()); o.data.update()
def bone_head(name): return np.array((arm.matrix_world @ arm.pose.bones[name].head)[:])


shirt, pants = append(KIT, ['tshirt_Cylinder', 'trousers_Cylinder.001'])
helmet, vest = append(MIL, ['helmet_body', 'plate_carrier_01_main'])

# 1. scale/place the A-posed outfit on the mannequin: trouser hem at the ankle, collar at the neck
sv, pv = verts(shirt), verts(pants)
lo, top = pv[:, 2].min(), sv[:, 2].max()
ankle, neck = bone_head('foot_l')[2] - 0.035, bone_head('neck_01')[2] + 0.03
s = (neck - ankle) / (top - lo)
cx, cy = (pv[:, 0].min() + pv[:, 0].max()) / 2, np.median(pv[:, 1])
pel = bone_head('pelvis')
for o in (shirt, pants):
    v = verts(o); set_verts(o, np.stack([(v[:, 0] - cx) * s + pel[0], (v[:, 1] - cy) * s + pel[1], (v[:, 2] - lo) * s + ankle], 1))

# 2. pose the rig's arms into the outfit's A-pose
sv = verts(shirt)
for side, sign in (('l', 1), ('r', -1)):
    a = sv[sv[:, 0] * sign > 0.35]; c = a.mean(0); d = np.linalg.svd(a - c)[2][0]; d = d if d[0] * sign > 0 else -d
    pb = arm.pose.bones[f'upperarm_{side}']; rest = (arm.matrix_world @ pb.bone.matrix_local).to_3x3() @ Vector((0, 1, 0))
    q = rest.rotation_difference(Vector(d)); pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = (pb.bone.matrix_local.to_3x3().inverted() @ q.to_matrix() @ pb.bone.matrix_local.to_3x3()).to_quaternion()
bpy.context.view_layer.update()

# 3. copy weights from the posed mannequin, then un-pose the outfit back to the rig's rest pose
src = man.copy(); src.data = man.data.copy(); scene.collection.objects.link(src)
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get(); ev = src.evaluated_get(dg); posed = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
src.modifiers.clear(); src.data = posed
assert arm.matrix_world == Matrix() and man.matrix_world == Matrix(), 'rig expected at the origin'


def transfer_weights(o):
    for g in src.vertex_groups: o.vertex_groups.new(name=g.name)
    m = o.modifiers.new('wt', 'DATA_TRANSFER'); m.object = src; m.use_vert_data = True; m.data_types_verts = {'VGROUP_WEIGHTS'}
    m.vert_mapping = 'POLYINTERP_NEAREST'; m.layers_vgroup_select_src = 'ALL'; m.layers_vgroup_select_dst = 'NAME'
    with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply(modifier='wt')


def deform(o):
    names = [g.name for g in o.vertex_groups]
    mats = np.array([np.array(arm.pose.bones[n].matrix @ arm.data.bones[n].matrix_local.inverted()) if n in arm.pose.bones else np.eye(4) for n in names])
    w = np.zeros((len(o.data.vertices), len(names)))
    for v in o.data.vertices:
        for g in v.groups: w[v.index, g.group] = g.weight
    tot = w.sum(1, keepdims=True); w /= np.maximum(tot, 1e-6)
    return np.einsum('vb,bij->vij', w, mats) + (tot[:, :, None] < 1e-6) * np.eye(4)


for o in (shirt, pants):
    transfer_weights(o)
    M, v = deform(o), verts(o)
    vh = np.concatenate([v, np.ones((len(v), 1))], 1)
    set_verts(o, np.einsum('vij,vj->vi', np.linalg.inv(M), vh)[:, :3])
bpy.data.objects.remove(src)
for pb in arm.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
bpy.context.view_layer.update()

# 4. keep only the mannequin's head, neck, hands and feet
bones = [g.name for g in man.vertex_groups]
keep = []
for v in man.data.vertices:
    g = max(v.groups, key=lambda g: g.weight, default=None)
    keep.append(g is None or not bones[g.group].startswith(COVERED))
import bmesh
bm = bmesh.new(); bm.from_mesh(man.data); bm.verts.ensure_lookup_table()
bmesh.ops.delete(bm, geom=[bm.verts[i] for i, k in enumerate(keep) if not k], context='VERTS'); bm.to_mesh(man.data); bm.free()

# 5. helmet on the head, plate carrier on the chest (rigid to bones)
head_top = max((man.matrix_world @ v.co).z for v in man.data.vertices)
hv = verts(helmet); hs = 0.27 / (hv[:, 0].max() - hv[:, 0].min()); hc = (hv.min(0) + hv.max(0)) / 2
hd = bone_head('Head')
set_verts(helmet, (hv - [hc[0], hc[1], hv[:, 2].max()]) * hs + [hd[0], hd[1] - 0.01, head_top + 0.035])
vv = verts(vest); a0, a1 = vv.min(0), vv.max(0)
sp1, sp3 = bone_head('spine_01'), bone_head('neck_01')
sh_v = verts(shirt); band = sh_v[(sh_v[:, 2] > sp1[2] + 0.1) & (sh_v[:, 2] < sp3[2] - 0.05) & (np.abs(sh_v[:, 0]) < 0.17)]
b0 = np.array([-0.19, band[:, 1].min() - 0.025, sp1[2] + 0.06]); b1 = np.array([0.19, band[:, 1].max() + 0.025, sp3[2] - 0.02])
set_verts(vest, b0 + (vv - a0) / (a1 - a0) * (b1 - b0))


def attach(o, bone):
    o.parent = arm; o.parent_type = 'BONE'; o.parent_bone = bone
    pb = arm.pose.bones[bone]; o.matrix_parent_inverse = (arm.matrix_world @ Matrix.Translation(pb.tail) @ pb.matrix.to_3x3().to_4x4()).inverted()


attach(helmet, 'Head'); attach(vest, 'spine_03')
helmet.name, vest.name = 'G_Helmet', 'G_Vest'
wrap = helmet.copy(); wrap.data = helmet.data.copy(); scene.collection.objects.link(wrap); wrap.name = 'G_Wrap'
wv = verts(wrap); wc = wv.mean(0); set_verts(wrap, (wv - wc) * [1.04, 1.08, 1.25] + wc - [0, 0.01, 0.035])

# 6. outfit binds to the rig; mannequin remains bound
for o in (shirt, pants):
    o.parent = arm; md = o.modifiers.new('Armature', 'ARMATURE'); md.object = arm

# 7. colours by material slot (viewer flat colours; the game re-tints camo by name)
def material(name, rgb):
    mat = bpy.data.materials.new(name); mat.diffuse_color = (*rgb, 1); mat.use_nodes = True
    mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*rgb, 1)
    return mat


def paint(o, name, rgb):
    o.data.materials.clear(); o.data.materials.append(material(name, rgb))


paint(shirt, 'Uniform_Top', (0.22, 0.22, 0.22)); paint(pants, 'Uniform_Pants', (0.18, 0.18, 0.18))
paint(vest, 'Vest', (0.1, 0.1, 0.09)); paint(helmet, 'Helmet', (0.2, 0.2, 0.2)); paint(wrap, 'Wrap', (0.75, 0.72, 0.64))
skin, boot, glove = material('Skin', (0.42, 0.25, 0.16)), material('Boot', (0.035, 0.03, 0.025)), material('Glove', (0.045, 0.045, 0.04))
man.data.materials.clear()
for m in (skin, boot, glove): man.data.materials.append(m)
bones = [g.name for g in man.vertex_groups]
for p in man.data.polygons:
    g = max(man.data.vertices[p.vertices[0]].groups, key=lambda g: g.weight).group
    n = bones[g]; p.material_index = 1 if n.startswith(('foot', 'ball', 'calf')) else 2 if n.startswith(('hand', 'index', 'middle', 'ring', 'pinky', 'thumb')) else 0

# 8. decimate
for o, key in ((shirt, 'shirt'), (pants, 'pants'), (vest, 'vest'), (helmet, 'helmet'), (wrap, 'helmet'), (man, 'body')):
    o.data.calc_loop_triangles(); n = len(o.data.loop_triangles)
    if n > TRIS[key]:
        d = o.modifiers.new('decimate', 'DECIMATE'); d.ratio = TRIS[key] / n
        with bpy.context.temp_override(object=o, active_object=o):
            bpy.ops.object.modifier_move_to_index(modifier='decimate', index=0); bpy.ops.object.modifier_apply(modifier='decimate')
    o.data.calc_loop_triangles(); print('TRIS', key, len(o.data.loop_triangles))

# 9. weapons: low-poly boxes/cylinders in the aim pose; stock butt at the gun bone, barrel along -Y
GUN = Vector((-0.16, -0.05, 1.41))
METAL, POLY, WOOD, OLIVE = (0.03, 0.03, 0.032), (0.05, 0.05, 0.045), (0.2, 0.09, 0.035), (0.13, 0.14, 0.09)


def weapon(name, parts):
    import bmesh
    bm = bmesh.new(); mats = []
    for kind, (x, y, z), size, rgb, *rot in parts:
        if rgb not in mats: mats.append(rgb)
        m = Matrix.Translation(GUN + Vector((x, y, z))) @ (Matrix.Rotation(rot[0], 4, 'X') if rot else Matrix())
        if kind == 'box': geom = bmesh.ops.create_cube(bm, size=1.0, matrix=m @ Matrix.Diagonal((*size, 1)))
        else: geom = bmesh.ops.create_cone(bm, segments=8, radius1=size[0], radius2=size[1], depth=size[2], cap_ends=True, matrix=m @ Matrix.Rotation(math.pi / 2, 4, 'X'))
        for f in {f for v in geom['verts'] for f in v.link_faces}: f.material_index = mats.index(rgb)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    for i, rgb in enumerate(mats):
        me.materials.append(material(f'{name}_{i}', rgb))
    return o


WEAPONS = {
    'W_M4': [('box', (0, -0.12, -0.03), (0.04, 0.24, 0.07), POLY), ('box', (0, -0.36, 0), (0.045, 0.24, 0.08), METAL), ('box', (0, -0.36, 0.055), (0.025, 0.2, 0.03), METAL),
             ('box', (0, -0.58, 0.005), (0.055, 0.2, 0.065), POLY), ('cyl', (0, -0.76, 0.01), (0.009, 0.009, 0.18), METAL), ('box', (0, -0.42, -0.1), (0.03, 0.06, 0.14), METAL, 0.2),
             ('box', (0, -0.29, -0.08), (0.03, 0.04, 0.1), POLY, -0.3)],
    'W_AK': [('box', (0, -0.12, -0.035), (0.04, 0.24, 0.065), WOOD), ('box', (0, -0.37, 0), (0.045, 0.26, 0.075), METAL), ('box', (0, -0.58, -0.005), (0.055, 0.17, 0.06), WOOD),
             ('cyl', (0, -0.55, 0.045), (0.012, 0.012, 0.22), METAL), ('cyl', (0, -0.76, 0.0), (0.01, 0.01, 0.24), METAL), ('box', (0, -0.44, -0.11), (0.03, 0.07, 0.16), METAL, 0.45),
             ('box', (0, -0.3, -0.08), (0.03, 0.04, 0.1), WOOD, -0.3)],
    'W_QBZ': [('box', (0, -0.3, 0), (0.05, 0.6, 0.11), OLIVE), ('box', (0, -0.36, 0.08), (0.02, 0.3, 0.04), OLIVE), ('box', (0, -0.12, -0.1), (0.03, 0.07, 0.13), METAL, 0.15),
              ('box', (0, -0.36, -0.09), (0.03, 0.04, 0.1), OLIVE, -0.3), ('cyl', (0, -0.7, 0.01), (0.009, 0.009, 0.2), METAL)],
    'W_Sniper': [('box', (0, -0.15, -0.03), (0.045, 0.3, 0.08), OLIVE), ('box', (0, -0.42, 0), (0.05, 0.26, 0.07), METAL), ('cyl', (0, -0.85, 0.01), (0.012, 0.01, 0.6), METAL),
                 ('cyl', (0, -0.42, 0.085), (0.025, 0.025, 0.3), METAL), ('box', (0, -0.33, -0.09), (0.03, 0.04, 0.1), OLIVE, -0.3)],
    'W_RPG': [('cyl', (0, -0.12, 0.03), (0.035, 0.035, 0.78), OLIVE), ('cyl', (0, -0.6, 0.03), (0.065, 0.02, 0.2), OLIVE), ('cyl', (0, 0.28, 0.03), (0.05, 0.035, 0.08), METAL),
              ('box', (0, -0.28, -0.07), (0.03, 0.04, 0.1), WOOD, -0.2), ('box', (0, -0.05, -0.07), (0.03, 0.04, 0.1), WOOD, -0.2)],
}
# Meshy weapons: muzzle along -X, up +Z in the source files. (glob, length m, rear end y so the shoulder sits at the origin, muzzle at +X, bore height above the gun bone)
# Launchers ride on top of the right shoulder: bore lifted over the shoulder joint, tube reaching back past it.
MESHY_WEAPONS = {'W_AK': ('*AK_47*', 0.88, 0.0), 'W_M4': ('*M4A1*', 0.84, 0.0), 'W_QBZ': ('*Bullpup*', 0.73, 0.0),
                 'W_RPG': ('*Rocket_Launcher*', 1.25, 0.5, False, 0.12), 'W_JAV': ('*Javelin*', 1.2, 0.5, True, 0.12)}


def meshy_weapon(name, pattern, length, rear, muzzle_pos_x=False, lift=0.0, tris=450, colours=4):
    import glob, os
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glob.glob(os.path.join(MESHY, pattern + '.glb'))[0])
    o = next(x for x in bpy.data.objects if x not in before and x.type == 'MESH')
    for x in [x for x in bpy.data.objects if x not in before and x is not o]: bpy.data.objects.remove(x)
    o.parent = None; o.data.transform(o.matrix_world); o.matrix_world = Matrix(); o.name = name
    if muzzle_pos_x: o.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))
    from mathutils.bvhtree import BVHTree
    img = next(n.image for n in o.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.colorspace_settings.name == 'sRGB')
    w, h = img.size; px = np.array(img.pixels[:]).reshape(h, w, 4)[:, :, :3]; px = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4)
    src_uv = o.data.uv_layers.active.data
    src_face_uv = [np.mean([src_uv[i].uv[:] for i in p.loop_indices], 0) for p in o.data.polygons]
    bvh = BVHTree.FromPolygons([v.co[:] for v in o.data.vertices], [p.vertices[:] for p in o.data.polygons])
    L = o.dimensions.x
    rm = o.modifiers.new('r', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = L / 140
    with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply(modifier='r')
    o.data.calc_loop_triangles(); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / len(o.data.loop_triangles))
    with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply(modifier='d')
    face_rgb = []
    for p in o.data.polygons:
        _, _, fi, _ = bvh.find_nearest(p.center); u, v = src_face_uv[fi]
        face_rgb.append(px[int(v * h) % h, int(u * w) % w])
    face_rgb = np.array(face_rgb)
    cent = face_rgb[np.linspace(0, len(face_rgb) - 1, colours).astype(int)]
    for _ in range(12):
        lab = np.argmin(((face_rgb[:, None] - cent[None]) ** 2).sum(-1), 1)
        cent = np.array([face_rgb[lab == k].mean(0) if (lab == k).any() else cent[k] for k in range(colours)])
    o.data.materials.clear()
    for k in range(colours): o.data.materials.append(material(f'{name}_{k}', tuple(cent[k])))
    for p, k in zip(o.data.polygons, lab): p.material_index = int(k)
    v = verts(o); L = v[:, 0].max() - v[:, 0].min(); sc = length / L
    tip = v[v[:, 0] < v[:, 0].min() + 0.03 * L]
    v = np.stack([-(v[:, 1] - v[:, 1].mean()), v[:, 0] - v[:, 0].max(), v[:, 2] - tip[:, 2].mean()], 1) * sc + [0, rear, lift]
    set_verts(o, v + np.array(GUN[:]))
    print('WEAPON', name, len(o.data.polygons), [tuple(round(x, 2) for x in c) for c in cent])
    return o


weapons = [weapon(n, p) for n, p in WEAPONS.items() if n not in MESHY_WEAPONS] + [meshy_weapon(n, *a) for n, a in MESHY_WEAPONS.items()]
GUN = Vector((0, 0, 0))
bag = weapon('G_Bag', [('box', (0, 0.2, 1.3), (0.3, 0.16, 0.36), (0.8, 0.79, 0.74)), ('box', (0, 0.285, 1.32), (0.06, 0.01, 0.2), (0.55, 0.03, 0.02)), ('box', (0, 0.285, 1.32), (0.2, 0.01, 0.06), (0.55, 0.03, 0.02))])
attach(bag, 'spine_03')
hr = bone_head('hand_r')
pistol = weapon('W_Pistol', [('box', (hr[0] - 0.12, hr[1], hr[2] + 0.04), (0.17, 0.03, 0.045), METAL), ('box', (hr[0] - 0.06, hr[1], hr[2] - 0.01), (0.035, 0.028, 0.09), METAL, 0)])
attach(pistol, 'hand_r')
GUN = Vector((-0.16, -0.05, 1.41))

# 10. gun bone on the chest; hands IK onto its grips
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones.new('gun'); eb.head = GUN; eb.tail = GUN + Vector((0, -0.3, 0)); eb.parent = arm.data.edit_bones['spine_03']; eb.use_deform = True
bpy.ops.object.mode_set(mode='OBJECT')
for w in weapons: attach(w, 'gun')
grip_r, grip_l = GUN + Vector((0, -0.29, -0.09)), GUN + Vector((0.0, -0.56, -0.04))
pole_r, pole_l = Vector((-0.5, 0.2, 1.0)), Vector((0.35, -0.35, 0.95))


def empty(name, at, bone):
    e = bpy.data.objects.new(name, None); scene.collection.objects.link(e); e.location = at
    if bone: bpy.context.view_layer.update(); attach(e, bone)
    return e


# launchers: right hand on the rear grip under the tube, left hand supporting it further forward
lgrip = {'r': empty('lgrip_r', GUN + Vector((0.0, -0.24, 0.01)), 'gun'), 'l': empty('lgrip_l', GUN + Vector((0.03, -0.47, 0.07)), 'gun')}
grips, iks = {}, {}
for side, grip, pole in (('r', grip_r, pole_r), ('l', grip_l, pole_l)):
    iks[side] = ik = arm.pose.bones[f'lowerarm_{side}'].constraints.new('IK'); ik.target = grips[side] = empty(f'grip_{side}', grip, 'gun')
    ik.pole_target = empty(f'pole_{side}', pole, 'spine_03'); ik.pole_angle = math.radians(-90); ik.chain_count = 2
    cr = arm.pose.bones[f'hand_{side}'].constraints.new('COPY_ROTATION'); cr.target = arm; cr.subtarget = 'gun'; cr.influence = 0.6

# 11. rifle clips: base clip + gun bone keyed every frame (follows the chest, stays level), baked with the IK result
READY = (Vector((0.04, -0.08, -0.16)), Matrix.Rotation(math.radians(16), 4, 'Z') @ Matrix.Rotation(math.radians(24), 4, 'X'))
AIM = (Vector((0, 0, 0)), Matrix())
CARRY = (Vector((0, 0, 0)), Matrix.Rotation(math.radians(-12), 4, 'X'))  # launcher on the shoulder, muzzle a little up
# (base clip, gun hold, recoil period in frames; 0 = none)
CLIPS = {
    'Idle': ('Idle_Loop', READY, 0), 'Shoot': ('Idle_Loop', AIM, 9), 'Run': ('Jog_Fwd_Loop', READY, 0),
    'RunShoot': ('Jog_Fwd_Loop', AIM, 0), 'Crouch': ('Crouch_Idle_Loop', AIM, 9), 'Death': ('Death01', None, 0),
    'L_Idle': ('Idle_Loop', CARRY, 0), 'L_Shoot': ('Idle_Loop', AIM, 60), 'L_Run': ('Jog_Fwd_Loop', CARRY, 0),
    'L_RunShoot': ('Jog_Fwd_Loop', AIM, 0), 'L_Crouch': ('Crouch_Idle_Loop', AIM, 70),
}
gun, chest = arm.pose.bones['gun'], arm.pose.bones['spine_03']
gun_rest = gun.bone.matrix_local.copy(); rel = chest.bone.matrix_local.inverted() @ gun_rest
baked = []
for k in ('U_Idle', 'U_Run', 'Work', 'P_Idle', 'P_Shoot'): CLIPS[k] = ({'U_Idle': 'Idle_Loop', 'U_Run': 'Jog_Fwd_Loop', 'Work': 'Fixing_Kneeling', 'P_Idle': 'Pistol_Idle_Loop', 'P_Shoot': 'Pistol_Shoot'}[k], None, 0)
for name, (src_name, hold, recoil) in CLIPS.items():
    for pb in arm.pose.bones:
        for c in pb.constraints: c.mute = hold is None and name != 'Death'
    for side, ik in iks.items(): ik.target = lgrip[side] if name.startswith('L_') else grips[side]
    src_act = base_actions[src_name]; act = src_act.copy(); act.name = f'tmp_{name}'
    arm.animation_data.action = act
    f0, f1 = (int(round(x)) for x in src_act.frame_range)
    for f in range(f0, f1 + 1):
        gun.matrix_basis = Matrix(); scene.frame_set(f)
        k = max(0.0, 1 - ((f - f0) % recoil) / 4) if recoil else 0.0
        kick = Matrix.Translation((0, 0.05 * k, 0.01 * k)) @ Matrix.Rotation(math.radians(6) * k, 4, 'X')
        if hold is None: gun.matrix = chest.matrix @ rel
        else: gun.matrix = Matrix.Translation((chest.matrix @ rel).translation + hold[0]) @ hold[1] @ kick @ gun_rest.to_3x3().to_4x4()
        gun.keyframe_insert('location', frame=f); gun.keyframe_insert('rotation_quaternion', frame=f)
    with bpy.context.temp_override(active_object=arm, object=arm, selected_objects=[arm], selected_editable_objects=[arm], selected_pose_bones=list(arm.pose.bones)):
        bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.select_all(action='SELECT')
        bpy.ops.nla.bake(frame_start=f0, frame_end=f1, only_selected=False, visual_keying=True, clear_constraints=False, use_current_action=False, bake_types={'POSE'})
        bpy.ops.object.mode_set(mode='OBJECT')
    out = arm.animation_data.action; out.name = name; baked.append(out); bpy.data.actions.remove(act)
    print('CLIP', name, f0, f1)

for pb in arm.pose.bones:
    for c in list(pb.constraints): pb.constraints.remove(c)
for e in [o for o in bpy.data.objects if o.type == 'EMPTY']: bpy.data.objects.remove(e)
for a in list(bpy.data.actions):
    if a not in baked: bpy.data.actions.remove(a)
arm.animation_data.action = None
for t in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(t)
for name in CLIPS:
    a = bpy.data.actions[name]; t = arm.animation_data.nla_tracks.new(); t.name = name; st = t.strips.new(name, int(a.frame_range[0]), a)
    if a.slots and hasattr(st, 'action_slot'): st.action_slot = a.slots[0]
for pb in arm.pose.bones: pb.matrix_basis = Matrix()

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animation_mode='NLA_TRACKS', export_texcoords=False, export_yup=True, export_apply=False)

if PREVIEW:
    import os
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.2; cam.location = (3.2, -4.0, 1.2); cam.rotation_euler = (math.radians(84), 0, math.radians(38))
    scene.render.engine = 'BLENDER_WORKBENCH'; scene.display.shading.color_type = 'MATERIAL'; scene.render.resolution_x = 420; scene.render.resolution_y = 560
    scene.render.image_settings.media_type = 'IMAGE'; scene.render.image_settings.file_format = 'PNG'
    for t in arm.animation_data.nla_tracks: t.mute = True
    for w in weapons: w.hide_render = w.name != 'W_M4'
    for name in CLIPS:
        arm.animation_data.action = bpy.data.actions[name]; f0, f1 = bpy.data.actions[name].frame_range
        for k, f in enumerate((f0 + (f1 - f0) * 0.25, f0 + (f1 - f0) * 0.75)):
            scene.frame_set(int(f)); scene.render.filepath = os.path.join(PREVIEW[0], f'{name}_{k}.png'); bpy.ops.render.render(write_still=True)
    cam.data.ortho_scale = 1.3
    for wn in ('W_JAV', 'W_RPG'):
        for w in weapons: w.hide_render = w.name != wn
        for name in ('L_Idle', 'L_Shoot', 'L_Run', 'L_Crouch'):
            arm.animation_data.action = bpy.data.actions[name]; f0, f1 = bpy.data.actions[name].frame_range; scene.frame_set(int(f0 + (f1 - f0) * 0.3) if name != 'L_Shoot' else int(f0) + 2)
            for k, (loc, rz) in enumerate((((-3.0, 0.0, 1.3), -90), ((-1.8, -2.4, 1.3), -37))):
                cam.location = loc; cam.rotation_euler = (math.radians(88), 0, math.radians(rz)); scene.render.filepath = os.path.join(PREVIEW[0], f'{wn}_{name}_{k}.png'); bpy.ops.render.render(write_still=True)
    for w in weapons: w.hide_render = w.name != 'W_M4'
    arm.animation_data.action = bpy.data.actions['Shoot']; scene.frame_set(4); cam.data.ortho_scale = 1.0
    for k, (loc, rz) in enumerate((((1.6, -2.6, 1.35), 32), ((-2.6, -1.6, 1.35), -58), ((0.3, -3.0, 1.35), 6))):
        cam.location = loc; cam.rotation_euler = (math.radians(88), 0, math.radians(rz)); scene.render.filepath = os.path.join(PREVIEW[0], f'close_{k}.png'); bpy.ops.render.render(write_still=True)
