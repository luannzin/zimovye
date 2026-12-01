# Trees for Zimovye: broadleaf oaks and dead trees, grown by space colonization (Runions 2007)
# into a crown envelope, thickened by the pipe model (a parent's area is its children's), skinned
# into one merged trunk-and-branch mesh, and crowned with twig cards; and spruces built bough by
# bough with their snow (spruce() below). Two levels of detail each; far off the game draws
# impostors it bakes from these (gfx/impostor.ts).
#
#   blender -b --factory-startup -t 4 --python tools/blender/trees.py -- apps/client/public/models/trees.glb
#
# Every leaf vertex carries COLOR_0 = (sway, ao, 0, 1): how far it moves in the wind and how much sky
# it sees from inside the crown. Leaf UVs use the game's atlas (cell 0, 0: broadleaf; 1, 1: moss),
# with v up as in three.js; models.ts flips them back after glTF's flip. Deterministic.
import math
import random
import sys

import bmesh
import bpy
from mathutils import Vector, kdtree, noise

out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)


def grow(rng, trunk_h, lean, center, radii, attractors, step=0.42, influence=2.4, kill=0.85, iters=90):
    """Space colonization: returns nodes (positions) and their parents (-1 for the root)."""
    pts = []
    while len(pts) < attractors:
        p = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))
        if p.length > 1:
            continue
        # lumpy envelope: some lobes reach further than others
        lump = 1 + 0.25 * noise.noise(p * 2.2 + Vector((rng.random() * 0, 3.1, 7.7)))
        q = Vector((p.x * radii.x, p.y * radii.y, p.z * radii.z)) * lump + center
        pts.append(q)
    nodes = [Vector((0, 0, -0.6))]
    parents = [-1]
    # the trunk, straight-ish up to where the crown starts
    d = Vector((lean.x, lean.y, 1)).normalized()
    while nodes[-1].z < trunk_h:
        nodes.append(nodes[-1] + d * step)
        parents.append(len(nodes) - 2)
        d = (d + Vector((rng.uniform(-0.06, 0.06), rng.uniform(-0.06, 0.06), 0))).normalized()
    alive = pts
    for _ in range(iters):
        if not alive:
            break
        tree = kdtree.KDTree(len(nodes))
        for i, n in enumerate(nodes):
            tree.insert(n, i)
        tree.balance()
        pull = {}
        for a in alive:
            co, i, dist = tree.find(a)
            if dist < influence:
                pull.setdefault(i, Vector()).__iadd__((a - co).normalized())
        if not pull:
            break
        for i, v in pull.items():
            v = (v.normalized() + Vector((0, 0, 0.12))).normalized()
            nodes.append(nodes[i] + v * step)
            parents.append(i)
        tree = kdtree.KDTree(len(nodes))
        for i, n in enumerate(nodes):
            tree.insert(n, i)
        tree.balance()
        alive = [a for a in alive if tree.find(a)[2] > kill]
    return nodes, parents


def radii_of(nodes, parents, tip=0.022, flare=1.25):
    """Pipe model: a node's radius squared is the sum of its children's."""
    n = len(nodes)
    kids = [[] for _ in range(n)]
    for i, p in enumerate(parents):
        if p >= 0:
            kids[p].append(i)
    r = [0.0] * n
    for i in range(n - 1, -1, -1):
        r[i] = tip if not kids[i] else math.sqrt(sum(r[k] ** 2 for k in kids[i]))
    r[0] *= flare
    if n > 1:
        r[1] *= (1 + flare) / 2
    return r


