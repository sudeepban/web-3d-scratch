"""
Procedural low-poly floating sky island for the web-3d-scratch demo.

Run inside Blender (5.x), e.g. via the Blender MCP:
    exec(open(r"<repo>/blender/build_island.py").read())

Builds everything in its own scene ("SkyIsland") so the user's other scenes are
untouched, exports public/models/sky_island.glb, and saves blender/sky_island.blend.

Object names the web app relies on:
    Windmill_Rotor   - animated (glTF clip "RotorSpin")
    Floater_*        - small floating islands (bobbed in three.js)
    Crystal_*        - emissive crystal clusters (bloom / pulse)
    Lantern_*        - lantern glow parts (lit at night)
    Water            - pond surface (custom shader in three.js)
"""
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix, noise

SEED = 7
SCENE_NAME = "SkyIsland"
REPO = r"C:\src\github\web-3d-scratch"
OUT_GLB = os.path.join(REPO, "public", "models", "sky_island.glb")
OUT_BLEND = os.path.join(REPO, "blender", "sky_island.blend")
OUT_PREVIEW = os.path.join(REPO, "blender", "preview.png")

rng = random.Random(SEED)
TAU = math.tau

# ----------------------------------------------------------------------------
# Scene (idempotent: wipes only what lives in the SkyIsland scene)
# ----------------------------------------------------------------------------
scn = bpy.data.scenes.get(SCENE_NAME)
if scn is None:
    scn = bpy.data.scenes.new(SCENE_NAME)
else:
    old_data = []
    for ob in list(scn.collection.all_objects):
        if ob.data is not None:
            old_data.append(ob.data)
        bpy.data.objects.remove(ob, do_unlink=True)
    for c in list(scn.collection.children_recursive):
        bpy.data.collections.remove(c)
    for d in old_data:
        try:
            if d.users == 0:
                for coll in (bpy.data.meshes, bpy.data.lights, bpy.data.cameras):
                    if d.name in coll and coll[d.name] == d:
                        coll.remove(d)
        except ReferenceError:
            pass

scn.unit_settings.system = 'METRIC'
scn.render.fps = 24
scn.frame_start, scn.frame_end = 1, 96

def new_coll(name, parent):
    c = bpy.data.collections.new(name)
    parent.children.link(c)
    return c

root = new_coll("SkyIsland", scn.collection)
C_TERRAIN = new_coll("SI_Terrain", root)
C_BUILD = new_coll("SI_Buildings", root)
C_VEG = new_coll("SI_Vegetation", root)
C_FX = new_coll("SI_Crystals", root)
C_FLOAT = new_coll("SI_Floaters", root)
C_RIG = new_coll("SI_PreviewRig", scn.collection)  # camera/sun, not exported

# ----------------------------------------------------------------------------
# Materials
# ----------------------------------------------------------------------------
def srgb(hexstr):
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)

