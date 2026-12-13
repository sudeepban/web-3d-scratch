"""Builds every Flock & Knock model and exports public/models/game.glb.

Run inside Blender 5.1+ through the Blender MCP (execute_blender_code):
    exec(compile(open(PATH).read(), PATH, "exec"), {"__file__": PATH})

Works in its own scene ("FlockKnock"). Sizes come from shared/arena.json so the art
matches the colliders. Game (x, z) maps to Blender (x, -z).
The Leader can change how many islets, pads, mushrooms and rocks there are, so those are
separate models at the origin and the game places the copies (pads and paths point along +x).
Roots: Arena, Islet, Pad, Path, Mushroom, Stone, Bird (+ parts), Hat0..Hat7 (one per player
colour), Crystal, Crown, Cloud. Also renders public/the-bird.png, the commentator.
"""
import bpy, json, math, os, random
from mathutils import Vector, Matrix, noise

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = json.load(open(os.path.join(REPO, "shared", "arena.json")))
OUT = os.path.join(REPO, "public", "models", "game.glb")
rng = random.Random(11)
TAU = math.tau

scn = bpy.data.scenes.get("FlockKnock") or bpy.data.scenes.new("FlockKnock")
for ob in list(scn.collection.all_objects):
    data = ob.data
    bpy.data.objects.remove(ob, do_unlink=True)
    if data and data.users == 0 and isinstance(data, bpy.types.Mesh):
        bpy.data.meshes.remove(data)

def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c]

def mat(name, col, rough=.8, emit=0):
    m = bpy.data.materials.get("FK_" + name) or bpy.data.materials.new("FK_" + name)
    if not m.node_tree:
        m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*lin(col), 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Emission Color"].default_value = (*lin(col), 1)
    b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = (*lin(col), 1)
    return m

M = {k: mat(k, *v) for k, v in {
    "Grass": ("#8fd45f",), "Grass2": ("#7cc653",), "Rim": ("#b6e66f",), "Dirt": ("#a8704a",), "Dirt2": ("#8a5a45",),
    "Rock": ("#8d86a8",), "Rock2": ("#6c6490",), "Stone": ("#b9b4c9",), "Path": ("#e8d6a0",),
    "Cap": ("#9a5cff", .5), "Spot": ("#fff6e8",), "Stem": ("#ffe9c9",),
    "Pad": ("#ffb52e", .5), "PadGlow": ("#fff2a0", .4, 1.2), "Vent": ("#4b3f72",), "VentGlow": ("#58f0ff", .3, 2.0),
    "Leaf": ("#3fae6a",), "Leaf2": ("#2f9a78",), "Wood": ("#8b5a3c",), "Pink": ("#ff9ccf",), "White": ("#ffffff",), "Yellow": ("#ffe04d",),
    "Body": ("#ffffff", .75), "Belly": ("#fff4e0", .8), "Beak": ("#ffa51f", .5), "EyeW": ("#ffffff", .25), "EyeB": ("#1c1a2e", .15), "Cheek": ("#ff9aa8", .8),
    "Crystal": ("#ffffff", .15, .25), "Gold": ("#ffc928", .25, .25), "Gem": ("#ff3d7f", .2, .5), "Cloud": ("#ffffff", 1),
    "HatRed": ("#ff3f58", .6), "HatBlue": ("#2f6bff", .6), "HatBrown": ("#8f5230",), "HatDark": ("#2b2745", .5), "HatNavy": ("#33257f", .6), "Steel": ("#c3cadd", .35), "Horn": ("#fff0cf", .6), "TBody": ("#25b6a8", .7),
}.items()}

class MB:
    def __init__(s): s.v, s.f, s.m, s.s, s.mats = [], [], [], [], []
    def add(s, geo, m, xf=Matrix(), smooth=False):
        v, f = geo
        if m not in s.mats: s.mats.append(m)
        o = len(s.v)
        s.v += [tuple(xf @ Vector(p)) for p in v]
        s.f += [tuple(i + o for i in q) for q in f]
        s.m += [s.mats.index(m)] * len(f); s.s += [smooth] * len(f)
        return s
    def build(s, name, parent=None, loc=(0, 0, 0)):
        me = bpy.data.meshes.new(name)
        me.from_pydata(s.v, [], s.f)
        for m in s.mats: me.materials.append(M[m])
        for p, i, sm in zip(me.polygons, s.m, s.s): p.material_index = i; p.use_smooth = sm
        me.update()
        ob = bpy.data.objects.new(name, me)
        scn.collection.objects.link(ob)
        ob.parent = parent; ob.location = loc
        return ob

