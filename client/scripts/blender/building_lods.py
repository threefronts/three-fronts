# Adds a <name>_lod copy of every building in public/models/buildings.glb; the renderer swaps to it when zoomed out.
# blender -b --factory-startup --python scripts/blender/building_lods.py -- public/models/buildings.glb [share]
# Run after buildings_glb.py. Cells are separate shells (see cut_cells there), so decimating can not merge two cells.
import bpy, sys

GLB, *REST = sys.argv[sys.argv.index('--') + 1:]
SHARE = float(REST[0]) if REST else 0.25

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
scene = bpy.context.scene
for o in [o for o in bpy.data.objects if o.name.endswith('_lod') or o.type != 'MESH']: bpy.data.objects.remove(o)
for o in list(bpy.data.objects):
    lod = o.copy(); lod.data = o.data.copy(); lod.name = f'{o.name}_lod'; scene.collection.objects.link(lod)
    lod.data.calc_loop_triangles(); n = len(lod.data.loop_triangles)
    d = lod.modifiers.new('d', 'DECIMATE'); d.ratio = SHARE
    with bpy.context.temp_override(object=lod, active_object=lod): bpy.ops.object.modifier_apply(modifier='d')
    lod.data.calc_loop_triangles(); print('LOD', o.name, n, '->', len(lod.data.loop_triangles))
bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', export_texcoords=False, export_yup=True, export_extras=True, export_attributes=True, export_vertex_color='ACTIVE', export_normals=False)
