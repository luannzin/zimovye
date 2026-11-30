# The small things you carry, rendered as the HUD's pictures (apps/client/src/ui/items.tsx). Each is
# the Soviet object itself, modelled in code: the «Летучая мышь» hurricane lantern, a matchbox at one
# kopeck, a brick loaf, a tin of stewed beef, a three-litre jar of pickles, a potato, a sterile bandage
# in its paper, penicillin vials, an Adrianov compass, 1961 banknotes, a clip of 7.62 rounds, an
# envelope with its index boxes, photographs with a scalloped edge.
# Lit like a product shot from the front left, a dark line round each part, on a clear ground,
# 256 px square, one PNG a thing.
#
#   blender -b --factory-startup -t 4 --python tools/blender/items.py -- apps/client/public/items [kind ...]
#
# Given a .glb instead, it writes the things that lie about in the world (LOOT) as models at their
# real size, one mesh a thing named for its kind, each part's colour in COLOR_0's r, g, b
# (gfx/models.ts hands them on as `sway`, `ao` and `extra`; gfx/loot.ts reads them back as colour):
#
#   blender -b --factory-startup -t 4 --python tools/blender/items.py -- apps/client/public/models/items.glb
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

argv = sys.argv[sys.argv.index("--") + 1 :]
# (a relative path is the repository's: a render's path would otherwise land at the drive's root)
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT, ONLY = os.path.join(ROOT, argv[0]), set(argv[1:])
GLB = OUT.endswith(".glb")
os.makedirs(os.path.dirname(OUT) if GLB else OUT, exist_ok=True)
# (a thing on the snow is a few centimetres on screen: a quarter of the picture's segments will do)
DETAIL = 0.25 if GLB else 1.0
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
R = math.radians

# --- the render -------------------------------------------------------------------------------------

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 160
scene.cycles.use_denoising = True
scene.cycles.transparent_max_bounces = 24
scene.cycles.film_transparent_glass = True
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 256
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "AgX"
scene.view_settings.exposure = 0.1
for look in ("AgX - Punchy", "Punchy"):
    try:
        scene.view_settings.look = look
        break
    except TypeError:
        pass

world = bpy.data.worlds.new("sky")
scene.world = world
try:
    world.use_nodes = True
except AttributeError:
    pass
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.62, 0.68, 0.76, 1)
bg.inputs[1].default_value = 0.45