def lathe(profile, n, wob=None):
    """Surface of revolution from bottom to top; radius 0 ends close to a point."""
    v, f, rows = [], [], []
    for j, (r, z) in enumerate(profile):
        if r == 0: rows.append([len(v)]); v.append((0, 0, z)); continue
        rows.append(list(range(len(v), len(v) + n)))
        for i in range(n):
            a = TAU * i / n; k = wob(a, j) if wob else 1
            v.append((r * k * math.cos(a), r * k * math.sin(a), z))
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            if len(a) == 1: f.append((a[0], b[j], b[i]))
            elif len(b) == 1: f.append((a[i], a[j], b[0]))
            else: f.append((a[i], a[j], b[j], b[i]))
    return v, f

def ball(rx, ry, rz, n=20, k=12):
    v, f = lathe([(0 if j in (0, k) else math.sin(math.pi * j / k), -math.cos(math.pi * j / k)) for j in range(k + 1)], n)
    return [(x * rx, y * ry, z * rz) for x, y, z in v], f

def disc(r, z, n): return [(r * math.cos(TAU * i / n), r * math.sin(TAU * i / n), z) for i in range(n)], [tuple(range(n))]
def blob(r, seed, amt=.2, n=9, k=6):
    v, f = ball(r, r, r, n, k)
    return [tuple(Vector(p) * (1 + amt * noise.noise(Vector(p) * 1.7 / r + Vector((seed, 0, 0))))) for p in v], f
T = lambda x=0, y=0, z=0: Matrix.Translation((x, y, z))
R = lambda deg, ax: Matrix.Rotation(math.radians(deg), 4, ax)