def bark(name, nodes, parents, r, min_r, subdiv, ratio, seed):
    keep = [i for i in range(len(nodes)) if r[i] >= min_r]
    index = {i: k for k, i in enumerate(keep)}
    me = bpy.data.meshes.new(name)
    verts = [nodes[i] for i in keep]
    edges = [(index[parents[i]], index[i]) for i in keep if parents[i] >= 0 and parents[i] in index]
    me.from_pydata(verts, edges, [])
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    skin = ob.modifiers.new("skin", "SKIN")
    skin.use_smooth_shade = True
    sv = me.skin_vertices[""].data
    for k, i in enumerate(keep):
        sv[k].radius = (r[i], r[i])
        sv[k].use_root = k == 0
    if subdiv:
        s = ob.modifiers.new("subdiv", "SUBSURF")
        s.levels = subdiv
        s.render_levels = subdiv
    tex = bpy.data.textures.new(f"{name}_bark", "CLOUDS")
    tex.noise_scale = 0.35
    disp = ob.modifiers.new("bark", "DISPLACE")
    disp.texture = tex
    disp.strength = 0.05
    disp.mid_level = 0.5
    if ratio < 1:
        dec = ob.modifiers.new("decimate", "DECIMATE")
        dec.ratio = ratio
    return ob


def leaves(name, cards, center, radius):
    """Cards: (position, size, facing, cell, hang). Normals point out of the crown."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    col = bm.verts.layers.float_color.new("Col")
    normals = []
    for p, size, face, cell, hang in cards:
        out_v = Vector(((p.x - center.x), (p.y - center.y), (p.z - center.z) * 1.3))
        depth = min(1.0, out_v.length / radius)
        out_v.normalize()
        ao = max(0.3, min(1.0, 0.25 + depth * 0.85)) * (0.8 if p.z < center.z - 1 else 1.0)
        f = face.normalized()
        side = Vector((0, 0, 1)).cross(f)
        if side.length < 1e-3:
            side = Vector((1, 0, 0))
        side.normalize()
        up = f.cross(side).normalized()
        if hang:
            up = Vector((0, 0, 1))
        roll = random.random() * 6.283 if not hang else 0
        X = side * math.cos(roll) + up * math.sin(roll)
        Y = up * math.cos(roll) - side * math.sin(roll)
        w = size / 2
        oy = -size / 2 if hang else 0
        u0, v0 = cell[0] * 0.5, (1 - cell[1]) * 0.5
        quad = []
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            v = bm.verts.new(p + X * (sx * w) + Y * (sy * w + oy))
            v[col] = (1.0 if not hang else 0.9, ao, 0.0, 1.0)
            quad.append((v, (u0 + (sx + 1) * 0.25, v0 + (sy + 1) * 0.25)))
            normals.append(Vector((out_v.x, out_v.y, 0.2 if hang else out_v.z)).normalized())
        face_ = bm.faces.new([q[0] for q in quad])
        for loop, (_, uv) in zip(face_.loops, quad):
            loop[uv_layer].uv = uv
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.normals_split_custom_set_from_vertices(normals)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def oak(seed):
    """A winter oak: the limbs bare to the eye, last year's leaves held dead and brown in clumps on
    the lower and inner twigs (marcescence: the crown's top lets them go first)."""
    rng = random.Random(seed)
    random.seed(seed)
    H = 3.6 + rng.random() * 1.4
    lean = Vector((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), 0))
    radii = Vector((5.2 + rng.random() * 1.6, 5.2 + rng.random() * 1.6, 3.6 + rng.random() * 1.2))
    center = Vector((lean.x * 6, lean.y * 6, H + radii.z * 0.85))
    nodes, parents = grow(rng, H, lean, center, radii, 1400)
    r = radii_of(nodes, parents)
    # finer twigs near: the limbs are what the eye sees between the clumps
    bark(f"oak{seed}_bark_lod0", nodes, parents, r, 0.03, 1, 0.2, seed)
    bark(f"oak{seed}_bark_lod1", nodes, parents, r, 0.07, 0, 0.35, seed)
    twigs = [i for i in range(len(nodes)) if r[i] < 0.05 and nodes[i].z > H * 0.8]
    top = max(nodes[i].z for i in twigs)
    # clumps: a twig and its neighbours, kept more often low and inside the crown
    def held(i):
        p = nodes[i]
        up = (p.z - H) / max(1e-3, top - H)
        out = Vector((p.x - center.x, p.y - center.y, 0)).length / max(radii.x, radii.y)
        return 0.85 - 0.75 * max(0.0, up - 0.45) / 0.55 - 0.25 * max(0.0, out - 0.6)
    seeds = [i for i in rng.sample(twigs, len(twigs)) if rng.random() < held(i)][:95]
    near = []
    clumps = []
    for i in seeds:
        c = nodes[i] + Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), -0.1))
        clumps.append(c)
        out_v = (c - center).normalized()
        for _ in range(rng.randint(4, 7)):
            p = c + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.7, 0.5))) * 0.38
            face = Vector((rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), rng.uniform(-0.4, 0.4))) + out_v * 0.8
            near.append((p, 0.55 + rng.random() * 0.4, face, (0, 0), False))
    # moss hanging from the lower limbs
    lows = [i for i in range(len(nodes)) if 0.06 < r[i] < 0.2 and nodes[i].z < center.z]
    for i in rng.sample(lows, min(len(lows), 4)):
        near.append((nodes[i], 0.9 + rng.random() * 1.2, Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)), (1, 1), True))
    R = (radii.x + radii.y + radii.z) / 3
    leaves(f"oak{seed}_leaves_lod0", near, center, R)
    # far: one card a clump, the size of the clump
    far = [(c, 1.25 + rng.random() * 0.3, (c - center).normalized() + Vector((rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4), 0.2)), (0, 0), False) for c in clumps]
    leaves(f"oak{seed}_leaves_lod1", far, center, R)


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Mesh:
    """Vertices with (sway, ao, extra) colours, UVs and normals of their own, made into one object."""

    def __init__(self):
        self.v, self.n, self.uv, self.c, self.f = [], [], [], [], []

    def vert(self, p, n, uv, col):
        self.v.append(Vector(p))
        self.n.append(Vector(n).normalized())
        self.uv.append(uv)
        self.c.append(col)
        return len(self.v) - 1

    def quad(self, a, b, c, d):
        self.f.append((a, b, c, d))

    def make(self, name, normals=True):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in self.v], [], self.f)
        uvl = me.uv_layers.new(name="UVMap")
        for poly in me.polygons:
            poly.use_smooth = True
            for li in poly.loop_indices:
                uvl.data[li].uv = self.uv[me.loops[li].vertex_index]
        col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        for i, c in enumerate(self.c):
            col.data[i].color = (c[0], c[1], c[2], 1.0)
        me.color_attributes.active_color = col
        if normals:
            me.normals_split_custom_set_from_vertices([tuple(n) for n in self.n])
        ob = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(ob)
        return ob