def sun(name, frm, energy, color, angle=0.25):
    """A sun shining from the direction `frm` toward the thing."""
    d = bpy.data.lights.new(name, "SUN")
    d.energy, d.color, d.angle = energy, color, angle
    o = bpy.data.objects.new(name, d)
    o.rotation_euler = (-Vector(frm)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(o)


sun("key", (-1.0, -1.1, 1.4), 4.2, (1.0, 0.93, 0.84))
sun("fill", (1.6, -0.5, 0.35), 1.1, (0.78, 0.86, 1.0))
sun("rim", (0.4, 1.6, 1.1), 3.2, (0.9, 0.95, 1.0))

cam_data = bpy.data.cameras.new("cam")
cam_data.type = "ORTHO"
cam_data.clip_end = 200
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam


def frame(objs, yaw=30, el=28, pad=1.16):
    """Points the camera at the thing from `yaw` round and `el` up, filling the square."""
    d = Vector((math.sin(R(yaw)) * math.cos(R(el)), -math.cos(R(yaw)) * math.cos(R(el)), math.sin(R(el))))
    q = d.to_track_quat("Z", "Y")
    cam.rotation_euler = q.to_euler()
    m = q.to_matrix()
    right, up = m.col[0], m.col[1]
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    xs, ys, zs = [p.dot(right) for p in pts], [p.dot(up) for p in pts], [p.dot(d) for p in pts]
    cam.location = right * (max(xs) + min(xs)) / 2 + up * (max(ys) + min(ys)) / 2 + d * (max(zs) + 20)
    cam_data.ortho_scale = max(max(xs) - min(xs), max(ys) - min(ys)) * pad


# --- materials --------------------------------------------------------------------------------------

MATS = {}


def put(node, key, value):
    if key in node.inputs:
        node.inputs[key].default_value = value


def mat(name, color, rough=0.5, metal=0.0, glass=0.0, ior=1.45, emit=0.0, coat=0.0, bump=0.0, bscale=30.0):
    """A Principled material, once per name; `bump` adds a noise relief at `bscale`."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except AttributeError:
        pass
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    put(p, "Base Color", (*color, 1))
    put(p, "Roughness", rough)
    put(p, "Metallic", metal)
    put(p, "Transmission Weight", glass)
    put(p, "IOR", ior)
    put(p, "Coat Weight", coat)
    if emit:
        put(p, "Emission Color", (*color, 1))
        put(p, "Emission Strength", emit)
    if bump:
        tex = nt.nodes.new("ShaderNodeTexNoise")
        tex.inputs["Scale"].default_value = bscale
        b = nt.nodes.new("ShaderNodeBump")
        b.inputs["Strength"].default_value = bump
        nt.links.new(tex.outputs["Fac"], b.inputs["Height"])
        nt.links.new(b.outputs["Normal"], p.inputs["Normal"])
    m.diffuse_color = (*color, 1)
    MATS[name] = m
    return m


def color_in(m, socket):
    """Plugs `socket` into the material's base colour."""
    nt = m.node_tree
    nt.links.new(socket, nt.nodes["Principled BSDF"].inputs["Base Color"])


BANDS = {}


def bands(name, axis, lo, hi, stops, rough=0.6, bump=0.0, bscale=30.0):
    """Hard-edged bands of colour along an object axis between `lo` and `hi` (a label, stripes)."""
    BANDS[name] = ("XYZ".index(axis), lo, hi, stops)
    m = mat(name, stops[0][1], rough, bump=bump, bscale=bscale)
    nt = m.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    rng = nt.nodes.new("ShaderNodeMapRange")
    rng.inputs["From Min"].default_value, rng.inputs["From Max"].default_value = lo, hi
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    nt.links.new(sep.outputs["XYZ".index(axis)], rng.inputs["Value"])
    nt.links.new(rng.outputs["Result"], ramp.inputs["Fac"])
    cr = ramp.color_ramp
    cr.interpolation = "CONSTANT"
    cr.elements[0].position, cr.elements[0].color = stops[0][0], (*stops[0][1], 1)
    cr.elements[1].position, cr.elements[1].color = stops[1][0], (*stops[1][1], 1)
    for pos, c in stops[2:]:
        cr.elements.new(pos).color = (*c, 1)
    color_in(m, ramp.outputs["Color"])
    return m


def spotted(name, base, spot, scale, rough=0.6, bump=0.3):
    """A colour flecked with another (a potato's skin)."""
    m = mat(name, base, rough, bump=bump, bscale=scale * 0.6)
    nt = m.node_tree
    tex = nt.nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = scale
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.56, (*base, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.64, (*spot, 1)
    nt.links.new(tex.outputs["Fac"], ramp.inputs["Fac"])
    color_in(m, ramp.outputs["Color"])
    return m


def waved(name, color, kind, direction, scale, rough=0.7, bump=0.5, dark=0.75):
    """A colour with a wave pattern pressed into it: knit ribs, the rings of a rolled bandage."""
    m = mat(name, color, rough)
    nt = m.node_tree
    w = nt.nodes.new("ShaderNodeTexWave")
    w.wave_type = kind
    if kind == "BANDS":
        w.bands_direction = direction
    else:
        w.rings_direction = direction
    w.inputs["Scale"].default_value = scale
    b = nt.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = bump
    nt.links.new(w.outputs["Fac"], b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], nt.nodes["Principled BSDF"].inputs["Normal"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (*[c * dark for c in color], 1)
    ramp.color_ramp.elements[1].color = (*color, 1)
    nt.links.new(w.outputs["Fac"], ramp.inputs["Fac"])
    color_in(m, ramp.outputs["Color"])
    return m


def outline_material():
    """The line round a part: the inside of a shell a little bigger than it, seen only at its edges."""
    m = bpy.data.materials.new("outline")
    try:
        m.use_nodes = True
    except AttributeError:
        pass
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    mix = nt.nodes.new("ShaderNodeMixShader")
    ink = nt.nodes.new("ShaderNodeEmission")
    ink.inputs["Color"].default_value = (0.025, 0.028, 0.032, 1)
    clear = nt.nodes.new("ShaderNodeBsdfTransparent")
    nt.links.new(geo.outputs["Backfacing"], mix.inputs[0])
    nt.links.new(ink.outputs[0], mix.inputs[1])
    nt.links.new(clear.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return m


OUTLINE = outline_material()

# --- geometry ---------------------------------------------------------------------------------------


def lathe(profile, seg=64, cap0=True, cap1=True, smooth=True):
    """A profile of (radius, height) turned round the z axis, bottom to top; a radius of 0 is a pole."""
    seg = max(8, round(seg * DETAIL))
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r < 1e-6:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append(
                [bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)]
            )
    for a, b in zip(rings, rings[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1:
                f = bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1:
                f = bm.faces.new((a[i], a[j], b[0]))
            else:
                f = bm.faces.new((a[i], a[j], b[j], b[i]))
            f.smooth = smooth
    if cap0 and len(rings[0]) > 1:
        bm.faces.new(list(reversed(rings[0]))).smooth = False
    if cap1 and len(rings[-1]) > 1:
        bm.faces.new(rings[-1]).smooth = False
    return bm


def box(size, loc=(0, 0, 0), bevel=0.0, seg=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            offset_type="OFFSET",
            profile_type="SUPERELLIPSE",
            segments=seg,
            profile=0.5,
            affect="EDGES",
        )
    bmesh.ops.translate(bm, vec=loc, verts=bm.verts)
    return bm


def ball(scale, loc=(0, 0, 0), u=48, v=24):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=max(6, round(u * DETAIL)), v_segments=max(4, round(v * DETAIL)), radius=1.0)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    bmesh.ops.translate(bm, vec=loc, verts=bm.verts)
    for f in bm.faces:
        f.smooth = True
    return bm


def flat(points, z=0.0):
    """A flat face from 2D points, facing up."""
    area = sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1]))
    if area < 0:
        points = list(reversed(points))
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, y, z)) for x, y in points])
    return bm


def rect(w, h, x=0.0, y=0.0, z=0.0):
    return flat([(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)], z)


def frame_lines(w, h, t, x=0.0, y=0.0, z=0.0):
    """A rectangle drawn as four strokes `t` wide."""
    bm = bmesh.new()
    for bw, bh, bx, by in ((w, t, 0, (h - t) / 2), (w, t, 0, -(h - t) / 2), (t, h, (w - t) / 2, 0), (t, h, -(w - t) / 2, 0)):
        x0, y0 = x + bx - bw / 2, y + by - bh / 2
        bm.faces.new([bm.verts.new(p) for p in ((x0, y0, z), (x0 + bw, y0, z), (x0 + bw, y0 + bh, z), (x0, y0 + bh, z))])
    return bm


def xf(bm, m):
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return bm


def turn(axis, deg):
    return Matrix.Rotation(R(deg), 4, axis)


def at(x, y, z):
    return Matrix.Translation((x, y, z))


