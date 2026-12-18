# Adds a <name>_lod copy of every building in public/models/buildings.glb; the renderer swaps to it when zoomed out.
# blender -b --factory-startup --python scripts/blender/building_lods.py -- public/models/buildings.glb [share]
# Run after buildings_glb.py. Cells are separate shells (see cut_cells there), so decimating can not merge two cells.
import bpy, sys
import numpy as np

GLB, *REST = sys.argv[sys.argv.index('--') + 1:]
SHARE = float(REST[0]) if REST else 0.6
MAX_DRIFT = 0.05
# flat models whose detail is all vertex colour (the helipad H): decimating smears it and they are few, so they keep full detail
NO_LOD = {'helipad'}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
scene = bpy.context.scene
for o in [o for o in bpy.data.objects if o.name.endswith('_lod') or o.type != 'MESH']: bpy.data.objects.remove(o)


def bounds(o): v = np.array([x.co[:] for x in o.data.vertices]); return np.concatenate([v.min(0), v.max(0)])


def decimate(o, share):
    lod = o.copy(); lod.data = o.data.copy(); lod.name = f'{o.name}_lod'; scene.collection.objects.link(lod)
    d = lod.modifiers.new('d', 'DECIMATE'); d.ratio = share
    with bpy.context.temp_override(object=lod, active_object=lod): bpy.ops.object.modifier_apply(modifier='d')
    return lod


# some models (house_4) collapse into shards at low ratios: step the ratio up until the outline holds
for o in [o for o in bpy.data.objects if o.name not in NO_LOD]:
    o.data.calc_loop_triangles(); n = len(o.data.loop_triangles); share = SHARE
    while (lod := decimate(o, share)) and share < 0.9 and np.abs(bounds(lod) - bounds(o)).max() > MAX_DRIFT:
        bpy.data.objects.remove(lod); share += 0.1
    lod.data.calc_loop_triangles(); print('LOD', o.name, n, '->', len(lod.data.loop_triangles), 'share', round(share, 2))
bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', export_texcoords=True, export_yup=True, export_extras=True, export_attributes=True, export_vertex_color='ACTIVE', export_normals=False)