def tube(m, pts, radii, sides, col, ring_twist=0.0):
    """A closed tube along pts with a radius per point; col(i, k) gives the colour of ring i."""
    base = len(m.v)
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = Vector((0, 0, 1)).cross(t)
        if a.length < 1e-3:
            a = Vector((1, 0, 0))
        a.normalize()
        b = t.cross(a).normalized()
        for k in range(sides):
            th = k / sides * math.tau + ring_twist * i
            n = a * math.cos(th) + b * math.sin(th)
            rr = radii[i](th) if callable(radii[i]) else radii[i]
            m.vert(p + n * rr, n, (k / sides, i / max(1, len(pts) - 1)), col(i, k))
    for i in range(len(pts) - 1):
        for k in range(sides):
            a0 = base + i * sides + k
            a1 = base + i * sides + (k + 1) % sides
            m.quad(a0, a1, a1 + sides, a0 + sides)


# The spruce's boughs: ids run 0..NB-1 and are carried in COLOR_0.b as (id + 1.5) / 256 (0 on the
# trunk), so the game can drop the snow off one bough and spring it up (gfx/boughs.ts: BOUGHS).
NB = 250


def spruce(seed):
    """A spruce in the snow, after refs/trees: whorls of drooping boughs with dark gaps between them,
    each bough a spray of branchlets (two layers, the lower ones hung with a curtain of twigs), snow
    lying along its top as its own lumpy ridge, a barked trunk whose foot flares out under the snow.

    COLOR_0 = (sway, ao, bough): sway runs 0 at the trunk to 1 at a bough's tip (how far it moves);
    ao how much sky it sees from inside the crown (on the bark, how far it's out of the driven snow).
    Atlas cell (1, 0), v up: the spray seen from above, its snow keyed white on the branchlets."""
    rng = random.Random(1000 + seed)
    H = 15.5 + rng.random() * 3.0
    base = 1.65 + rng.random() * 0.35
    R0 = 3.15 + rng.random() * 0.3
    trunk_r = 0.3

    # --- the boughs, as curves: (id, whorl height share, points, frames)
    boughs = []
    y = base
    whorl = 0
    phase = rng.random() * math.tau
    while y < H - 1.0 and len(boughs) < NB - 6:
        th = (y - base) / (H - base)
        k = 5 if th < 0.6 else 4 if th < 0.85 else 3
        for j in range(k):
            if len(boughs) >= NB - 6:
                break
            a = phase + j / k * math.tau + rng.uniform(-0.3, 0.3)
            # (the top a narrow spire: short boughs turned up)
            L = R0 * (1 - th) ** 1.05 * rng.uniform(0.8, 1.08) + 0.35
            up0 = 0.1 + 0.85 * th**1.6 + rng.uniform(-0.05, 0.05)
            droop = 0.95 - 0.6 * th + rng.uniform(-0.1, 0.1)
            curl = rng.uniform(-0.12, 0.12) * L
            boughs.append(bough_curve(len(boughs), th, y + rng.uniform(-0.08, 0.08), a, L, up0, droop, curl))
        phase += 2.4
        whorl += 1
        y += (0.3 + 0.3 * (1 - th)) * rng.uniform(0.85, 1.15)
    # the leader's own little whorl at the top
    for j in range(3):
        a = rng.random() * math.tau
        boughs.append(bough_curve(len(boughs), 0.97, H - 0.7 + j * 0.18, a, 0.45, 0.9, 0.3, 0))
    crown_c = Vector((0, 0, base + (H - base) * 0.4))

    def crown_out(p):
        """The crown's own outward normal at p: the canopy lights as one mass."""
        return Vector((p.x, p.y, (p.z - crown_c.z) * 0.35 + 0.6)).normalized()

    def ao_at(p, th):
        """Deep in the crown and low down, less sky."""
        reach = R0 * (1 - th) ** 1.05 + 0.35
        out = min(1.0, Vector((p.x, p.y, 0)).length / reach)
        return max(0.25, min(1.0, (0.3 + 0.7 * out) * (0.65 + 0.35 * th)))

    for lod in (0, 1):
        leaves_m, snow_m, bark_m = Mesh(), Mesh(), Mesh()
        cards = random.Random(77 + seed)
        for b in boughs:
            bid, th, P, T, S, U, L = b
            # (far off every other bough below the spire, its neighbours' sprays widened to cover it)
            if lod == 1 and bid % 2 and th < 0.8:
                continue
            idc = (bid + 1.5) / 256
            W = 0.3 + 0.32 * L
            sprays(leaves_m, b, lod, cards, crown_out, ao_at, idc)
            snow_ridge(snow_m, b, W, 6 if lod == 0 else 3, 4 if lod == 0 else 3, idc, rng, ao_at)
            if lod == 0:
                # the bough's own wood, under its needles (its snow is the needles' to keep off)
                pts = [P(s) - U(s) * 0.03 for s in (0, 0.3, 0.65, 1.0)]
                rad = [0.035 + 0.018 * L, 0.025 + 0.01 * L, 0.014, 0.006]
                tube(bark_m, pts, rad, 3, lambda i, k, b=b: ((0.0, 0.3, 0.65, 1.0)[i], 0.2, idc))
        # the leader: the top shoot, sprays stood on end round it
        for j in range(3 if lod == 0 else 2):
            a = j * math.pi / (3 if lod == 0 else 2) + seed
            d = Vector((math.cos(a), math.sin(a), 0))
            base_i = len(leaves_m.v)
            for (x, yv) in ((-1, 0), (1, 0), (1, 1), (-1, 1)):
                w = 0.6 * (1 - yv * 0.5)
                p = Vector((0, 0, H - 1.8 + yv * 2.0)) + d * (x * w / 2)
                leaves_m.vert(p, crown_out(p) * 0.7 + Vector((0, 0, 0.4)), (0.5 + (x + 1) / 4, 0.5 + 0.5 * yv), (0.6 * yv, 1.0, 0.0))
            leaves_m.quad(base_i, base_i + 1, base_i + 2, base_i + 3)
        # the trunk: tapering, flared out at the foot into lobes that go on down under the snow
        top = H - 0.7
        zs = [-1.8, -1.2, -0.7, -0.3, 0.0, 0.3, 0.7, 1.3, 2.2] + [2.2 + (top - 2.2) * k / 6 for k in range(1, 7)]
        if lod == 1:
            zs = [-1.6, -0.4, 0.3, 1.5] + [1.5 + (top - 1.5) * k / 3 for k in range(1, 4)]
        lobe = rng.random() * math.tau

        def rad_at(z):
            r = trunk_r * max(0.0, 1 - z / H) ** 0.9 + 0.02
            f = smooth(0.8, -1.2, z) ** 1.4
            return lambda a: r * (1 + 1.25 * f * (0.5 + 0.5 * math.cos(5 * a + lobe)) + 0.35 * f)

        pts = [Vector((math.sin(z * 0.37 + seed) * 0.03, math.cos(z * 0.29) * 0.03, z)) for z in zs]
        # (ao: under its own crown the trunk is out of the driven snow; the game reads it for the plaster)
        tube(
            bark_m,
            pts,
            [rad_at(z) for z in zs],
            12 if lod == 0 else 6,
            # (the drooping boughs close round the bare foot too, and down in the well it's in shade)
            lambda i, k: (0.3 * (zs[i] / H) ** 2, 0.55 - 0.3 * smooth(0.4, -0.4, zs[i]) - 0.35 * smooth(base - 0.4, base + 1.0, zs[i]), 0.0),
        )
        if lod == 0:
            # dead twigs on the bare trunk below the crown and inside it
            for _ in range(16):
                z = rng.uniform(0.6, base + 3.0)
                a = rng.random() * math.tau
                d = Vector((math.cos(a), math.sin(a), -0.35)).normalized()
                L = rng.uniform(0.25, 0.7) * (1.0 if z < base else 1.6)
                p0 = Vector((0, 0, z)) + Vector((math.cos(a), math.sin(a), 0)) * rad_at(z)(a) * 0.9
                tube(bark_m, [p0, p0 + d * L * 0.5 + Vector((0, 0, -0.05)), p0 + d * L], [0.018, 0.01, 0.004], 3, lambda i, k, z=z: (0.05, 0.45 if z < base else 0.25, 0.0))
        leaves_m.make(f"spruce{seed}_leaves_lod{lod}")
        snow_m.make(f"spruce{seed}_snow_lod{lod}", normals=False)
        bark_m.make(f"spruce{seed}_bark_lod{lod}", normals=False)


