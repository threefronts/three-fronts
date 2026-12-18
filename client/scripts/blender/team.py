# Player-colour marking shared by the Meshy pipelines. In the source model, faces under a material whose name starts with
# "team" take the player colour. Remeshing and decimating rebuild every face, so each output face looks up the nearest source
# face and joins a "team" material; the renderer paints the faces of that material.
import numpy as np
from mathutils.bvhtree import BVHTree


def team_lookup(o):
    slots = {i for i, m in enumerate(o.data.materials) if m and m.name.lower().startswith('team')}
    if not slots: return None
    flags = np.array([p.material_index in slots for p in o.data.polygons])
    bvh = BVHTree.FromPolygons([v.co[:] for v in o.data.vertices], [p.vertices[:] for p in o.data.polygons])
    return lambda point: bool(flags[bvh.find_nearest(point)[2]])


def mark_team(o, is_team, name='team'):
    # a copy of the body material, so textured models keep their map on team faces
    if not is_team: return
    me = o.data; m = me.materials[0].copy(); m.name = name; me.materials.append(m); slot = len(me.materials) - 1
    for p in me.polygons:
        if is_team(p.center): p.material_index = slot
