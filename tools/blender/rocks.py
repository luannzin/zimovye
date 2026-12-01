# Rocks for Zimovye: four outcrops (layered, jointed, flat-topped) and four boulders, each at two
# levels of detail, into one GLB. Geometry, and in COLOR_0 (gfx/models.ts) r = 0 (rocks don't sway)
# and g = ambient occlusion cast from each vertex: the joints, the hollows under the beds and the foot
# where the rock meets the ground go dark. The game shades them itself (gfx/flora.ts).
#
#   blender -b --factory-startup -t 4 --python tools/blender/rocks.py -- apps/client/public/models/rocks.glb
#
# Deterministic: every shape comes from mathutils.noise at fixed offsets.
import math
import sys

import bmesh
import bpy
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)


def shape(seed, kind):
    """A displaced icosphere. `kind`: 'crag' (bedded outcrop) or 'boulder' (rounded, cracked)."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1.0)
    o = Vector((seed * 7.31, seed * 3.17, seed * 5.53))
    if kind == "crag":
        sx, sy, sz = 2.3 + 0.3 * math.sin(seed), 1.6, 1.5 + 0.2 * math.cos(seed * 2)
    else:
        sx, sy, sz = 1.15 + 0.15 * math.sin(seed), 0.8, 1.0
    tilt = 0.22 * math.sin(seed * 3.7)
    for v in bm.verts:
        p = v.co.copy()
        # broad lumps, then sharp ridged detail
        f = noise.fractal(p * 1.2 + o, 0.9, 2.1, 5, noise_basis="PERLIN_ORIGINAL")
        r = noise.ridged_multi_fractal(p * 3.1 + o, 1.0, 2.0, 4, 1.0, 2.0, noise_basis="PERLIN_ORIGINAL")
        d = 1 + 0.2 * f + 0.05 * r
        x, y, z = p.x * d * sx, p.z * d * sy, p.y * d * sz  # Blender z-up -> y is height here
        # joints: vertical cracks along voronoi cell edges
        dist, _ = noise.voronoi(Vector((x * 0.9, z * 0.9, 0)) + o, distance_metric="DISTANCE")
        crack = max(0.0, 0.18 - (dist[1] - dist[0])) / 0.18
        x *= 1 - 0.06 * crack
        z *= 1 - 0.06 * crack
        if kind == "crag":
            y += x * tilt
            bed = round(y / 0.42) * 0.42
            y += (bed - y) * 0.6
            if y > 1.15:
                y = 1.15 + (y - 1.15) * 0.2
            y -= 0.35
        else:
            if y < -0.25:
                y = -0.25 + (y + 0.25) * 0.3
        # back to Blender's axes (glTF export turns z-up into y-up)
        v.co = Vector((x, -z, y))
    # (taking the sphere's z as the height and its y as depth mirrors it, which turns every face
    # inward: the game culls a face by its winding, so an inside-out rock shows its far side's inside,
    # and a crag sunk in a slope looked cut open, the slope showing through it)
    bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return bm


# rays over the hemisphere a vertex's normal faces, cosine-weighted (a spiral), as survivor.py casts them
RAYS = []
for i in range(32):
    r = math.sqrt((i + 0.5) / 32)
    a = i * 2.39996
    RAYS.append(Vector((math.cos(a) * r, math.sin(a) * r, math.sqrt(max(0.0, 1 - r * r)))))
# the ground the rock stands in: a wide plane at its foot (the game sets a rock's origin on the land)
GROUND = BVHTree.FromPolygons(
    [Vector((-30, -30, 0)), Vector((30, -30, 0)), Vector((30, 30, 0)), Vector((-30, 30, 0))], [(0, 1, 2, 3)]
)


def cast_ao(me, reach=1.6):
    """How much of the sky each vertex sees past the rock itself and the ground, 1 open .. 0 shut in."""
    tree = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    ao = []
    for v in me.vertices:
        n = v.normal
        t = n.orthogonal().normalized()
        bt = n.cross(t)
        o = v.co + n * 0.01
        hit = 0
        for d in RAYS:
            w = t * d.x + bt * d.y + n * d.z
            if tree.ray_cast(o, w, reach)[0] is not None or GROUND.ray_cast(o, w, reach)[0] is not None:
                hit += 1
        ao.append(1 - hit / len(RAYS))
    # softened once over the mesh's edges
    nb = [[] for _ in me.vertices]
    for e in me.edges:
        a, b = e.vertices
        nb[a].append(b)
        nb[b].append(a)
    col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = col
    for i in range(len(me.vertices)):
        s = (ao[i] * 2 + sum(ao[j] for j in nb[i])) / (2 + len(nb[i]))
        col.data[i].color = (0.0, max(0.15, min(1.0, s)), 0.0, 1.0)


def lods(name, bm, ratios):
    for i, ratio in enumerate(ratios):
        me = bpy.data.meshes.new(f"{name}_lod{i}")
        bm.to_mesh(me)
        ob = bpy.data.objects.new(f"{name}_lod{i}", me)
        bpy.context.collection.objects.link(ob)
        if ratio < 1:
            m = ob.modifiers.new("decimate", "DECIMATE")
            m.ratio = ratio
            # (applied here, so the occlusion is cast from the mesh as it ships)
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.modifier_apply(modifier=m.name)
        ob.data.shade_smooth()
        cast_ao(ob.data)


for s in range(4):
    # 20480 faces before decimating: about 3000 and 400 for a crag, 1600 and 300 for a boulder
    lods(f"crag{s}", shape(s + 1, "crag"), [0.15, 0.02])
    lods(f"boulder{s}", shape(s + 11, "boulder"), [0.08, 0.015])

bpy.ops.export_scene.gltf(
    filepath=out,
    export_format="GLB",
    export_apply=True,
    export_materials="NONE",
    export_texcoords=False,
    export_normals=True,
    export_vertex_color="ACTIVE",
    export_active_vertex_color_when_no_material=True,
    export_yup=True,
)
print("wrote", out)