def bough_curve(bid, th, y, a, L, up0, droop, curl):
    """A bough from the trunk at height y, heading a: rising at slope up0, bent down to slope -droop at
    its tip by its own weight and the snow's. Returns the bough and functions of s (0 trunk, 1 tip):
    position, tangent, side, up."""
    d = Vector((math.cos(a), math.sin(a), 0))
    side = Vector((-math.sin(a), math.cos(a), 0))
    sag = (up0 + droop) / 2
    start = d * 0.12 + Vector((0, 0, y))

    def P(s):
        return start + d * (L * s) + Vector((0, 0, L * (up0 * s - sag * s * s))) + side * (curl * s * s)

    def T(s):
        return (d * L + Vector((0, 0, L * (up0 - 2 * sag * s))) + side * (2 * curl * s)).normalized()

    def S(s):
        return T(s).cross(Vector((0, 0, 1))).normalized() * -1

    def U(s):
        return T(s).cross(S(s)).normalized()

    return (bid, th, P, T, S, U, L)


def sprays(m, b, lod, rng, crown_out, ao_at, idc):
    """The needles: flat sprays along the bough, overlapping like shingles, each turned and tipped a
    little its own way, the middle arched and the edges hanging; on the lower boughs a second, darker
    row hangs under the first. A spray's foot is at v 0.5 of the atlas cell, its tip at v 1."""
    bid, th, P, T, S, U, L = b
    lc = min(1.3, 0.5 + 0.35 * L) * (1.0 if lod == 0 else 1.45)
    n = max(1, round(L * 0.85 / (lc * (0.5 if lod == 0 else 0.8))))
    rows = 2 if lod == 0 else 1
    layers = [(0.0, 1.0, 0.0)]
    if lod == 0 and th < 0.55:
        layers.append((-0.13, 0.7, 0.35))
    for drop, ao_k, sag in layers:
        for k in range(n if drop == 0 else max(1, n - 1)):
            sc = 0.22 + 0.8 * (k + 0.5) / n + rng.uniform(-0.06, 0.06)
            card(m, b, sc, lc, lc * rng.uniform(0.6, 0.8) * (1.0 if lod == 0 else 1.4), rng.uniform(-0.5, 0.5), rng.uniform(-0.3, 0.3),
                 drop + rng.uniform(-0.05, 0.05), 0.0, sag, rows, ao_k, crown_out, ao_at, idc)
    if lod == 0 and th < 0.7:
        # branchlets hanging off the bough's flanks: from the side a bough is a mass, not a board
        for flank in (-1, 1):
            if rng.random() < 0.3:
                continue
            card(m, b, rng.uniform(0.45, 0.85), lc * 0.7, lc * 0.42, rng.uniform(-0.3, 0.3),
                 flank * rng.uniform(0.85, 1.2), -0.06, flank * lc * 0.22, 0.5, rows, 0.75, crown_out, ao_at, idc)