def make(name, bm, *mats, line=True, place=None):
    """An object from a bmesh, with its materials; `line` gives it an outline; `place` sets its
    matrix (so patterns follow the object rather than the world)."""
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    o["line"] = line
    if place is not None:
        o.matrix_world = place
    scene.collection.objects.link(o)
    return o


def evaluated_bm(data_obj):
    """A bmesh of what a curve or text object evaluates to."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(data_obj.evaluated_get(dg), depsgraph=dg)
    bpy.data.objects.remove(data_obj)
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    return bm


def tube(name, pts, radius, m, line=True):
    """A wire or a pipe along a smooth path."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = max(1, round(4 * DETAIL))
    cu.use_fill_caps = True
    sp = cu.splines.new("NURBS")
    sp.points.add(len(pts) - 1)
    for p, (x, y, z) in zip(sp.points, pts):
        p.co = (x, y, z, 1)
    sp.use_endpoint_u = True
    sp.order_u = min(4, len(pts))
    sp.resolution_u = max(4, round(16 * DETAIL))
    tmp = bpy.data.objects.new(name + ".curve", cu)
    scene.collection.objects.link(tmp)
    bm = evaluated_bm(tmp)
    for f in bm.faces:
        f.smooth = True
    return make(name, bm, m, line=line)


FONT = None
for path in ("C:/Windows/Fonts/bahnschrift.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf"):
    if os.path.exists(path):
        FONT = bpy.data.fonts.load(path)
        break


def text(body, size, align="CENTER"):
    """Lettering as a flat bmesh in the xy plane, reading along +x."""
    cu = bpy.data.curves.new("t", "FONT")
    cu.body = body
    cu.size = size
    cu.resolution_u = max(2, round(12 * DETAIL))
    cu.align_x = align
    cu.align_y = "CENTER"
    if FONT:
        cu.font = FONT
    tmp = bpy.data.objects.new("t", cu)
    scene.collection.objects.link(tmp)
    return evaluated_bm(tmp)


def wrap(bm, radius, facing=30.0):
    """Bends a flat bmesh standing in the xz plane (facing -y) round a cylinder of `radius` on z,
    centred on the side seen from `facing` degrees round."""
    for v in bm.verts:
        a = v.co.x / radius + R(facing)
        rr = radius - v.co.y
        v.co = Vector((rr * math.sin(a), -rr * math.cos(a), v.co.z))
    return bm


def label(body, size, radius, z, *m, facing=30.0):
    """Lettering printed round a cylinder at height z."""
    bm = xf(text(body, size), at(0, 0, z) @ turn("X", 90))
    return make(body, wrap(bm, radius + 0.004, facing), *m, line=False)