# ---------------------------------------------------------------- arena
ar = MB()
def island(ar, r, seed, main):
    n = 72 if main else 36
    wob = lambda a, j: 1 + (.10 + .03 * j) * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, seed + j * .6)))
    d = 8.5 if main else 5
    at = T()
    ar.add(disc(r - .55, 0, n), "Grass", at)
    ar.add(lathe([(r - .55, 0), (r + .02, 0)][::-1], n), "Rim", at)          # bright edge = readable danger line
    ar.add(lathe([(r - .1, -.45), (r + .02, 0)], n), "Grass2", at)
    for m, p in (("Dirt", [(r * .9, -1.3), (r - .1, -.45)]), ("Dirt2", [(r * .78, -2.1), (r * .9, -1.3)])):
        ar.add(lathe(p, n), m, at)
    ar.add(lathe([(0, -d), (r * .16, -d * .78), (r * .4, -d * .55), (r * .62, -d * .38), (r * .78, -2.1)], n // 2, None), "Rock", at)
    for i in range(14 if main else 6):                                         # chunky hanging rocks
        a, rr = rng.uniform(0, TAU), r * rng.uniform(.25, .72)
        h = d * rng.uniform(.28, .5) * (1.2 - rr / r)
        ar.add(lathe([(0, -h), (h * .32, 0)], 6), "Rock2" if i % 2 else "Rock", at @ T(rr * math.cos(a), rr * math.sin(a), -2.1 - (1 - rr / r) * d * .3))
MAIN, ISLET = A["platforms"][0]["r"], A["platforms"][1]["r"]
island(ar, MAIN, 0, True)
islet = MB(); island(islet, ISLET, 7.3, False)

# mown rings and paths, slightly above the grass
ring = lambda a, b, z, n=72: lathe([(b, z), (a, z)], n)
for a, b in ((3.2, 4.4), (7.1, 8.0)): ar.add(ring(a, b, .012), "Grass2")
path = MB()
for k in range(8):
    path.add(lathe([(.3, .02), (.26, .06), (0, .06)], 7), "Path", T(2.3 + k * .78, 0) @ R(rng.uniform(0, 90), "Z") @ Matrix.Diagonal((rng.uniform(.8, 1.2), 1, 1, 1)))
# geyser vent
ar.add(lathe([(1.75, 0), (1.45, .2), (1.0, .24), (.85, .05)], 14, lambda a, j: 1 + .05 * math.sin(a * 5 + j)), "Vent")
ar.add(disc(.95, .08, 14), "VentGlow")
shroom = MB()
shroom.add(lathe([(.55, 0), (.4, .3), (.42, .8)], 14), "Stem", smooth=True)
shroom.add(lathe([(.4, .72), (1.0, .7), (1.08, .85), (.95, 1.2), (.6, 1.48), (0, 1.58)], 20), "Cap", smooth=True)
for k in range(6):
    a = TAU * k / 6 + .3
    shroom.add(ball(.17, .17, .07, 10, 6), "Spot", R(math.degrees(a), "Z") @ T(.78, 0, 1.33) @ R(48, "Y"), True)
shroom.add(ball(.24, .24, .07, 12, 6), "Spot", T(0, 0, 1.56), True)
stone = MB().add(blob(.85, 8, .35), "Stone", T(0, 0, .3)).add(blob(.45, 12, .35), "Rock", T(.5, .4, .15))
pad = MB().add(lathe([(1.0, 0), (.98, .1), (.84, .12)], 20), "Pad").add(disc(.84, .1, 20), "Vent")
for s in (-.28, .12):                                                          # chevrons point where the pad throws you
    pad.add(([(s - .1, -.48, .13), (s + .12, -.48, .13), (s + .42, 0, .13), (s + .12, .48, .13), (s - .1, .48, .13), (s + .2, 0, .13)], [(0, 1, 2, 5), (5, 2, 3, 4)]), "PadGlow")
# flowers and tufts: flat, never mistaken for colliders
for mb, r, n, hole in ((ar, MAIN, 46, 1.9), (islet, ISLET, 10, 0)):
    for i in range(n):
        a, rr = rng.uniform(0, TAU), r * math.sqrt(rng.random()) * .93
        if rr < hole: continue
        at = T(rr * math.cos(a), rr * math.sin(a)) @ R(rng.uniform(0, 360), "Z")
        if i % 2:
            for k in range(3): mb.add(([(-.05, 0, 0), (.05, 0, 0), (.09 * (k - 1), .04, .26)], [(0, 1, 2)]), "Leaf", at @ R(k * 60, "Z"))
        else:
            c = rng.choice(["Pink", "White", "Yellow"])
            mb.add(ball(.1, .1, .05, 6, 4), c, at @ T(0, 0, .12))
# trees live on little decorative islands outside the play area
for i in range(9):
    a = TAU * i / 9 + .12; d = rng.uniform(29, 40); h = rng.uniform(-9, 1); r = rng.uniform(1.6, 3)
    at = T(d * math.cos(a), d * math.sin(a), h)
    ar.add(disc(r, 0, 14), "Grass", at); ar.add(lathe([(0, -r * 1.6), (r * .55, -r * .8), (r * .95, -.5)], 10), "Rock2", at); ar.add(lathe([(r * .95, -.5), (r, 0)], 14), "Dirt", at)
    for k in range(3):
        t = at @ T(rng.uniform(-.5, .5) * r, rng.uniform(-.5, .5) * r); s = rng.uniform(.8, 1.4)
        ar.add(lathe([(.16, 0), (.12, .8)], 6), "Wood", t @ Matrix.Scale(s, 4))
        for z, q in ((.6, .85), (1.2, .65), (1.8, .42)): ar.add(lathe([(0, z + .02), (q, z), (0, z + 1)], 8), "Leaf" if k % 2 else "Leaf2", t @ Matrix.Scale(s, 4))
ar.build("Arena")
for mb, nm in ((islet, "Islet"), (pad, "Pad"), (path, "Path"), (shroom, "Mushroom"), (stone, "Stone")): mb.build(nm)

# ---------------------------------------------------------------- bird (faces -Y = game +z), feet at z=0
bird = bpy.data.objects.new("Bird", None); scn.collection.objects.link(bird)
body = MB()
body.add(lathe([(0, 0), (.34, .03), (.56, .2), (.64, .45), (.58, .75), (.44, 1.0), (.24, 1.15), (0, 1.2)], 24), "Body", smooth=True)
body.add(ball(.46, .22, .42, 18, 10), "Belly", T(0, -.46, .43), True)
for s in (-1, 1): body.add(ball(.09, .04, .06, 10, 6), "Cheek", T(s * .37, -.44, .70) @ R(s * 38, "Z"), True)
body.add(lathe([(.17, 0), (.12, .1), (0, .27)], 10), "Beak", T(0, -.5, .74) @ R(90, "X") @ Matrix.Diagonal((1, .75, 1, 1)), True)
for k in (-1, 0, 1): body.add(ball(.1, .24, .05, 8, 6), "Body", T(k * .12, .66, .36) @ R(k * -18, "Z") @ R(-28, "X"), True)
body_ob = body.build("BirdBody", bird)
crest = MB()                                                                  # head feathers, hidden under a hat
for k, (dx, h, t) in enumerate(((-.1, .28, -28), (0, .38, 0), (.1, .28, 28))):
    crest.add(ball(.07, .05, h / 2, 8, 6), "Body", T(dx, .04, 1.14) @ R(t, "Y") @ T(0, 0, h / 2 - .03), True)
crest.build("BirdCrest", body_ob)
eyes = MB()
for s in (-1, 1):
    eyes.add(ball(.15, .08, .18, 14, 10), "EyeW", T(s * .2, -.46, .88) @ R(s * 18, "Z"), True)
    eyes.add(ball(.085, .05, .11, 12, 8), "EyeB", T(s * .185, -.525, .88) @ R(s * 18, "Z"), True)
    eyes.add(ball(.03, .02, .035, 8, 6), "EyeW", T(s * .16, -.57, .925), True)
eyes.build("BirdEyes", body_ob)
for s, nm in ((-1, "R"), (1, "L")):
    MB().add(ball(.09, .24, .32, 12, 8), "Body", T(s * .05, 0, -.26), True).build("BirdWing" + nm, body_ob, (s * .57, .02, .72))
    MB().add(ball(.13, .2, .06, 10, 6), "Beak", T(0, -.08, .05), True).build("BirdFoot" + nm, bird, (s * .22, -.05, 0))

# ---------------------------------------------------------------- hats: a silhouette per player, so nobody relies on colour
# Origin is inside the head (bird z = 1.0, head radius .44).
brim = lambda a, b, z: lathe([(a, z - .02), (b, z), (b, z + .05), (a, z + .07)], 24)
dome = [(.47, 0), (.46, .14), (.36, .3), (.17, .39), (0, .4)]
h0 = MB().add(lathe(dome, 20), "HatBlue", smooth=True).add(lathe([(.47, 0), (.5, .03), (.5, .1), (.46, .13)], 20), "HatRed").add(lathe([(.035, .38), (.035, .58), (0, .6)], 8), "Steel").build("Hat0")
pr = MB()
for s in (-1, 1): pr.add(ball(.2, .075, .025, 10, 6), "HatRed", T(s * .2, 0, 0) @ R(s * 14, "X"), True)
pr.build("Propeller", h0, (0, 0, .57))
MB().add(brim(.3, .82, .06), "HatBrown").add(lathe([(.45, .06), (.42, .4), (.32, .5), (.16, .42), (0, .41)], 18), "HatBrown", smooth=True).add(lathe([(.465, .1), (.45, .2)], 18), "Gold").build("Hat1")
ph = MB()
for k in range(5): ph.add(lathe([(.42 * (1 - k / 5), .02 + k * .17), (.42 * (1 - (k + 1) / 5), .02 + (k + 1) * .17)], 18), "HatRed" if k % 2 else "Yellow")
ph.add(ball(.12, .12, .12, 10, 8), "White", T(0, 0, .9), True).build("Hat2")
fl = MB().add(lathe([(.035, .1), (.03, .4)], 6), "Leaf")
for k in range(7): fl.add(ball(.16, .11, .05, 10, 6), "White", T(0, -.05, .48) @ R(62, "X") @ R(360 / 7 * k, "Z") @ T(.21, 0, 0), True)
fl.add(ball(.14, .14, .09, 12, 8), "Yellow", T(0, -.07, .5) @ R(62, "X"), True).build("Hat3")
bw = MB().add(ball(.12, .11, .12, 12, 8), "HatRed", T(0, 0, .27), True)
for s in (-1, 1): bw.add(lathe([(.06, 0), (.2, .22), (.27, .4), (.16, .46), (0, .42)], 14), "HatRed", T(s * .04, 0, .27) @ R(s * 78, "Y") @ Matrix.Diagonal((1, .6, 1, 1)), True)
bw.build("Hat4")
vk = MB().add(lathe(dome, 20), "Steel", smooth=True).add(lathe([(.47, 0), (.51, .03), (.51, .11), (.46, .14)], 20), "Gold")
for s in (-1, 1):
    vk.add(lathe([(.12, 0), (.1, .22)], 10), "Horn", T(s * .42, 0, .17) @ R(s * 68, "Y"), True)
    vk.add(lathe([(.1, 0), (.06, .2), (0, .38)], 10), "Horn", T(s * .62, 0, .25) @ R(s * 14, "Y"), True)
vk.build("Hat5")
wz = MB().add(brim(.3, .74, .05), "HatNavy").add(lathe([(.44, .05), (.3, .42), (.19, .7)], 18), "HatNavy", smooth=True).add(lathe([(.455, .08), (.41, .2)], 18), "Gold")
wz.add(lathe([(.19, 0), (.1, .2), (0, .36)], 14), "HatNavy", T(0, 0, .69) @ R(28, "Y"), True)
for a, z, q in ((250, .34, .07), (300, .5, .055), (210, .52, .05)):
    d = .34 - (z - .34) * .4
    wz.add(ball(q, q * .4, q, 4, 4), "Yellow", T(d * math.cos(math.radians(a)), d * math.sin(math.radians(a)), z) @ R(a + 90, "Z"))
wz.build("Hat6")
MB().add(brim(.3, .7, .05), "HatDark").add(lathe([(.42, .05), (.38, .35), (.44, .68), (0, .7)], 22), "HatDark").add(lathe([(.435, .08), (.4, .22)], 22), "HatRed").build("Hat7")

# ---------------------------------------------------------------- pickups, crown, cloud
MB().add(lathe([(0, 0), (.3, .34), (.3, .56), (0, .95)], 6), "Crystal").build("Crystal")
cr = MB().add(lathe([(.3, 0), (.34, .2)], 20), "Gold").add(lathe([(.34, .2), (.28, .2), (.25, 0), (.3, 0)], 20), "Gold")
for i in range(5):
    at = R(72 * i, "Z") @ T(.31, 0, .18)
    cr.add(lathe([(.12, 0), (0, .28)], 4), "Gold", at); cr.add(ball(.055, .055, .055, 8, 6), "Gem", at @ T(0, 0, .3), True)
cr.build("Crown")
cl = MB()
for x, y, z, r in ((0, 0, 0, 1.3), (1.4, .2, -.2, 1), (-1.4, -.1, -.15, 1.05), (.6, .6, .5, .9), (-.6, -.4, .45, .85), (2.3, 0, -.4, .6), (-2.3, .1, -.4, .65)):
    cl.add(ball(r, r * .85, r * .7, 14, 8), "Cloud", T(x, y, z), True)
cl.build("Cloud")

win = bpy.context.window or bpy.context.window_manager.windows[0]
prev = win.scene
win.scene = scn
try:
    with bpy.context.temp_override(window=win, scene=scn):
        bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_active_scene=True, export_cameras=False, export_lights=False, export_animations=False, export_yup=True)
finally:
    win.scene = prev

# ---------------------------------------------------------------- The Bird: the commentator's portrait, in a scene of its own
def render_the_bird():
    global scn
    main_scn = scn
    scn = bpy.data.scenes.new("FK_TheBird")
    made = []
    try:
        root = bpy.data.objects.new("TB", None); scn.collection.objects.link(root)
        b = MB()
        prof = [(0, 0), (.34, .03), (.56, .2), (.64, .45), (.58, .75), (.44, 1.0), (.24, 1.15), (0, 1.2)]
        b.add(lathe(prof, 48), "TBody", smooth=True)
        b.add(ball(.46, .22, .42, 28, 16), "Belly", T(0, -.46, .43), True)
        for s in (-1, 1):
            b.add(ball(.1, .04, .065, 14, 8), "Cheek", T(s * .38, -.43, .68) @ R(s * 38, "Z"), True)
            b.add(ball(.17, .09, .2, 24, 16), "EyeW", T(s * .2, -.45, .89) @ R(s * 18, "Z"), True)
            b.add(ball(.09, .05, .115, 20, 12), "EyeB", T(s * .17, -.535, .9) @ R(s * 18, "Z"), True)
            b.add(ball(.032, .02, .037, 10, 8), "EyeW", T(s * .14, -.585, .95), True)
            b.add(ball(.15, .035, .035, 12, 8), "HatDark", T(s * .22, -.47, 1.14) @ R(s * 12, "Y"), True)      # eager eyebrows
            b.add(ball(.09, .24, .34, 16, 10), "TBody", T(s * .62, -.08, .45) @ R(s * -24, "Y"), True)
            b.add(lathe([(0, -.08), (.17, -.07), (.2, 0), (.17, .07), (0, .08)], 28), "HatDark", T(s * .52, -.02, .88) @ R(90, "Y"), True)  # headphones
            b.add(lathe([(.11, 0), (.09, .03), (0, .035)], 24), "HatRed", T(s * .6, -.02, .88) @ R(s * 90, "Y"), True)
        b.add(lathe([(.2, 0), (.15, .1), (0, .34)], 20), "Beak", T(0, -.48, .74) @ R(84, "X") @ Matrix.Diagonal((1, .55, 1, 1)), True)
        b.add(lathe([(.16, 0), (.12, .08), (0, .24)], 20), "Beak", T(0, -.48, .63) @ R(122, "X") @ Matrix.Diagonal((1, .45, 1, 1)), True)   # beak open: talking
        for k in range(17):                                                    # headband, then microphone boom
            a = math.pi * k / 16
            b.add(ball(.06, .075, .06, 12, 8), "HatDark", T(.54 * math.cos(a), -.02, .9 + .46 * math.sin(a)), True)
        for k in range(12):
            t = k / 11
            b.add(ball(.026, .026, .026, 8, 6), "Steel", T(.54 - .3 * t * t, -.1 - .72 * math.sin(t * 1.35), .82 - .3 * t), True)
        b.add(ball(.085, .085, .085, 16, 10), "HatRed", T(.24, -.84, .51), True)
        for s in (-1, 1): b.add(lathe([(.04, 0), (.14, .2), (0, .24)], 14), "HatRed", T(0, -.63, .33) @ R(s * 82, "Y") @ Matrix.Diagonal((1, .45, 1, 1)), True)   # bow tie
        b.add(ball(.06, .05, .06, 12, 8), "Gold", T(0, -.66, .33), True)
        b.build("TBMesh", root)
        root.rotation_euler = (0, math.radians(-6), math.radians(16))
        cam = bpy.data.objects.new("TBCam", bpy.data.cameras.new("TBCam")); scn.collection.objects.link(cam); made.append(cam.data)
        cam.data.lens = 108; cam.location = (0, -5.4, 1.25)
        cam.rotation_euler = (Vector((0, 0, .7)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        for loc, e, size, col in (((-2.5, -3.5, 4), 330, 2.5, (1, .95, .86)), ((3, -2.5, 1.5), 110, 2.5, (.75, .85, 1)), ((0, 3, 3), 260, 2, (1, 1, 1))):
            li = bpy.data.objects.new("TBLight", bpy.data.lights.new("TBLight", "AREA")); scn.collection.objects.link(li); made.append(li.data)
            li.data.energy, li.data.size, li.data.color = e, size, col; li.location = loc
            li.rotation_euler = (Vector((0, 0, .7)) - li.location).to_track_quat("-Z", "Y").to_euler()
        scn.render.engine = "CYCLES"; scn.cycles.samples = 64; scn.cycles.use_denoising = True
        scn.view_settings.view_transform = "Standard"
        scn.render.film_transparent = True
        scn.render.resolution_x = scn.render.resolution_y = 320; scn.render.resolution_percentage = 100
        scn.render.image_settings.file_format = "PNG"; scn.render.image_settings.color_mode = "RGBA"
        scn.camera = cam
        scn.render.filepath = os.path.join(REPO, "public", "the-bird.png")
        win.scene = scn
        with bpy.context.temp_override(window=win, scene=scn): bpy.ops.render.render(write_still=True)
    finally:
        win.scene = prev
        for ob in list(scn.collection.all_objects):
            if ob.type == "MESH": made.append(ob.data)
            bpy.data.objects.remove(ob, do_unlink=True)
        for d in made: bpy.data.batch_remove([d])
        bpy.data.scenes.remove(scn)
        scn = main_scn
render_the_bird()
result = {"kb": round(os.path.getsize(OUT) / 1024), "tris": {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scn.objects if o.type == "MESH"}}