def card(m, b, sc, lc, w, jit, roll, dy, lat, sag, rows, ao_k, crown_out, ao_at, idc):
    """One spray along bough b centred at sc (0..1 along it), lc long and w wide, turned jit off the
    bough and rolled about it, dy above it and lat beside it, its tip sagging by sag."""
    bid, th, P, T, S, U, L = b
    hl = lc / (2 * L)
    s0 = max(0.1, sc - hl)
    s1 = min(1.08, sc + hl)
    base = len(m.v)
    for i in range(rows + 1):
        s = s0 + (s1 - s0) * i / rows
        side = S(s) * math.cos(roll) + U(s) * math.sin(roll)
        up = U(s) * math.cos(roll) - S(s) * math.sin(roll)
        off = (s - sc) * L * math.tan(jit)
        for c in (-1, 0, 1):
            p = (P(s) + side * (c * w / 2 + off) + S(s) * lat + up * (arch(w, c) * 0.8 + dy)
                 - Vector((0, 0, sag * ((s - s0) / max(1e-3, s1 - s0)) ** 2 * lc * 0.4)))
            n_ = crown_out(p) * 0.7 + up * 0.45
            m.vert(p, n_, (0.5 + (c + 1) / 4, 0.5 + 0.5 * i / rows), (min(1.0, s), ao_at(p, th) * ao_k, idc))
    # (wound so the front faces up: the game darkens the underside)
    for i in range(rows):
        for c in range(2):
            a0 = base + i * 3 + c
            m.quad(a0, a0 + 3, a0 + 4, a0 + 1)