def hull(o, t):
    """The outline shell for an object: pushed out by `t`, turned inside out."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * t
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    me = bpy.data.meshes.new(o.name + ".line")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(OUTLINE)
    for p in me.polygons:
        p.use_smooth = True
    h = bpy.data.objects.new(o.name + ".line", me)
    h.matrix_world = o.matrix_world.copy()
    # seen by the camera only: from inside, the shell would shade the thing from every light
    h.visible_shadow = h.visible_diffuse = h.visible_glossy = h.visible_transmission = False
    h.visible_volume_scatter = False
    scene.collection.objects.link(h)


# --- the things -------------------------------------------------------------------------------------


def hand_lantern():
    paint = mat("paint_green", (0.2, 0.4, 0.17), 0.4, coat=0.35)
    steel = mat("steel_dark", (0.13, 0.13, 0.13), 0.45, metal=0.85)
    glass = mat("glass_warm", (1.0, 0.88, 0.66), 0.04, glass=1.0, ior=1.5)
    flame = mat("flame", (1.0, 0.52, 0.14), 0.5, emit=28.0)
    brass = mat("brass", (0.82, 0.6, 0.26), 0.3, metal=1.0)
    make("tank", lathe([(0, 0), (0.88, 0), (0.92, 0.07), (0.92, 0.36), (0.84, 0.47), (0.5, 0.56), (0, 0.56)]), paint)
    make("collar", lathe([(0, 0.55), (0.46, 0.55), (0.48, 0.68), (0, 0.68)], 48), steel)
    make("globe", lathe([(0.42, 0.66), (0.58, 0.95), (0.64, 1.35), (0.58, 1.75), (0.44, 2.02)], cap0=False, cap1=False), glass)
    make("flame", lathe([(0, 0.9), (0.08, 1.02), (0.07, 1.2), (0, 1.42)], 24), flame, line=False)
    make("cap", lathe([(0, 1.98), (0.48, 1.98), (0.6, 2.06), (0.56, 2.18), (0.32, 2.34), (0.25, 2.5), (0, 2.5)]), paint)
    for s in (-1, 1):
        tube(f"air{s}", [(0.8 * s, 0, 0.42), (0.86 * s, 0, 1.3), (0.82 * s, 0, 2.02), (0.58 * s, 0, 2.22)], 0.07, paint)
    for k in range(4):
        a = R(45 + 90 * k)
        c, s = math.cos(a), math.sin(a)
        tube(f"guard{k}", [(0.66 * c, 0.66 * s, 0.66), (0.76 * c, 0.76 * s, 1.35), (0.66 * c, 0.66 * s, 2.0)], 0.022, steel)
    tube("bail", [(-0.84, 0, 2.2), (-0.74, 0, 2.85), (0, 0, 3.2), (0.74, 0, 2.85), (0.84, 0, 2.2)], 0.034, steel)
    make("knob", xf(lathe([(0, 0), (0.09, 0), (0.09, 0.22), (0, 0.22)], 24), at(0.3, -0.95, 0.24) @ turn("X", 90)), brass)
    return {}


def item_matches():
    paper = mat("box_paper", (0.8, 0.72, 0.54), 0.7)
    strike = mat("striker", (0.22, 0.11, 0.06), 0.9, bump=0.5, bscale=220)
    wood = mat("wood_light", (0.84, 0.68, 0.44), 0.7, bump=0.15, bscale=40)
    head = mat("match_head", (0.42, 0.09, 0.05), 0.55, bump=0.2, bscale=60)
    red = mat("label_red", (0.64, 0.07, 0.04), 0.6)
    white = mat("ink_white", (0.95, 0.93, 0.86), 0.6)
    ink = mat("ink_dark", (0.08, 0.07, 0.07), 0.7)
    w, d, h = 2.6, 1.8, 0.75
    o = make("sleeve", box((w, d, h), (0, 0, h / 2), 0.03, 2), paper, strike)
    for p in o.data.polygons:
        if abs(p.normal.y) > 0.9:
            p.material_index = 1
    make("drawer", box((w - 0.06, d - 0.08, h - 0.1), (0.62, 0, h / 2), 0.02, 2), wood)
    for i in range(7):
        y = -0.62 + i * 0.207
        make(f"stick{i}", box((0.56, 0.085, 0.085), (1.62, y, h - 0.03)), wood, line=False)
        make(f"head{i}", ball((0.1, 0.072, 0.075), (1.92, y, h - 0.03), 16, 10), head, line=False)
    top = h + 0.004
    make("label", rect(w - 0.18, d - 0.18, 0, 0, top), paper, line=False)
    make("band", rect(w - 0.18, 0.62, 0, 0.02, top + 0.002), red, line=False)
    make("СПИЧКИ", xf(text("СПИЧКИ", 0.42), at(0, 0.02, top + 0.004)), white, line=False)
    make("price", xf(text("Цена 1 коп.", 0.15), at(0, -0.58, top + 0.004)), ink, line=False)
    make("maker", xf(text("БАЛАБАНОВО", 0.14), at(0, 0.6, top + 0.004)), ink, line=False)
    return {"el": 42}


def item_bread():
    # a «кирпичик»: baked in its tin, the sides pale, the crown risen over them and baked dark
    crust = bands("crust", "Z", 0.0, 1.0, [(0, (0.68, 0.4, 0.16)), (0.66, (0.46, 0.22, 0.07))], 0.5, bump=0.3, bscale=16)
    bm = box((2.3, 1.15, 0.72), (0, 0, 0.36), 0.16, 3)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=5, use_grid_fill=True)
    for v in bm.verts:
        if v.co.z > 0.42:
            k = min(1.0, (v.co.z - 0.42) / 0.3)
            dome = max(0.0, 1 - (v.co.x / 1.2) ** 4) * max(0.0, 1 - (v.co.y / 0.62) ** 2)
            v.co.z += 0.34 * dome * k
            v.co.x *= 1 + 0.035 * k
            v.co.y *= 1 + 0.07 * k
    for f in bm.faces:
        f.smooth = True
    make("loaf", bm, crust)
    return {"el": 30}


def item_tin():
    steel = mat("tin_steel", (0.8, 0.82, 0.84), 0.24, metal=1.0)
    cream, red = (0.84, 0.79, 0.62), (0.62, 0.07, 0.05)
    paper = bands("tin_label", "Z", 0.13, 0.83, [(0, cream), (0.52, red), (0.86, cream)], 0.55)
    white = mat("ink_white", (0.95, 0.93, 0.86), 0.6)
    ink = mat("ink_red", (0.5, 0.05, 0.04), 0.6)
    make(
        "can",
        lathe(
            [(0, 0), (0.58, 0), (0.63, 0.03), (0.61, 0.08), (0.6, 0.1), (0.6, 0.86), (0.61, 0.88), (0.63, 0.93), (0.6, 0.96)]
            + [(0.5, 0.955), (0.46, 0.94), (0.38, 0.952), (0.32, 0.94), (0, 0.945)]
        ),
        steel,
    )
    # (a ring at each band's edge, so the model's colours can follow them)
    make("label", lathe([(0.605, z) for z in (0.13, 0.494, 0.732, 0.83)], cap0=False, cap1=False), paper, line=False)
    label("ГОВЯДИНА", 0.15, 0.605, 0.6, white)
    label("ТУШЁНАЯ", 0.12, 0.605, 0.36, ink)
    return {"el": 26}


def item_pickles():
    glass = mat("jar_glass", (0.88, 0.96, 0.92), 0.03, glass=1.0, ior=1.5)
    brine = mat("brine", (0.88, 0.85, 0.52), 0.08, glass=1.0, ior=1.33)
    cuke = mat("cucumber", (0.14, 0.24, 0.06), 0.42, bump=0.9, bscale=40)
    lid = mat("lid_tin", (0.8, 0.8, 0.77), 0.3, metal=1.0)
    dill = mat("dill", (0.2, 0.3, 0.1), 0.6)
    garlic = mat("garlic", (0.9, 0.86, 0.78), 0.5)
    make(
        "jar",
        lathe(
            [(0, 0), (0.86, 0), (0.96, 0.08), (0.98, 0.3), (0.98, 1.62), (0.92, 1.88), (0.72, 2.08), (0.63, 2.16)]
            + [(0.65, 2.2), (0.65, 2.28), (0.61, 2.3)],
            cap1=False,
        ),
        glass,
    )
    make("brine", lathe([(0, 0.07), (0.92, 0.07), (0.94, 0.3), (0.94, 1.6), (0.88, 1.8), (0, 1.8)]), brine, line=False)
    for i in range(7):
        a = R(i * 360 / 6 + 15)
        r = 0 if i == 6 else 0.52
        bm = ball((0.17, 0.17, 0.6), (0, 0, 0), 24, 16)
        tilt = turn("X", 8 * math.sin(i * 2.1)) @ turn("Y", 9 * math.cos(i * 1.7))
        xf(bm, at(r * math.cos(a), r * math.sin(a), 0.82 + 0.1 * (i % 2)) @ tilt)
        make(f"cucumber{i}", bm, cuke, line=False)
    make("garlic0", ball((0.11, 0.09, 0.1), (0.3, -0.62, 1.5), 16, 10), garlic, line=False)
    make("garlic1", ball((0.1, 0.09, 0.1), (-0.5, -0.55, 0.3), 16, 10), garlic, line=False)
    tube("dill0", [(-0.2, -0.7, 0.2), (-0.3, -0.75, 0.9), (-0.1, -0.78, 1.6)], 0.018, dill, line=False)
    tube("dill1", [(0.45, -0.6, 0.3), (0.55, -0.65, 1.0), (0.4, -0.7, 1.55)], 0.018, dill, line=False)
    make("lid", lathe([(0.66, 2.18), (0.69, 2.21), (0.69, 2.36), (0.64, 2.4), (0, 2.4)], cap0=False), lid)
    return {"el": 20}


def item_potato():
    skin = spotted("potato_skin", (0.4, 0.25, 0.11), (0.22, 0.12, 0.05), 18, 0.7, 0.6)
    bm = ball((1.0, 0.72, 0.6), (0, 0, 0))
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * (0.4 * noise.noise(v.co * 0.8 + Vector((3, 1, 2))) + 0.06 * noise.noise(v.co * 3.2))
    bm.normal_update()
    for c in (Vector((0.4, -0.55, 0.2)), Vector((-0.35, -0.6, 0.05)), Vector((0.1, -0.4, 0.45)), Vector((-0.75, -0.25, 0.25))):
        for v in bm.verts:
            d = (v.co - c).length
            if d < 0.16:
                v.co -= v.normal * 0.08 * (1 - d / 0.16)
    lift = -min(v.co.z for v in bm.verts)
    xf(bm, at(0, 0, lift) @ turn("Z", -20))
    make("potato", bm, skin)
    return {"el": 30}


def item_bandage():
    gauze = mat("gauze", (0.93, 0.92, 0.88), 0.85, bump=0.35, bscale=140)
    rings = waved("roll_end", (0.95, 0.94, 0.9), "RINGS", "X", 9, 0.85, 0.4, 0.82)
    paper, blue = (0.83, 0.81, 0.75), (0.18, 0.31, 0.6)
    wrapper = bands("wrapper", "X", -0.8, 0.38, [(0, paper), (0.12, blue), (0.24, paper)], 0.75, bump=0.12, bscale=12)
    ink = mat("ink_blue", (0.15, 0.25, 0.52), 0.7)
    # built standing on its end, then laid down along x
    lay = at(0.8, 0, 0.53) @ turn("Y", -90)
    roll = make("roll", xf(lathe([(0, 0.0), (0.5, 0.0), (0.5, 0.5), (0, 0.5)]), lay), gauze, rings)
    for p in roll.data.polygons:
        if p.normal.x > 0.9:
            p.material_index = 1
    wb = lathe([(0.53, 0.42), (0.535, 0.6), (0.535, 1.3), (0.48, 1.42), (0.3, 1.5), (0.2, 1.58), (0, 1.6)], cap0=False)
    for v in wb.verts:
        v.co.x += 0.012 * noise.noise(v.co * 6)
        v.co.y += 0.012 * noise.noise(v.co * 6 + Vector((5, 0, 0)))
    make("wrapper", xf(wb, lay), wrapper)
    # lettered along the length, its tops toward the sky once laid down
    make("БИНТ", xf(wrap(xf(text("БИНТ", 0.22), at(0, 0, 0.92) @ turn("X", 90) @ turn("Z", -90)), 0.556, 35), lay), ink, line=False)
    # the end unrolled, lying on the snow toward you
    path = [(0.0, -0.53, 0.53), (0.0, -0.66, 0.25), (0.0, -0.8, 0.03), (0.0, -1.1, 0.02), (0.0, -1.35, 0.05), (0.0, -1.55, 0.02)]
    bm = bmesh.new()
    rows = [[bm.verts.new((x, y, z)) for x in (0.32, 0.78)] for _, y, z in path]
    for a, b in zip(rows, rows[1:]):
        bm.faces.new((a[0], a[1], b[1], b[0]))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.015)
    make("tail", bm, gauze)
    return {"el": 32, "yaw": 22}


def item_antibiotics():
    glass = mat("vial_glass", (0.94, 0.97, 0.98), 0.04, glass=1.0, ior=1.5)
    powder = mat("powder", (0.96, 0.95, 0.91), 0.9)
    alu = mat("aluminium", (0.82, 0.83, 0.85), 0.32, metal=1.0)
    rubber = mat("rubber", (0.42, 0.11, 0.1), 0.7)
    cream, red = (0.92, 0.9, 0.82), (0.62, 0.08, 0.06)
    paper = bands("vial_label", "Z", 0.3, 0.75, [(0, cream), (0.62, red), (0.82, cream)], 0.6)
    ink = mat("ink_dark", (0.08, 0.07, 0.07), 0.7)

    def vial(m, tag):
        body = [(0, 0), (0.32, 0), (0.35, 0.04), (0.35, 0.92), (0.31, 1.0), (0.22, 1.07), (0.22, 1.13)]
        make("vial" + tag, xf(lathe(body, cap1=False), m), glass)
        make("powder" + tag, xf(lathe([(0, 0.03), (0.31, 0.03), (0.31, 0.32), (0, 0.32)], 48), m), powder, line=False)
        make("cap" + tag, xf(lathe([(0.27, 1.1), (0.28, 1.13), (0.28, 1.32), (0.21, 1.36), (0.13, 1.36), (0.13, 1.34)], 48, cap0=False, cap1=False), m), alu)
        make("stopper" + tag, xf(lathe([(0, 1.335), (0.135, 1.335), (0.135, 1.345), (0, 1.345)], 32), m), rubber, line=False)
        make("label" + tag, xf(lathe([(0.356, 0.3), (0.356, 0.75)], cap0=False, cap1=False), m), paper, line=False)
        make("ПЕНИЦИЛЛИН" + tag, xf(wrap(xf(text("ПЕНИЦИЛЛИН", 0.085), at(0, 0, 0.48) @ turn("X", 90)), 0.36), m), ink, line=False)

    vial(at(-0.42, 0.3, 0), "a")
    vial(at(0.2, -0.5, 0.35) @ turn("Z", 28) @ turn("Y", 90) @ at(0, 0, -0.7), "b")
    return {"el": 30}


def item_compass():
    body = mat("compass_body", (0.1, 0.13, 0.08), 0.42, metal=0.5)
    bezel = mat("bezel", (0.2, 0.22, 0.17), 0.35, metal=0.8, bump=0.25, bscale=90)
    dial = mat("dial", (0.03, 0.035, 0.03), 0.6)
    lume = mat("lume", (0.8, 0.9, 0.64), 0.5, emit=0.5)
    red = mat("needle_red", (0.72, 0.1, 0.06), 0.4)
    cover = mat("cover_glass", (0.95, 0.97, 1.0), 0.02, glass=1.0, ior=1.5)
    brass = mat("brass", (0.82, 0.6, 0.26), 0.3, metal=1.0)
    make("body", lathe([(0, 0), (0.84, 0), (0.9, 0.05), (0.9, 0.26), (0.86, 0.3), (0, 0.3)]), body)
    make("bezel", lathe([(0.74, 0.3), (0.92, 0.3), (0.95, 0.34), (0.92, 0.42), (0.76, 0.42), (0.74, 0.38), (0.74, 0.3)], cap0=False, cap1=False), bezel)
    make("dial", lathe([(0, 0.31), (0.74, 0.31)], cap0=False, cap1=False), dial, line=False)
    for i in range(36):
        long = i % 3 == 0
        bm = box((0.022, 0.12 if long else 0.06, 0.004), (0, 0.64 if long else 0.67, 0.314))
        make(f"tick{i}", xf(bm, turn("Z", i * 10)), lume, line=False)
    for letter, ang in (("С", 0), ("В", -90), ("Ю", 180), ("З", 90)):
        a = R(ang)
        make(letter, xf(text(letter, 0.17), at(-0.44 * math.sin(a), 0.44 * math.cos(a), 0.316)), lume, line=False)
    make("needle_n", xf(flat([(0, 0.6), (-0.075, 0), (0.075, 0)], 0.34), turn("Z", -18)), red, line=False)
    make("needle_s", xf(flat([(0, -0.6), (0.075, 0), (-0.075, 0)], 0.34), turn("Z", -18)), lume, line=False)
    make("pin", lathe([(0, 0.32), (0.05, 0.32), (0.05, 0.36), (0, 0.38)], 24), brass, line=False)
    make("cover", lathe([(0, 0.4), (0.76, 0.4), (0.76, 0.41), (0, 0.41)], cap0=False), cover, line=False)
    for x in (-1, 1):
        make(f"lug{x}", box((0.16, 0.4, 0.14), (0.95 * x, 0, 0.15), 0.03, 2), body)
        tube(f"bar{x}", [(1.04 * x, -0.2, 0.15), (1.04 * x, 0, 0.15), (1.04 * x, 0.2, 0.15)], 0.03, brass)
    make("sight", box((0.05, 0.1, 0.2), (0, 0.9, 0.5)), bezel)
    return {"el": 55}


def banknote(name, size, color, ang, z):
    """A note lying on the snow with a gentle curl, engraved in two tones."""
    w, h = size
    m = waved(name, color, "BANDS", "X", 70, 0.85, 0.12, 0.78)
    bm = bmesh.new()
    nx, ny = max(6, round(24 * DETAIL)), max(2, round(8 * DETAIL))
    grid = [[bm.verts.new((-w / 2 + w * i / nx, -h / 2 + h * j / ny, 0)) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    for v in bm.verts:
        v.co.z = 0.05 * math.sin(math.pi * (v.co.x / w + 0.5))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.008)
    place = at(0, 0, z) @ at(-w * 0.42, -h / 2, 0) @ turn("Z", ang) @ at(w * 0.42, h / 2, 0)
    make(name, bm, m, place=place)
    return place


def curl(bm, w, lift):
    for v in bm.verts:
        v.co.z += lift + 0.05 * math.sin(math.pi * (v.co.x / w + 0.5))
    return bm


def rubles():
    w, h = 2.5, 1.15
    banknote("note3", (w, h), (0.36, 0.48, 0.3), 26, 0.0)
    banknote("note5", (w, h), (0.3, 0.4, 0.62), 13, 0.012)
    place = banknote("note10", (w, h), (0.68, 0.3, 0.24), 0, 0.024)
    dark = mat("note10_ink", (0.36, 0.11, 0.08), 0.8)
    make("frame10", xf(curl(frame_lines(w - 0.16, h - 0.16, 0.03), w, 0.016), place), dark, line=False)
    make("medallion", xf(curl(xf(lathe([(0.3, 0), (0.27, 0)], 48, False, False, False), Matrix.Diagonal((1, 1.25, 1, 1)) @ at(0, 0, 0)), w, 0.017), place @ at(0.7, 0, 0)), dark, line=False)
    make("10", xf(curl(xf(text("10", 0.5), at(-0.75, 0.05, 0)), w, 0.017), place), dark, line=False)
    make("РУБЛЕЙ", xf(curl(xf(text("ДЕСЯТЬ РУБЛЕЙ", 0.13), at(0.05, -0.32, 0)), w, 0.017), place), dark, line=False)
    return {"el": 58, "yaw": 18}


def cartridges():
    brass = mat("brass_case", (0.8, 0.58, 0.24), 0.28, metal=1.0)
    jacket = mat("jacket", (0.72, 0.4, 0.26), 0.3, metal=1.0)
    clip = mat("clip_steel", (0.2, 0.21, 0.22), 0.45, metal=0.9)
    case = [(0, 0), (0.29, 0), (0.29, 0.06), (0.24, 0.08), (0.24, 0.12), (0.25, 0.14), (0.235, 1.6), (0.17, 1.78), (0.17, 2.16), (0, 2.16)]
    bullet = [(0, 2.1), (0.158, 2.1), (0.158, 2.4), (0.14, 2.65), (0.1, 2.85), (0.04, 3.0), (0, 3.04)]
    for i in range(5):
        x = (i - 2) * 0.6
        make(f"case{i}", xf(lathe(case, 48), at(x, 0, 0.04)), brass)
        make(f"bullet{i}", xf(lathe(bullet, 48), at(x, 0, 0.04)), jacket)
    make("clip", box((3.1, 0.62, 0.03), (0, 0, 0.015)), clip)
    for y in (-0.3, 0.3):
        make(f"lip{y}", box((3.1, 0.05, 0.13), (0, y, 0.08)), clip)
    return {"el": 20, "yaw": 24}


def letter():
    paper = mat("envelope", (0.84, 0.77, 0.6), 0.85, bump=0.08, bscale=60)
    ink = mat("print_ink", (0.06, 0.08, 0.18), 0.7)
    hand = mat("hand_ink", (0.08, 0.14, 0.42), 0.6)
    white = mat("stamp_white", (0.94, 0.93, 0.9), 0.6)
    sky = mat("stamp_blue", (0.25, 0.42, 0.66), 0.6)
    red = mat("stamp_red", (0.66, 0.12, 0.08), 0.6)
    mark = mat("postmark", (0.14, 0.14, 0.16), 0.8)
    w, h = 2.3, 1.55
    z = 0.027
    tilt = turn("Z", -9)
    make("envelope", xf(box((w, h, 0.025), (0, 0, 0.0125), 0.006, 1), tilt), paper)
    parts = [
        ("stamp", rect(0.5, 0.62, -0.8, 0.4, z), white),
        ("stamp_sky", rect(0.4, 0.34, -0.8, 0.5, z + 0.001), sky),
        ("stamp_land", rect(0.4, 0.18, -0.8, 0.24, z + 0.001), red),
        ("postmark", xf(lathe([(0.27, 0), (0.24, 0)], 48, False, False, False), at(-0.5, 0.32, z + 0.002)), mark),
        ("Куда", xf(text("Куда", 0.1, "LEFT"), at(-0.12, 0.3, z)), ink),
        ("Кому", xf(text("Кому", 0.1, "LEFT"), at(-0.12, -0.12, z)), ink),
        ("to", xf(text("г. Кемерово", 0.11, "LEFT"), at(0.22, 0.31, z)), hand),
        ("whom", xf(text("Петровой Н.", 0.11, "LEFT"), at(0.22, -0.11, z)), hand),
    ]
    for y in (0.24, 0.05, -0.18, -0.38):
        parts.append((f"line{y}", rect(1.0, 0.014, 0.58, y, z), ink))
    for i, digit in enumerate("650000"):
        x = -0.93 + i * 0.165
        parts.append((f"box{i}", frame_lines(0.13, 0.22, 0.012, x, -0.5, z), ink))
        parts.append((f"digit{i}", xf(text(digit, 0.17), at(x, -0.5, z + 0.001)), hand))
    for name, bm, m in parts:
        make(name, xf(bm, tilt), m, line=False)
    return {"el": 56, "yaw": 15}


def scallop(w, h, amp=0.014, step=0.08):
    """The outline of a print cut with a scalloped edge, as Soviet studios cut them."""
    pts = []
    corners = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    for (x0, y0), (x1, y1) in zip(corners, corners[1:] + corners[:1]):
        n = max(2, round(math.hypot(x1 - x0, y1 - y0) / step))
        nx, ny = (y1 - y0), -(x1 - x0)
        ln = math.hypot(nx, ny)
        per = max(2, round(6 * DETAIL))
        for k in range(n * per):
            t = k / (n * per)
            off = amp * abs(math.sin(math.pi * t * n))
            pts.append((x0 + (x1 - x0) * t + nx / ln * off, y0 + (y1 - y0) * t + ny / ln * off))
    return pts


def print_(name, w, h, place, scene_fn):
    paper = mat("photo_paper", (0.9, 0.87, 0.8), 0.32)
    bm = flat(scallop(w, h))
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.004)
    # (no line: the scalloped edge is the print's own outline)
    make(name, xf(bm, place), paper, line=False)
    for part, bm2, m in scene_fn(w - 0.26, h - 0.26, 0.014):
        make(name + part, xf(bm2, place), m, line=False)


def photo():
    # sepia, as the prints from a district studio came back
    sky = mat("photo_sky", (0.6, 0.52, 0.4), 0.32)
    snow = mat("photo_snow", (0.78, 0.71, 0.6), 0.32)
    dark = mat("photo_dark", (0.17, 0.12, 0.08), 0.32)
    mid = mat("photo_mid", (0.42, 0.34, 0.25), 0.32)

    def portrait(w, h, z):
        return [
            ("bg", rect(w, h, 0, 0, z), mid),
            ("shoulders", flat([(-0.5, -h / 2), (0.5, -h / 2), (0.42, -0.25), (0.15, -0.12), (-0.15, -0.12), (-0.42, -0.25)], z + 0.001), dark),
            ("head", xf(lathe([(0.22, 0), (0, 0)], 32, False, False, False), Matrix.Diagonal((1, 1.25, 1, 1)) @ at(0, 0, 0)), dark),
        ]

    def village(w, h, z):
        return [
            ("sky", rect(w, h * 0.55, 0, h * 0.225, z), sky),
            ("snow", rect(w, h * 0.45, 0, -h * 0.275, z), snow),
            ("izba", flat([(-0.5, -0.05), (-0.5, 0.2), (-0.32, 0.36), (-0.14, 0.2), (-0.14, -0.05)], z + 0.001), dark),
            ("fence", rect(w * 0.9, 0.05, 0, -0.08, z + 0.001), mid),
            ("spruce", flat([(0.3, -0.05), (0.42, 0.38), (0.54, -0.05)], z + 0.001), dark),
        ]

    print_("back", 1.5, 1.9, at(-0.62, 0.58, 0) @ turn("Z", 14), lambda w, h, z: [(p, xf(bm, at(0, 0.05, z + 0.002) if p == "head" else Matrix()), m) for p, bm, m in portrait(w, h, z)])
    print_("front", 1.9, 1.5, at(0.32, -0.36, 0.02) @ turn("Z", -7), village)
    return {"el": 60, "yaw": 12}


ITEMS = [
    hand_lantern,
    item_matches,
    item_bread,
    item_tin,
    item_pickles,
    item_potato,
    item_bandage,
    item_antibiotics,
    item_compass,
    rubles,
    cartridges,
    letter,
    photo,
]

# --- the models: what lies about, at its real size (metres a unit of the drawing) -------------------

LOOT = {
    rubles: 0.06,  # a 1961 note, 150 mm long
    cartridges: 0.0253,  # a 7.62 round, 77 mm
    item_tin: 0.0825,  # a tin of stewed beef, 99 mm across
    item_matches: 0.0192,  # a matchbox, 50 mm
    letter: 0.0704,  # an envelope, 162 mm
    photo: 0.063,  # a print, 120 mm
}


def colour(m, c):
    """A part's colour at `c` (its object coordinates): the material's, or its band there."""
    if m is None:
        return (0.5, 0.5, 0.5)
    if m.name in BANDS:
        axis, lo, hi, stops = BANDS[m.name]
        t = min(1.0, max(0.0, (c[axis] - lo) / (hi - lo)))
        return [col for pos, col in stops if pos <= t + 1e-6][-1]
    return tuple(m.diffuse_color[:3])


def model(build, scale):
    """The thing as one mesh named for its kind, its parts' colours on their corners, standing on
    the origin at its real size."""
    build()
    parts = [o for o in scene.collection.objects if o.type == "MESH" and o.name not in KEPT]
    for o in parts:
        me = o.data
        col = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
        for p in me.polygons:
            c = colour(me.materials[p.material_index] if me.materials else None, p.center)
            for li in p.loop_indices:
                col.data[li].color = (*c, 1.0)
        me.color_attributes.active_color = col
        me.materials.clear()
        me.transform(o.matrix_world)
        o.matrix_world = Matrix()
    with bpy.context.temp_override(active_object=parts[0], selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    o = parts[0]
    o.name = o.data.name = build.__name__
    me = o.data
    # lying down where it stands up (the rounds in their clip), centred, on the ground
    if build is cartridges:
        me.transform(turn("X", 90))
    me.transform(Matrix.Diagonal((scale, scale, scale, 1)))
    xs, ys, zs = ([v.co[i] for v in me.vertices] for i in range(3))
    me.transform(at(-(max(xs) + min(xs)) / 2, -(max(ys) + min(ys)) / 2, -min(zs)))
    KEPT.add(o.name)


if GLB:
    KEPT = set()
    for build, scale in LOOT.items():
        for o in list(scene.collection.objects):
            if o.type in {"MESH", "CURVE", "FONT"} and o.name not in KEPT:
                bpy.data.objects.remove(o, do_unlink=True)
        model(build, scale)
        me = bpy.data.objects[build.__name__].data
        print("modelled", build.__name__, sum(len(p.vertices) - 2 for p in me.polygons), "triangles")
    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format="GLB",
        export_apply=True,
        export_materials="NONE",
        export_texcoords=False,
        export_normals=True,
        export_vertex_color="ACTIVE",
        export_active_vertex_color_when_no_material=True,
        export_yup=True,
    )
    print("wrote", OUT)
    sys.exit(0)

for build in ITEMS:
    kind = build.__name__
    if ONLY and kind not in ONLY:
        continue
    for o in list(scene.collection.objects):
        if o.type in {"MESH", "CURVE", "FONT"}:
            bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0:
            bpy.data.meshes.remove(me)
    view = build()
    bpy.context.view_layer.update()
    parts = [o for o in scene.collection.objects if o.type == "MESH"]
    pts = [o.matrix_world @ Vector(c) for o in parts for c in o.bound_box]
    size = max(max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3))
    for o in parts:
        if o.get("line"):
            hull(o, 0.013 * size)
    bpy.context.view_layer.update()
    frame([o for o in scene.collection.objects if o.type == "MESH"], view.get("yaw", 30), view.get("el", 28))
    scene.render.filepath = os.path.join(OUT, kind + ".png")
    bpy.ops.render.render(write_still=True)
    print("rendered", kind)
