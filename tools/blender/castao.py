# Ambient occlusion cast from each vertex, shared by survivor.py and rocks.py: rays over the
# hemisphere the vertex's normal faces (a cosine-weighted spiral), how many of them something stops
# within reach, softened once over the mesh's edges. Cast rather than baked: deterministic, and
# blind to what's inside.
import math

from mathutils import Vector
from mathutils.bvhtree import BVHTree


def rays(n):
    """`n` directions over the hemisphere about +z, cosine-weighted."""
    out = []
    for i in range(n):
        r = math.sqrt((i + 0.5) / n)
        a = i * 2.39996
        out.append(Vector((math.cos(a) * r, math.sin(a) * r, math.sqrt(max(0.0, 1 - r * r)))))
    return out


def occluders(meshes, extra=()):
    """One tree over the meshes' faces (their own coordinates), and any (verts, faces) in `extra`."""
    verts, polys = [], []
    for me in meshes:
        base = len(verts)
        verts += [v.co.copy() for v in me.vertices]
        polys += [tuple(base + i for i in p.vertices) for p in me.polygons]
    for vs, fs in extra:
        base = len(verts)
        verts += [Vector(v) for v in vs]
        polys += [tuple(base + i for i in f) for f in fs]
    return BVHTree.FromPolygons(verts, polys)


def cast(me, tree, dirs, reach, lift):
    """How much of the sky each vertex of `me` sees, 1 open .. 0 shut in, softened once."""
    ao = []
    for v in me.vertices:
        n = v.normal
        t = n.orthogonal().normalized()
        bt = n.cross(t)
        o = v.co + n * lift
        hit = 0
        for d in dirs:
            if tree.ray_cast(o, t * d.x + bt * d.y + n * d.z, reach)[0] is not None:
                hit += 1
        ao.append(1 - hit / len(dirs))
    nb = [[] for _ in me.vertices]
    for e in me.edges:
        a, b = e.vertices
        nb[a].append(b)
        nb[b].append(a)
    return [(ao[i] * 2 + sum(ao[j] for j in nb[i])) / (2 + len(nb[i])) for i in range(len(me.vertices))]