def spray_w(W, s):
    """How wide the spray is at s: narrow at the trunk and the tip."""
    return W * (0.45 + 0.55 * math.sin(math.pi * min(1.0, 0.15 + s * 0.95)) ** 0.6)


def arch(w, c):
    """How high the spray stands over the bough at c across (-1..1): arched in the middle, the edges hanging."""
    return (1 - c * c) * w * 0.14 - c * c * w * 0.16


def snow_ridge(m, b, W, segs, across, idc, rng, ao_at):
    """The snow along a bough's top: a rounded load (RDR2's spruces, refs/trees) over most of the
    bough's breadth, thickest where it's broad, in lumps that rarely break, tapering to nothing at the
    trunk and the tip, its edges tucked under the needles so their green shows round it."""
    bid, th, P, T, S, U, L = b
    base = len(m.v)
    ph = rng.random() * 50
    depth = 0.1 + 0.07 * (1 - abs(th - 0.35) * 1.6) + rng.uniform(-0.02, 0.02)
    for i in range(segs + 1):
        s = 0.12 + 0.86 * i / segs
        # in rounded lumps, now and then thinning
        lump = smooth(-0.45, 0.3, noise.noise(Vector((s * 4.1 + ph, bid * 0.7, 0.5))))
        end = math.sin(math.pi * (i / segs)) ** 0.5
        wr = spray_w(W, s)
        w = wr * 0.42 * (0.6 + 0.4 * math.sin(math.pi * s)) * (0.4 + 0.6 * lump) * end + 0.004
        h = depth * (0.35 + 0.65 * lump) * end + 0.002
        for j in range(across):
            f = j / (across - 1) * math.pi
            x = math.cos(f)
            # (a fuller profile than a half circle: a pillow, not a ridge)
            yv = math.sin(f) ** 0.6
            # lying on top of the needles (the sprays stand up to a tenth of their width over the
            # bough), its edges tucked into them
            c = x * w / (wr / 2)
            p = P(s) + S(s) * (x * w) + U(s) * (arch(wr, c) * 0.8 + 0.06 + yv * h - 0.05 * (1 - yv))
            n = S(s) * x + U(s) * (yv * 1.6 + 0.3)
            m.vert(p, n, (0, 0), (s, 0.65 + 0.35 * yv, idc))
    # (wound so the faces point out of the ridge)
    for i in range(segs):
        for j in range(across - 1):
            a0 = base + i * across + j
            m.quad(a0, a0 + 1, a0 + across + 1, a0 + across)