def material(name, hexcol, rough=0.85, metal=0.0, emit=None, strength=0.0, alpha=1.0):
    full = "SI_" + name
    m = bpy.data.materials.get(full) or bpy.data.materials.new(full)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new("ShaderNodeOutputMaterial")
        nt.links.new(bsdf.outputs[0], out.inputs[0])
    col = srgb(hexcol)
    bsdf.inputs["Base Color"].default_value = (*col, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Alpha"].default_value = alpha
    if emit:
        bsdf.inputs["Emission Color"].default_value = (*srgb(emit), 1)
        bsdf.inputs["Emission Strength"].default_value = strength
    else:
        bsdf.inputs["Emission Strength"].default_value = 0.0
    m.diffuse_color = (*col, 1)
    return m

M = {
    "grass":   material("Grass", "#86c95b"),
    "grass2":  material("GrassDeep", "#5fae4c"),
    "sand":    material("Sand", "#e9d59c"),
    "dirt":    material("Dirt", "#8d5b3d"),
    "rock":    material("Rock", "#8f847c"),
    "rock2":   material("RockWarm", "#a08a78"),
    "rock3":   material("RockDusk", "#5d5165"),
    "stone":   material("PathStone", "#cfc6ba"),
    "wood":    material("Wood", "#7a4b2a"),
    "plaster": material("Plaster", "#f1e6d2"),
    "roof":    material("Roof", "#c9553e"),
    "sail":    material("Sail", "#f6f0e4", rough=0.95),
    "leaf1":   material("LeafPine", "#3e8f4f"),
    "leaf2":   material("LeafPineDark", "#2c7445"),
    "leaf3":   material("LeafRound", "#90c455"),
    "leaf4":   material("LeafAutumn", "#e3a336"),
    "window":  material("WindowGlow", "#ffd88a", emit="#ffc766", strength=3.0),
    "lantern": material("LanternGlow", "#ffe1a0", emit="#ffcf73", strength=6.0),
    "cyan":    material("CrystalCyan", "#6ff3ff", rough=0.2, emit="#38e8ff", strength=5.0),
    "pink":    material("CrystalPink", "#ff79d2", rough=0.2, emit="#ff4fc0", strength=5.0),
    "water":   material("Water", "#4bb4e6", rough=0.05),
    "lily":    material("Lily", "#4f9c3c"),
    "flowerW": material("FlowerWhite", "#fffaf0"),
    "flowerY": material("FlowerYellow", "#ffd23f"),
    "flowerP": material("FlowerPink", "#ff8fb8"),
}

# ----------------------------------------------------------------------------
# Mesh helpers (pure data API -> no operator/context dependence)
# ----------------------------------------------------------------------------
class MeshBuilder:
    def __init__(self):
        self.v, self.f, self.mi, self.mats = [], [], [], []

    def slot(self, mat):
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def add(self, verts, faces, mat, xf=None):
        xf = xf or Matrix.Identity(4)
        o = len(self.v)
        self.v += [tuple(xf @ Vector(p)) for p in verts]
        self.f += [tuple(i + o for i in fc) for fc in faces]
        self.mi += [self.slot(mat)] * len(faces)

    def build(self, name, coll, location=(0, 0, 0)):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        for m in self.mats:
            me.materials.append(m)
        for p, i in zip(me.polygons, self.mi):
            p.material_index = i
            p.use_smooth = False
        me.validate()
        me.update()
        ob = bpy.data.objects.new(name, me)
        ob.location = location
        coll.objects.link(ob)
        return ob

def prim_cyl(r1, r2, h, n, z0=0.0):
    v, f = [], []
    for i in range(n):
        a = TAU * i / n
        v.append((r1 * math.cos(a), r1 * math.sin(a), z0))
    if r2 > 0:
        for i in range(n):
            a = TAU * i / n
            v.append((r2 * math.cos(a), r2 * math.sin(a), z0 + h))
        f += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        f.append(tuple(range(n, 2 * n)))
    else:
        v.append((0, 0, z0 + h))
        f += [(i, (i + 1) % n, n) for i in range(n)]
    f.append(tuple(reversed(range(n))))
    return v, f

def prim_box(hx, hy, hz, c=(0, 0, 0)):
    x0, y0, z0 = c
    v = [(x0 + sx * hx, y0 + sy * hy, z0 + sz * hz)
         for sz in (-1, 1) for (sx, sy) in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return v, f

def prim_ico(r, sub=1, jitter=0.0, seed=0, squash=1.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bm.verts.index_update()
    rr = random.Random(seed)
    v = []
    for p in bm.verts:
        co = p.co * (1 + rr.uniform(-jitter, jitter))
        v.append((co.x, co.y, co.z * squash))
    f = [tuple(x.index for x in fa.verts) for fa in bm.faces]
    bm.free()
    return v, f

def prim_crystal(w, h, n=6):
    v = [(w * math.cos(TAU * i / n), w * math.sin(TAU * i / n), h * 0.22) for i in range(n)]
    v += [(0, 0, h), (0, 0, 0)]
    top, bot = n, n + 1
    f = [(i, (i + 1) % n, top) for i in range(n)] + [((i + 1) % n, i, bot) for i in range(n)]
    return v, f

def xform(loc=(0, 0, 0), rot_z=0.0, scale=1.0, align=None):
    m = Matrix.Translation(Vector(loc))
    if align is not None:
        m = m @ Vector((0, 0, 1)).rotation_difference(Vector(align).normalized()).to_matrix().to_4x4()
    m = m @ Matrix.Rotation(rot_z, 4, 'Z')
    if isinstance(scale, (tuple, list)):
        m = m @ Matrix.Diagonal((*scale, 1))
    else:
        m = m @ Matrix.Scale(scale, 4)
    return m

# ----------------------------------------------------------------------------
# Island terrain: one polar-grid mesh = grassy top + cliff + rocky underside
# ----------------------------------------------------------------------------
def fbm(x, y, z=0.0, octaves=4):
    s, a, f = 0.0, 0.5, 1.0
    for i in range(octaves):
        s += a * noise.noise(Vector((x * f, y * f, z + 1.7 + i * 3.3)))
        a *= 0.5
        f *= 2.0
    return s

def make_island(name, R0, depth, seed, features=False, segs=72, rings_top=18, rings_bot=11, coll=C_TERRAIN, location=(0, 0, 0)):
    sz = seed * 13.37
    HILL, POND = (1.8, -1.2), (-2.2, 1.6)

    def rim(th):
        c, s = math.cos(th), math.sin(th)
        return R0 * (1 + 0.13 * noise.noise(Vector((c * 1.3, s * 1.3, 3.1 + sz)))
                     + 0.06 * noise.noise(Vector((c * 3.0, s * 3.0, 8.7 + sz))))

    def height(x, y):
        r, th = math.hypot(x, y), math.atan2(y, x)
        rr = r / rim(th)
        if rr >= 1:
            return 0.0
        fall = 1 - rr ** 5
        if not features:
            return fall * (0.12 + 0.25 * fbm(x * 0.6, y * 0.6, sz))
        h = fall * (0.35 + 0.45 * fbm(x * 0.25, y * 0.25, sz))
        h += 1.6 * math.exp(-((math.hypot(x - HILL[0], y - HILL[1]) / 1.6) ** 2))
        h -= 0.55 * math.exp(-((math.hypot(x - POND[0], y - POND[1]) / 1.1) ** 2))
        return h

    jr = random.Random(seed)
    verts, rings = [(0.0, 0.0, height(0, 0))], []
    for i in range(1, rings_top + 1):
        ring = []
        for k in range(segs):
            th = TAU * k / segs
            fr = i / rings_top
            if i < rings_top:
                th += jr.uniform(-0.3, 0.3) * TAU / segs
                fr += jr.uniform(-0.25, 0.25) / rings_top
            r = fr * rim(th)
            x, y = r * math.cos(th), r * math.sin(th)
            ring.append(len(verts))
            verts.append((x, y, height(x, y)))
        rings.append(ring)
    n_top_rings = len(rings)

    lip = 0.35 if features else 0.15
    for j in range(rings_bot):
        t = j / rings_bot
        ring = []
        for k in range(segs):
            th = TAU * k / segs + (jr.uniform(-0.25, 0.25) * TAU / segs if j else 0)
            c, s = math.cos(th), math.sin(th)
            shrink = (1 - t) ** 1.35 * (1 + 0.2 * noise.noise(Vector((c * 2, s * 2, t * 3 + sz))) * min(1, t * 3))
            r = rim(th) * (1.0 if j == 0 else shrink)
            drift = 0.5 * t * t
            z = -lip - t * depth * (1 + 0.12 * noise.noise(Vector((c * 2.5, s * 2.5, 5 + sz))))
            ring.append(len(verts))
            verts.append((r * c + drift, r * s + drift * 0.6, z))
        rings.append(ring)
    apex = len(verts)
    verts.append((0.5 + jr.uniform(-0.2, 0.2), 0.3, -lip - depth * 1.12))

    faces, kinds = [], []
    r1 = rings[0]
    for k in range(segs):
        faces.append((0, r1[k], r1[(k + 1) % segs]))
        kinds.append("top")
    for a in range(len(rings) - 1):
        inner, outer = rings[a], rings[a + 1]
        kind = "top" if a + 1 < n_top_rings else "under"
        for k in range(segs):
            k1 = (k + 1) % segs
            faces.append((inner[k], outer[k], outer[k1], inner[k1]))
            kinds.append(kind)
    last = rings[-1]
    for k in range(segs):
        faces.append((last[k], apex, last[(k + 1) % segs]))
        kinds.append("under")

    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    slots = ["grass", "grass2", "sand", "dirt", "rock", "rock2", "rock3"]
    for s in slots:
        me.materials.append(M[s])
    water_level = height(*POND) + 0.24 if features else None
    for p, kind in zip(me.polygons, kinds):
        p.use_smooth = False
        cx, cy, cz = p.center
        if kind == "top":
            if p.normal.z < 0.62:
                key = "rock"
            elif features and math.hypot(cx - POND[0], cy - POND[1]) < 1.45 and cz < water_level + 0.12:
                key = "sand"
            else:
                key = "grass2" if fbm(cx * 0.45, cy * 0.45, 40 + sz) > 0.08 else "grass"
        else:
            if cz > -lip - 0.5:
                key = "dirt"
            else:
                band = int(math.floor(cz * 1.4 + 0.6 * noise.noise(Vector((cx, cy, cz))))) % 3
                key = ("rock", "rock2", "rock3")[band]
        p.material_index = slots.index(key)
    me.update()
    ob = bpy.data.objects.new(name, me)
    ob.location = location
    coll.objects.link(ob)
    under_pts = [Vector(verts[i]) for ring in rings[n_top_rings + 2:n_top_rings + 8] for i in ring]
    return ob, height, water_level, under_pts

island, H, WATER_Z, UNDER_PTS = make_island("Island", 6.0, 6.5, SEED, features=True)
HILL, POND = Vector((1.8, -1.2)), Vector((-2.2, 1.6))
def ground(x, y, sink=0.0):
    return Vector((x, y, H(x, y) - sink))

# ----------------------------------------------------------------------------
# Pond
# ----------------------------------------------------------------------------
mb = MeshBuilder()
n = 28
wv = [(POND.x + 1.08 * math.cos(TAU * i / n), POND.y + 1.0 * math.sin(TAU * i / n), WATER_Z) for i in range(n)]
mb.add(wv, [tuple(range(n))], M["water"])
mb.build("Water", C_TERRAIN)

mb = MeshBuilder()
for i in range(6):
    a, r = rng.uniform(0, TAU), rng.uniform(0.2, 0.75)
    v, f = prim_cyl(rng.uniform(0.08, 0.14), rng.uniform(0.08, 0.14), 0.01, 7)
    mb.add(v, f, M["lily"], xform((POND.x + r * math.cos(a), POND.y + r * math.sin(a), WATER_Z + 0.005)))
mb.build("LilyPads", C_VEG)

# ----------------------------------------------------------------------------
# Windmill on the hill (rotor is a child object with a looping spin clip)
# ----------------------------------------------------------------------------
wpos = ground(HILL.x, HILL.y, 0.12)
mb = MeshBuilder()
mb.add(*prim_cyl(0.62, 0.40, 2.4, 8), M["plaster"])
mb.add(*prim_cyl(0.66, 0.66, 0.18, 8, -0.05), M["rock"])
mb.add(*prim_cyl(0.52, 0.0, 0.75, 8, 2.4), M["roof"])
mb.add(*prim_cyl(0.46, 0.46, 0.08, 8, 2.36), M["wood"])
mb.add(*prim_box(0.16, 0.05, 0.28, (0, -0.6, 0.3)), M["wood"])
for z, a in ((1.1, -1.57), (1.75, 0.6), (1.4, 2.6)):
    r = 0.62 - 0.22 * z / 2.4
    mb.add(*prim_box(0.09, 0.03, 0.12), M["window"], xform((r * math.cos(a), r * math.sin(a), z), rot_z=a + math.pi / 2))
windmill = mb.build("Windmill", C_BUILD, wpos)

mb = MeshBuilder()
mb.add(*prim_cyl(0.11, 0.11, 0.28, 8, -0.14), M["wood"], Matrix.Rotation(math.pi / 2, 4, 'X'))
for i in range(4):
    R = Matrix.Rotation(i * math.pi / 2, 4, 'Y')
    mb.add(*prim_box(0.035, 0.03, 0.82, (0, 0, 0.86)), M["wood"], R)
    mb.add(*prim_box(0.21, 0.012, 0.62, (0.25, 0.02, 1.0)), M["sail"], R)
    for zz in (0.55, 0.95, 1.35):
        mb.add(*prim_box(0.23, 0.02, 0.012, (0.25, 0.0, zz)), M["wood"], R)
rotor = mb.build("Windmill_Rotor", C_BUILD, (0, -0.66, 2.2))
rotor.parent = windmill
rotor.rotation_mode = 'XYZ'

prefs = bpy.context.preferences.edit
old_interp = prefs.keyframe_new_interpolation_type
prefs.keyframe_new_interpolation_type = 'LINEAR'
try:
    rotor.rotation_euler = (0, 0, 0)
    rotor.keyframe_insert("rotation_euler", index=1, frame=1)
    rotor.rotation_euler = (0, -TAU, 0)
    rotor.keyframe_insert("rotation_euler", index=1, frame=97)
finally:
    prefs.keyframe_new_interpolation_type = old_interp
if rotor.animation_data and rotor.animation_data.action:
    rotor.animation_data.action.name = "RotorSpin"

# ----------------------------------------------------------------------------
# Cottage
# ----------------------------------------------------------------------------
HOUSE = Vector((3.3, 1.25))
hpos = ground(HOUSE.x, HOUSE.y, 0.15)
hx, hy, hz = 0.62, 0.5, 0.42
mb = MeshBuilder()
mb.add(*prim_box(hx, hy, hz, (0, 0, hz)), M["plaster"])
mb.add(*prim_box(hx + 0.04, hy + 0.04, 0.08, (0, 0, 0.04)), M["rock"])
t = 2 * hz
ov = 0.14
rv = [(-hx - ov, -hy - ov, t), (hx + ov, -hy - ov, t), (hx + ov, hy + ov, t), (-hx - ov, hy + ov, t),
      (-hx - ov, 0, t + 0.55), (hx + ov, 0, t + 0.55)]
mb.add(rv, [(0, 1, 5, 4), (2, 3, 4, 5), (3, 0, 4), (1, 2, 5), (0, 3, 2, 1)], M["roof"])
mb.add(*prim_box(0.13, 0.03, 0.24, (0.12, -hy - 0.01, 0.26)), M["wood"])
for x in (-0.33, 0.42):
    mb.add(*prim_box(0.1, 0.03, 0.1, (x, -hy - 0.01, 0.5)), M["window"])
mb.add(*prim_box(0.03, 0.1, 0.1, (hx + 0.01, 0, 0.5)), M["window"])
mb.add(*prim_box(0.1, 0.1, 0.32, (-0.32, 0.22, t + 0.38)), M["rock"])
house = mb.build("Cottage", C_BUILD, hpos)
house.rotation_euler.z = 0.35

# ----------------------------------------------------------------------------
# Stepping-stone paths + lanterns
# ----------------------------------------------------------------------------
def bezier(p0, p1, p2, t):
    return (1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t * t * p2

door = HOUSE + Vector((0.12, -0.75))
paths = [
    (door, Vector((3.5, -1.0)), Vector((HILL.x + 0.1, HILL.y - 0.95))),
    (door, Vector((0.6, 0.9)), Vector((POND.x + 1.35, POND.y - 0.15))),
]
stones = MeshBuilder()
path_pts, lantern_spots = [], []
for p0, p1, p2 in paths:
    steps = int((p0 - p2).length / 0.33)
    for i in range(steps + 1):
        q = bezier(p0, p1, p2, i / steps)
        path_pts.append(q)
        v, f = prim_cyl(rng.uniform(0.1, 0.14), rng.uniform(0.09, 0.12), 0.05, 7)
        stones.add(v, f, M["stone"], xform(ground(q.x, q.y, 0.02), rot_z=rng.uniform(0, TAU)))
    for tt in (0.3, 0.7):
        q = bezier(p0, p1, p2, tt)
        d = (bezier(p0, p1, p2, tt + 0.01) - q).normalized()
        lantern_spots.append(q + Vector((-d.y, d.x)) * 0.32)
stones.build("PathStones", C_TERRAIN)

for i, q in enumerate(lantern_spots):
    base = ground(q.x, q.y, 0.05)
    mb = MeshBuilder()
    mb.add(*prim_cyl(0.035, 0.03, 0.62, 6), M["wood"])
    mb.add(*prim_box(0.075, 0.075, 0.02, (0, 0, 0.62)), M["wood"])
    mb.add(*prim_box(0.08, 0.08, 0.02, (0, 0, 0.8)), M["wood"])
    mb.add(*prim_cyl(0.075, 0.0, 0.08, 4, 0.81), M["roof"])
    mb.build("LanternPost_%d" % i, C_BUILD, base)
    mb = MeshBuilder()
    mb.add(*prim_box(0.055, 0.055, 0.075, (0, 0, 0.71)), M["lantern"])
    mb.build("Lantern_%d" % i, C_BUILD, base)

# ----------------------------------------------------------------------------
# Vegetation: shared template meshes -> linked duplicates (exported once)
# ----------------------------------------------------------------------------
def template(name, parts):
    mb = MeshBuilder()
    for v, f, mat in parts:
        mb.add(v, f, mat)
    me_ob = mb.build(name, C_VEG)
    me = me_ob.data
    bpy.data.objects.remove(me_ob, do_unlink=True)
    return me

def pine_parts(leaf):
    parts = [(*prim_cyl(0.07, 0.05, 0.4, 6), M["wood"])]
    for i, (r, z, h) in enumerate(((0.48, 0.3, 0.7), (0.38, 0.65, 0.6), (0.26, 0.98, 0.5))):
        v, f = prim_cyl(r, 0.0, h, 7, z)
        parts.append((v, f, leaf))
    return parts

def round_parts(leaf, seed):
    v, f = prim_ico(0.42, 1, 0.18, seed, 0.9)
    v = [(x, y, z + 0.78) for x, y, z in v]
    return [(*prim_cyl(0.06, 0.045, 0.55, 6), M["wood"]), (v, f, leaf)]

TREES = [
    template("Tree_PineA", pine_parts(M["leaf1"])),
    template("Tree_PineB", pine_parts(M["leaf2"])),
    template("Tree_Round", round_parts(M["leaf3"], 3)),
    template("Tree_Autumn", round_parts(M["leaf4"], 9)),
]
weights = [0.38, 0.32, 0.2, 0.1]

def free_spot(x, y, placed, min_d):
    p = Vector((x, y))
    if (p - HILL).length < 1.35 or (p - HOUSE).length < 1.25 or (p - POND).length < 1.55:
        return False
    if any((p - q).length < 0.42 for q in path_pts):
        return False
    return all((p - q).length >= min_d for q in placed)

placed, tries, idx = [], 0, 0
while len(placed) < 52 and tries < 6000:
    tries += 1
    a, r = rng.uniform(0, TAU), 5.6 * math.sqrt(rng.random())
    x, y = r * math.cos(a), r * math.sin(a)
    if r > 4.9 or fbm(x * 0.35, y * 0.35, 77) < -0.12:
        continue
    if not free_spot(x, y, placed, 0.55):
        continue
    placed.append(Vector((x, y)))
    me = rng.choices(TREES, weights)[0]
    ob = bpy.data.objects.new("Tree_%02d" % idx, me)
    ob.location = ground(x, y, 0.06)
    ob.rotation_euler.z = rng.uniform(0, TAU)
    s = rng.uniform(0.75, 1.35)
    ob.scale = (s, s, s * rng.uniform(0.9, 1.15))
    C_VEG.objects.link(ob)
    idx += 1

mb = MeshBuilder()
for i in range(70):
    a, r = rng.uniform(0, TAU), 5.0 * math.sqrt(rng.random())
    x, y = r * math.cos(a), r * math.sin(a)
    if not free_spot(x, y, placed, 0.3):
        continue
    mat = rng.choice([M["flowerW"], M["flowerY"], M["flowerP"]])
    v, f = prim_ico(0.045, 0, 0.0, i)
    mb.add(v, f, mat, xform(ground(x, y, -0.05)))
mb.build("Flowers", C_VEG)

mb = MeshBuilder()
for i in range(16):
    a, r = rng.uniform(0, TAU), rng.uniform(1.0, 5.2)
    x, y = r * math.cos(a), r * math.sin(a)
    if not free_spot(x, y, placed, 0.45):
        continue
    v, f = prim_ico(rng.uniform(0.12, 0.3), 1, 0.25, 100 + i, 0.7)
    mb.add(v, f, M["rock"], xform(ground(x, y, 0.06), rot_z=rng.uniform(0, TAU)))
mb.build("Boulders", C_TERRAIN)

# ----------------------------------------------------------------------------
# Crystals: clusters hanging from the underside + one on top by the pond
# ----------------------------------------------------------------------------
def crystal_cluster(name, pos, direction, mat, count, size, coll=C_FX):
    mb = MeshBuilder()
    d = Vector(direction).normalized()
    for i in range(count):
        jitter = Vector((rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5)))
        dd = (d + jitter * (0 if i == 0 else 0.9)).normalized()
        s = size * (1.0 if i == 0 else rng.uniform(0.35, 0.75))
        v, f = prim_crystal(0.16 * s, 1.0 * s)
        off = Vector((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), 0)) * size
        mb.add(v, f, mat, xform(off, rot_z=rng.uniform(0, TAU), align=dd))
    return mb.build(name, coll, pos)

for i in range(9):
    p = rng.choice(UNDER_PTS)
    outward = Vector((p.x, p.y, 0)).normalized() * 0.6 + Vector((0, 0, -1))
    crystal_cluster("Crystal_Under_%d" % i, p * 0.97, outward, M["cyan"] if i % 3 else M["pink"], rng.randint(4, 7), rng.uniform(0.7, 1.3))
cp = POND + Vector((-0.9, 0.95))
crystal_cluster("Crystal_Pond", ground(cp.x, cp.y, 0.05), (0, 0, 1), M["pink"], 6, 0.75)

# ----------------------------------------------------------------------------
# Floating mini islands
# ----------------------------------------------------------------------------
for i in range(7):
    a = TAU * i / 7 + rng.uniform(-0.25, 0.25)
    dist = rng.uniform(8.5, 11.5)
    R = rng.uniform(0.8, 1.6)
    pos = (dist * math.cos(a), dist * math.sin(a), rng.uniform(-1.5, 2.5))
    fl, fh, _, fu = make_island("Floater_%d" % i, R, R * 1.6, 100 + i, segs=18, rings_top=4, rings_bot=5, coll=C_FLOAT, location=pos)
    if R > 1.1:
        tr = bpy.data.objects.new("Floater_%d_Tree" % i, rng.choice(TREES))
        tr.location = (0.1, 0.0, fh(0.1, 0.0) - 0.05)
        tr.scale = (0.8, 0.8, 0.8)
        tr.parent = fl
        C_FLOAT.objects.link(tr)
    if i % 2 == 0:
        p = rng.choice(fu)
        cc = crystal_cluster("Crystal_Floater_%d" % i, p * 0.95, (p.x * 0.5, p.y * 0.5, -1), M["cyan"], 3, R * 0.55, coll=C_FLOAT)
        cc.parent = fl

# ----------------------------------------------------------------------------
# Preview rig (camera + sun + sky) for a Blender render; not exported
# ----------------------------------------------------------------------------
cam = bpy.data.objects.new("SI_Camera", bpy.data.cameras.new("SI_Camera"))
cam.data.lens = 32
cam.location = (15.5, -17.0, 8.5)
cam.rotation_euler = (math.radians(71), 0, math.radians(42))
C_RIG.objects.link(cam)
scn.camera = cam
sun = bpy.data.objects.new("SI_Sun", bpy.data.lights.new("SI_Sun", 'SUN'))
sun.data.energy = 3.5
sun.data.angle = math.radians(3)
sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(35))
C_RIG.objects.link(sun)
world = bpy.data.worlds.get("SI_World") or bpy.data.worlds.new("SI_World")
try:
    world.use_nodes = True
except Exception:
    pass
bg = next((nd for nd in world.node_tree.nodes if nd.type == 'BACKGROUND'), None)
if bg:
    bg.inputs[0].default_value = (*srgb("#9fd3ff"), 1)
    bg.inputs[1].default_value = 1.0
scn.world = world
scn.render.engine = 'BLENDER_EEVEE'
scn.render.resolution_x, scn.render.resolution_y = 1280, 720

# ----------------------------------------------------------------------------
# Export
# ----------------------------------------------------------------------------
win = bpy.context.window or bpy.context.window_manager.windows[0]
win.scene = scn
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
with bpy.context.temp_override(window=win, scene=scn):
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB, export_format='GLB', use_active_scene=True,
        export_cameras=False, export_lights=False, export_apply=True,
        export_animations=True, export_frame_range=False, export_yup=True,
    )
bpy.data.libraries.write(OUT_BLEND, {scn}, fake_user=True)

tris = sum(len(p.vertices) - 2 for ob in root.all_objects if ob.type == 'MESH' for p in ob.data.polygons)
result = {
    "objects": len(root.all_objects),
    "trees": idx,
    "approx_tris": tris,
    "glb_kb": round(os.path.getsize(OUT_GLB) / 1024, 1),
    "water_z": round(WATER_Z, 3),
}