def dead(seed):
    rng = random.Random(seed)
    H = 2.8 + rng.random() * 2
    lean = Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), 0))
    radii = Vector((3.2 + rng.random(), 3.2 + rng.random(), 3 + rng.random()))
    center = Vector((lean.x * 5, lean.y * 5, H + radii.z * 0.9))
    nodes, parents = grow(rng, H, lean, center, radii, 260, step=0.4, influence=2.8, kill=1.1)
    r = radii_of(nodes, parents, tip=0.03, flare=1.4)
    bark(f"dead{seed}_bark_lod0", nodes, parents, r, 0.032, 1, 0.35, seed)
    bark(f"dead{seed}_bark_lod1", nodes, parents, r, 0.055, 0, 0.4, seed)


def shrub(seed):
    """A bare winter shrub, hazel or willow: ten to fourteen straight stems from one stool, fanning up
    and out and arching a little, alternate twigs up their upper two thirds and twiglets off the
    longer twigs, about head high. Twigs end at 1.4 cm across: finer would shimmer under a pixel a few
    metres off. COLOR_0: sway (the tips move, the stool doesn't), sky seen (less low and inside)."""
    rng = random.Random(seed + 40)
    h = 1.7 + rng.random() * 0.8
    n = rng.randint(10, 14)
    stems = []
    for i in range(n):
        az = (i + rng.uniform(-0.35, 0.35)) / n * math.tau
        out = Vector((math.cos(az), math.sin(az), 0))
        tilt = math.radians(rng.uniform(6, 36))
        L = h * rng.uniform(0.7, 1.05) / math.cos(tilt * 0.8)
        base = out * rng.uniform(0.02, 0.14) + Vector((0, 0, -0.25))
        pts = []
        for k in range(9):
            s = k / 8
            # leaning out, more so toward the top (an arch), a little wander
            a = tilt * (0.7 + 0.6 * s)
            pts.append(
                base
                + out * (math.sin(a) * L * s)
                + Vector((0, 0, math.cos(a) * L * s))
                + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * 0.02 * s
            )
        stems.append((pts, rng.uniform(0.013, 0.019)))

    def colour(p, tip):
        up = max(0.0, min(1.0, p.z / h))
        return (min(1.0, up * up * 0.8 + tip * 0.25), 0.5 + 0.45 * up, 0.0)

    def twig(m, start, d, L, r0, sides, kids, tw):
        pts = [start + d * (L * k / 3) + Vector((0, 0, 0.04 * L * (k / 3) ** 2)) for k in range(4)]
        rads = [max(0.007, r0 * (1 - 0.35 * k / 3)) for k in range(4)]
        tube(m, pts, rads, sides, lambda i, k: colour(pts[i], 1.0))
        # (the twiglets' randoms drawn on both levels, so the far level's twigs land where the near's do)
        for _ in range(1 if L > 0.38 else 0):
            s = tw.uniform(0.35, 0.8)
            p = pts[0].lerp(pts[3], s)
            side = d.cross(Vector((0, 0, 1)))
            if side.length < 1e-3:
                side = Vector((1, 0, 0))
            sd = (d + side.normalized() * tw.choice((-1, 1)) * 0.8 + Vector((0, 0, 0.5))).normalized()
            q = [p + sd * (0.16 * L * k / 2) for k in range(3)]
            if kids:
                tube(m, q, [0.007] * 3, 3, lambda i, k: colour(q[i], 1.0))

    for lod in (0, 1):
        m = Mesh()
        # (the twigs' own randoms, the same on both levels)
        tw = random.Random(seed + 140)
        for pts, r0 in stems:
            rads = [max(0.007, r0 * (1 - 0.55 * k / 8)) for k in range(9)]
            tube(m, pts, rads, 5 if lod == 0 else 4, lambda i, k, pts=pts: colour(pts[i], i / 8))
            # alternate twigs up the upper two thirds, longest in the middle
            k = 0
            s = tw.uniform(0.3, 0.4)
            while s < 0.95:
                i = int(s * 8)
                p = pts[i].lerp(pts[min(8, i + 1)], s * 8 - i)
                t = (pts[min(8, i + 1)] - pts[i]).normalized()
                side = t.cross(Vector((0, 0, 1)))
                if side.length < 1e-3:
                    side = Vector((1, 0, 0))
                turn = side.normalized() * (1 if k % 2 else -1)
                d = (t * 0.7 + turn * 0.75 + Vector((tw.uniform(-0.2, 0.2), tw.uniform(-0.2, 0.2), 0.1))).normalized()
                L = (0.22 + 0.4 * math.sin(math.pi * s)) * tw.uniform(0.8, 1.2)
                twig(m, p, d, L, 0.0095, 4 if lod == 0 else 3, lod == 0, tw)
                k += 1
                s += tw.uniform(0.11, 0.17)
        m.make(f"shrub{seed}_bark_lod{lod}")


for s in range(4):
    oak(s)
for s in range(3):
    dead(s)
for s in range(3):
    spruce(s)
for s in range(3):
    shrub(s)

bpy.ops.export_scene.gltf(
    filepath=out,
    export_format="GLB",
    export_apply=True,
    export_materials="NONE",
    export_texcoords=True,
    export_normals=True,
    export_vertex_color="ACTIVE",
    export_yup=True,
)
print("wrote", out)
