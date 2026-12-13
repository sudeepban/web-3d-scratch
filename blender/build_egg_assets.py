"""Builds every Egg Run model and exports public/models/egg.glb.

Run inside Blender 5.1+ through the Blender MCP (execute_blender_code), like build_game_assets.py:
    exec(compile(open(PATH, encoding="utf-8").read(), PATH, "exec"), {"__file__": PATH})

Works in its own scene ("EggRun") and borrows the helpers at the top of build_game_assets.py. The birds,
hats, pads, mushrooms, rocks and clouds come from game.glb; this file has everything that is new.
Each model is one mesh coloured by its vertices, so a whole crowd of enemies costs one draw call each.
Models stand on z = 0 and look along -y, which is +z in the game. Moving parts are children whose origin is
the joint: CrowWL/CrowWR, HedgehogSpikes, StormclawWL/WR, BaronArmL/R ...
"""
import bpy, math, os
from mathutils import Vector, Matrix, noise

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_base = open(os.path.join(REPO, "blender", "build_game_assets.py"), encoding="utf-8").read().split("# ---------------------------------------------------------------- arena")[0]
exec(compile(_base.replace('"FlockKnock"', '"EggRun"'), "helpers", "exec"))
OUT = os.path.join(REPO, "public", "models", "egg.glb")

paint = bpy.data.materials.get("EG_Paint") or bpy.data.materials.new("EG_Paint")
if not paint.node_tree: paint.use_nodes = True
nt = paint.node_tree
bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"); bsdf.inputs["Roughness"].default_value = .75
attr = next((n for n in nt.nodes if n.type == "VERTEX_COLOR"), None) or nt.nodes.new("ShaderNodeVertexColor")
attr.layer_name = "Color"; nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])

class P:
    """Collects painted shapes into one mesh. Colours are hex strings."""
    def __init__(s): s.v, s.f, s.c, s.s = [], [], [], []
    def add(s, geo, col, xf=Matrix(), smooth=True):
        v, f = geo; o = len(s.v)
        s.v += [tuple(xf @ Vector(p)) for p in v]; s.c += [(*lin(col), 1)] * len(v)
        flip = xf.determinant() < 0
        s.f += [tuple(i + o for i in (reversed(q) if flip else q)) for q in f]; s.s += [smooth] * len(f)
        return s
    def both(s, geo, col, xf, smooth=True):
        """The same shape on the left and the right."""
        s.add(geo, col, xf, smooth); return s.add(geo, col, Matrix.Diagonal((-1, 1, 1, 1)) @ xf, smooth)
    def build(s, name, parent=None, loc=(0, 0, 0)):
        me = bpy.data.meshes.new(name); me.from_pydata(s.v, [], s.f)
        at = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        for d, c in zip(at.data, s.c): d.color = c
        me.color_attributes.active_color = at; me.color_attributes.render_color_index = 0
        me.materials.append(paint)
        for p, sm in zip(me.polygons, s.s): p.use_smooth = sm
        me.update()
        ob = bpy.data.objects.new(name, me); scn.collection.objects.link(ob); ob.parent = parent; ob.location = loc
        return ob

S = lambda x, y=None, z=None: Matrix.Diagonal((x, y if y is not None else x, z if z is not None else x, 1))
cone = lambda r, h, n=10: lathe([(r, 0), (0, h)], n)
rod = lambda r, h, n=8: lathe([(0, 0), (r, .001), (r, h), (0, h + .001)], n)
INK = "#1c1a2e"
def eyes(p, x, y, z, r=.13, look=.6, lid=None):
    """Big cartoon eyes; `lid` gives an angry slanted eyelid in that colour."""
    p.both(ball(r, r * .7, r * 1.15, 14, 8), "#ffffff", T(x, y, z)); p.both(ball(r * .55, r * .4, r * .65, 10, 6), INK, T(x * .9, y - r * look, z))
    p.both(ball(r * .18, r * .15, r * .2, 6, 4), "#ffffff", T(x * .9 + r * .2, y - r * (look + .38), z + r * .28))
    if lid: p.both(ball(r * 1.1, r * .8, r * .55, 12, 6), lid, T(x, y - .015, z + r * .85) @ R(-24, "Y"))

# ---------------------------------------------------------------- the egg
EGG_R, EGG_H = .72, 1.85
def egg_r(t):
    """Radius at height fraction t: rounder below, pointed above."""
    a = math.acos(max(-1, min(1, 1 - 2 * t))); return EGG_R * math.sin(a) * (1.04 - .2 * t ** 1.5 + .06 * (1 - t))
prof = lambda n, k=1: [((egg_r(i / n) * k) if 0 < i < n else 0, EGG_H * i / n) for i in range(n + 1)]
egg = P(); egg.add(lathe(prof(18), 28), "#ffffff"); egg = egg.build("Egg")
spots = P()
def on_egg(a, t, lift=.012):
    r = egg_r(t) + lift; return Vector((math.cos(a) * r, math.sin(a) * r, EGG_H * t))
for i in range(15):
    a, t, size = i * 2.4, .16 + ((i * 7) % 15) / 15 * .68, .07 + (i % 4) * .025
    v = [on_egg(a, t)] + [on_egg(a + math.cos(TAU * k / 10) * size / max(.2, egg_r(t)), t + math.sin(TAU * k / 10) * size / EGG_H) for k in range(10)]
    spots.add(([tuple(p) for p in v], [(0, k + 1, (k + 1) % 10 + 1) for k in range(10)]), "#e9b98a")
spots.build("EggSpots", egg)
for c in range(3):                                                     # three stages of cracks, each a jagged ribbon
    p = P()
    for s in range(2 + c):
        a0, t, pts = c * 2.1 + s * 1.7, .5 + .13 * math.sin(c * 3 + s * 2), []
        for k in range(9): pts.append((a0 + k * .19, t + (.055 if k % 2 else -.05) * (1 + .3 * math.sin(k * 2.3 + s))))
        w = [.004, .02, .016, .024, .018, .022, .015, .012, .003]
        v = [tuple(on_egg(a, b + d * q, .016)) for (a, b), q in zip(pts, w) for d in (-1, 1)]
        p.add((v, [(2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) for k in range(8)]), "#4a3326", smooth=False)
    p.build(f"EggCrack{c + 1}", egg)

# ---------------------------------------------------------------- the world
isle = P()
def wob(a, j): return 1 + .05 * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, 3 + j * .6))) * (1 if j < 9 else 0)
N = 48
isle.add(disc(5.5, 0, N), "#8fd45f", smooth=False); isle.add(lathe([(6.02, 0), (5.5, 0)], N), "#c2ee7c", smooth=False)
isle.add(lathe([(5.92, -.45), (6.02, 0)], N), "#7cc653", smooth=False); isle.add(lathe([(5.4, -1.3), (5.92, -.45)], N), "#a8704a", smooth=False)
isle.add(lathe([(4.7, -2.1), (5.4, -1.3)], N), "#8a5a45", smooth=False); isle.add(lathe([(0, -6), (.9, -4.9), (2.4, -3.8), (3.7, -2.9), (4.7, -2.1)], 22), "#8d86a8", smooth=False)
isle.add(lathe([(3.6, .012), (2.9, .012)], N), "#7cc653", smooth=False)
for i in range(7): a = i * .9 + .3; isle.add(lathe([(0, -2.2 - i % 3 * .5), (.7, 0)], 6), "#6c6490" if i % 2 else "#8d86a8", T(3.1 * math.cos(a), 3.1 * math.sin(a), -2.3), False)
isle.build("Isle")                                                     # radius 6; the game stretches it sideways
plank = P()                                                            # one metre of bridge along +x, 2.6 wide
for k in range(2): plank.add(([(x, y, z) for x in (-.22, .22) for y in (-1.3, 1.3) for z in (-.14, 0)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3), (0, 2, 6, 4)]), ("#c08a55", "#a87242")[k], T(.25 + k * .5, 0, .02 + k * .012) @ R(1.5 - k * 3, "Z"), False)
for y in (-1.3, 1.3): plank.add(rod(.07, .62, 7), "#8b5a3c", T(0, y)); plank.add(rod(.035, 1.02, 6), "#f1dfb4", T(0, y, .55) @ R(90, "Y"))
plank.build("Plank")
tree = P()
tree.add(lathe([(.3, 0), (.2, .5), (.16, 1.2), (0, 1.3)], 8), "#8b5a3c", smooth=False)
for z, r, c in ((1.0, .95, "#2f9a78"), (1.65, .75, "#3fae6a"), (2.25, .5, "#5cc97c")): tree.add(lathe([(0, 0), (r, .1), (r * .55, .55), (0, 1.0)], 9), c, T(0, 0, z) @ R(z * 60, "Z"), False)
tree.build("Tree")
# one landmark for every other world, all about as wide as the tree
p = P()                                                                # Windy dunes
p.add(lathe([(.34, 0), (.4, .5), (.38, 1.5), (.26, 2.0), (0, 2.12)], 10), "#3f9c5f", smooth=True)
for s, z, h in ((1, .95, .75), (-1, 1.25, .55)): p.add(rod(.16, .5, 8), "#3f9c5f", T(s * .52, 0, z) @ R(90, "Y")); p.add(ball(.18, .18, .18, 9, 7), "#3f9c5f", T(s * .76, 0, z)); p.add(lathe([(.18, 0), (.18, h), (0, h + .14)], 9), "#4fb56f", T(s * .76, 0, z))
for k in range(16): a = k * 2.4; p.add(cone(.03, .16, 4), "#fff3c4", T(.39 * math.cos(a), .39 * math.sin(a), .3 + k * .1) @ R(90, "Y") @ R(-math.degrees(a), "X"), False)
for k in range(5): p.add(ball(.13, .13, .07, 8, 5), "#ff5f9e", T(.13 * math.cos(k * 1.26), .13 * math.sin(k * 1.26), 2.13))
p.add(ball(.08, .08, .08, 7, 5), "#ffd02e", T(0, 0, 2.18)); p.build("Cactus")
p = P()                                                                # Frozen peaks
p.add(lathe([(.28, 0), (.18, .6), (.14, 1.2), (0, 1.3)], 8), "#6b5568", smooth=False)
for z, r, c in ((.9, 1.0, "#3d7f9a"), (1.6, .8, "#4b93ab"), (2.25, .55, "#63aabf")): p.add(lathe([(0, 0), (r, .08), (r * .5, .55), (0, 1.0)], 9), c, T(0, 0, z) @ R(z * 60, "Z"), False); p.add(lathe([(r * .8, .3), (r * .5, .62), (0, 1.07)], 9), "#ffffff", T(0, 0, z + .02) @ R(z * 60, "Z"), False)
p.build("SnowPine")
p = P()                                                                # Glowing night
for x, y, h, r, c in ((0, 0, 1.7, .8, "#4de0ff"), (.62, -.2, .85, .42, "#b98cff"), (-.5, -.35, .6, .34, "#7dffb3")):
    p.add(lathe([(.2 * r + .06, 0), (.13 * r + .04, h * .6), (.16 * r + .04, h)], 9), "#f1e6ff", T(x, y), True); p.add(lathe([(0, r * .75), (r * .6, r * .55), (r, 0), (r * .5, .05), (0, .02)][::-1], 14), c, T(x, y, h), True)
    for k in range(5): a = k * 1.256; p.add(ball(.11 * r, .11 * r, .05, 7, 5), "#ffffff", T(x + r * .58 * math.cos(a), y + r * .58 * math.sin(a), h + r * .52))
p.build("GlowShroom")
p = P()                                                                # Fire mountains
p.add(lathe([(.36, 0), (.24, .5), (.2, 1.3), (.1, 2.1), (0, 2.2)], 7), "#3b2f3d", smooth=False)
for a, z, t, l in ((20, 1.0, 55, 1.1), (150, 1.35, 48, .95), (265, 1.65, 40, .8)): p.add(cone(.12, l, 6), "#4a3b4a", T(0, 0, z) @ R(a, "Z") @ R(t, "Y"), False)
for k in range(7): a = k * 2.1; p.add(ball(.07, .07, .13, 6, 5), ("#ff8a1f", "#ffd02e")[k % 2], T(.27 * math.cos(a), .27 * math.sin(a), .2 + k * .18))
p.build("Charred")
p = P()                                                                # Storm crown
for x, y, r, h, tx, ty, c in ((0, 0, .36, 2.5, 4, 3, "#9c7bff"), (.42, .1, .24, 1.6, 20, 0, "#c3adff"), (-.4, .12, .26, 1.4, -20, 6, "#7f9dff"), (.05, -.42, .2, 1.0, 5, 24, "#e6dcff")): p.add(lathe([(r * .8, 0), (r, h * .7), (0, h)], 6), c, T(x, y) @ R(tx, "Y") @ R(ty, "X"), False)
p.build("SkyCrystal")
nest = P()
for i in range(46):
    a, r = i * 2.399, 1.55 + .32 * math.sin(i * 1.7); h = .12 + .34 * ((i * 5) % 9) / 9
    nest.add(rod(.055, 1.35, 5), ("#a9713f", "#c48a4d", "#8b5a3c", "#dba860")[i % 4], T(r * math.cos(a), r * math.sin(a), h) @ R(math.degrees(a) + 78 + i % 5 * 6, "Z") @ R(84 + i % 4 * 5, "Y") @ T(0, 0, -.67), False)
nest.add(lathe([(0, .07), (1.2, .14), (1.7, .1)][::-1], 22), "#f3d58b", smooth=False)
nest.build("Nest")
spring = P()
spring.add(disc(2.1, .07, 28), "#6fe3e0", smooth=False); spring.add(disc(1.3, .085, 24), "#a9f4ef", smooth=False)
for i in range(13): a = TAU * i / 13; spring.add(blob(.46 + .1 * (i % 3), i), ("#b9b4c9", "#8d86a8")[i % 2], T(2.25 * math.cos(a), 2.25 * math.sin(a), .1), False)
spring.build("Spring")
stall = P()
box = lambda x, y, z: ([(a, b, c) for a in (-x, x) for b in (-y, y) for c in (0, z)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3), (0, 2, 6, 4)])
stall.add(box(1.7, .55, .95), "#b97b48", smooth=False); stall.add(box(1.85, .7, .1), "#e8b877", T(0, 0, .95), False)
for x in (-1.7, 1.7): stall.add(rod(.07, 2.5, 7), "#8b5a3c", T(x, .45)); stall.add(rod(.07, 2.2, 7), "#8b5a3c", T(x, -.6))
for i in range(8): stall.add(([(0, -.95, 2.15), (.5, -.95, 2.15), (.5, .75, 2.75), (0, .75, 2.75), (0, -1.0, 1.9), (.5, -1.0, 1.9)], [(0, 1, 2, 3), (4, 5, 1, 0)]), ("#ff4f7b", "#ffffff")[i % 2], T(-2 + i * .5), False)
for i, c in enumerate(("#ff8a1f", "#7cc653", "#ffd02e", "#7a3df0", "#3fa7ff")): stall.add(ball(.19, .19, .21, 10, 7), c, T(-1.3 + i * .65, -.15, 1.22))
stall.build("Stall")
seed = P(); seed.add(ball(.2, .12, .3, 10, 8), "#ffd02e"); seed.add(ball(.09, .125, .2, 8, 6), "#fff2a0", T(0, 0, .02)); seed.build("Seed")
berry = P(); berry.add(ball(.26, .26, .25, 14, 10), "#5b5bff"); berry.add(ball(.07, .05, .07, 8, 6), "#b9c2ff", T(-.1, -.2, .1)); berry.both(ball(.17, .08, .04, 8, 6), "#4fc46a", T(.13, 0, .27) @ R(-20, "Y")); berry.build("Berry")
bomb = P(); bomb.add(ball(.36, .36, .36, 14, 10), "#2b2745"); bomb.add(rod(.1, .14), "#6c6490", T(0, 0, .3)); bomb.add(ball(.09, .09, .12, 8, 6), "#ffb52e", T(0, 0, .52)); bomb.build("Bomb")
feather = P(); feather.add(ball(.13, .03, .62, 10, 8), "#ffffff"); feather.add(rod(.025, 1.45, 5), "#ffc928", T(0, 0, -.82)); feather.build("Feather")

# ---------------------------------------------------------------- enemies
p = P()                                                                # Nibbler
p.add(ball(.4, .52, .38, 16, 10), "#9aa2b8", T(0, .05, .4)); p.add(ball(.27, .33, .25, 14, 9), "#b6bdd0", T(0, -.42, .48)); p.add(ball(.07, .07, .06, 8, 6), "#ff7d9c", T(0, -.75, .5))
p.both(ball(.2, .06, .2, 12, 8), "#9aa2b8", T(.22, -.3, .78)); p.both(ball(.13, .05, .13, 10, 6), "#ffb3c5", T(.22, -.345, .78)); eyes(p, .12, -.62, .6, .09)
p.add(box(.07, .02, .12), "#ffffff", T(0, -.7, .33), False); p.both(ball(.11, .17, .07, 8, 6), "#ffb3c5", T(.2, -.12, .06)); p.both(ball(.12, .2, .07, 8, 6), "#ffb3c5", T(.24, .3, .06))
for k in range(7): p.add(ball(.06 - k * .005, .1, .06 - k * .005, 7, 5), "#ffb3c5", T(math.sin(k * .8) * .1, .55 + k * .12, .3 + k * .05))
p.build("Nibbler")

p = P()                                                                # Spiker
p.add(ball(.62, .72, .5, 18, 11), "#8a5f45", T(0, .08, .5)); p.add(ball(.42, .4, .36, 16, 10), "#f0cfa0", T(0, -.45, .46)); p.add(ball(.1, .1, .09, 8, 6), INK, T(0, -.88, .48))
eyes(p, .19, -.74, .64, .11, lid="#8a5f45"); p.both(ball(.13, .2, .08, 8, 6), "#d9a877", T(.35, -.35, .07)); p.both(ball(.13, .2, .08, 8, 6), "#d9a877", T(.35, .4, .07))
hog = p.build("Hedgehog"); p = P()
for i in range(44):
    z = .04 + .93 * (i + .5) / 44; a = i * 2.399; q = math.sqrt(max(0, 1 - z * z)); d = Vector((q * math.cos(a), q * math.sin(a), z))
    if d.y < -.55: continue
    p.add(cone(.1, .52, 6), ("#f6e3c0", "#d8b98c")[i % 2], T(d.x * .56, .08 + d.y * .66, d.z * .45) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4(), False)
p.build("HedgehogSpikes", hog, (0, 0, .42))

p = P()                                                                # Swooper
p.add(ball(.36, .5, .36, 16, 10), "#3a3560", T(0, 0, .5)); p.add(ball(.28, .28, .27, 14, 9), "#4a447a", T(0, -.42, .72)); p.add(cone(.12, .42, 8), "#ffb52e", T(0, -.64, .68) @ R(100, "X"))
eyes(p, .13, -.62, .82, .1, lid="#3a3560"); p.add(ball(.2, .34, .05, 10, 6), "#2b2745", T(0, .62, .5) @ R(-12, "X"))
for k in (-1, 0, 1): p.add(cone(.06, .26, 6), "#2b2745", T(k * .08, -.38, .95) @ R(-k * 22, "Y"))
crow = p.build("Crow")
def wing(col, tip, size, n=4):
    w = P()
    for k in range(n): w.add(ball(size * (.62 - k * .07), size * .2, size * .05, 12, 6), (col, tip)[k % 2], T(size * (.5 - k * .03), size * (-.2 + k * .2), -k * .012) @ R(-k * 13, "Z"))
    return w
def wings(name, par, at, col, tip, size, n=4):
    wing(col, tip, size, n).build(name + "WL", par, at)
    w = wing(col, tip, size, n); w.v = [(-x, y, z) for x, y, z in w.v]; w.f = [tuple(reversed(f)) for f in w.f]; w.build(name + "WR", par, (-at[0], at[1], at[2]))
wings("Crow", crow, (.22, 0, .62), "#3a3560", "#2b2745", .85)

p = P()                                                                # Spitter
p.add(ball(.62, .55, .42, 18, 11), "#57c25a", T(0, .05, .4)); p.add(ball(.5, .44, .26, 16, 9), "#d8f0a8", T(0, -.12, .28)); p.both(ball(.2, .2, .2, 12, 8), "#57c25a", T(.28, -.22, .78)); eyes(p, .28, -.36, .82, .13, .5)
p.add(ball(.42, .1, .035, 14, 6), "#2f7d3c", T(0, -.5, .44)); p.both(ball(.2, .34, .18, 10, 7), "#45a84c", T(.52, .22, .2)); p.both(ball(.16, .2, .05, 8, 5), "#45a84c", T(.4, -.42, .05))
for i in range(5): p.add(ball(.09, .09, .05, 8, 5), "#3a9a48", T(math.sin(i * 2.2) * .3, .15 + math.cos(i * 2.2) * .25, .75))
p.build("Frog")

def raccoon(p, k=1.0, coat="#8b8fa8", boss=False):
    X = S(k)
    p.add(ball(.46, .42, .5, 16, 11), coat, X @ T(0, .04, .55)); p.add(ball(.32, .2, .36, 14, 9), "#d9dbe8", X @ T(0, -.27, .5)); p.add(ball(.42, .36, .34, 16, 10), coat, X @ T(0, -.1, 1.15))
    p.add(ball(.44, .2, .13, 16, 8), INK, X @ T(0, -.33, 1.2)); p.add(ball(.17, .2, .14, 12, 8), "#eceef7", X @ T(0, -.42, 1.04)); p.add(ball(.07, .06, .05, 8, 6), INK, X @ T(0, -.62, 1.09))
    p.both(cone(.15, .28, 8), coat, X @ T(.26, -.05, 1.38) @ R(18, "Y")); p.both(ball(.14, .2, .08, 8, 6), INK, X @ T(.22, -.1, .06))
    for i in range(6): p.add(ball(.2 - i * .012, .14, .2 - i * .012, 10, 7), (coat, "#3a3752")[i % 2], X @ T(0, .46 + i * .16, .42 + i * .1))
    q = P(); eyes(q, .16, -.5, 1.22, .105, lid=None if boss else INK); o = len(p.v)
    p.v += [tuple(X @ Vector(v)) for v in q.v]; p.c += q.c; p.f += [tuple(i + o for i in f) for f in q.f]; p.s += q.s
p = P(); raccoon(p); p.both(ball(.12, .26, .12, 8, 6), "#6f7390", T(.42, -.28, .68)); p.build("Bandit")

p = P()                                                                # Ram
p.add(ball(.66, .85, .6, 14, 9), "#fff4e0", T(0, .12, .85))
for i in range(26): a, t = i * 2.4, (i % 5) / 5 * 1.5 - .2; p.add(blob(.26, i, .25, 8, 5), ("#fff4e0", "#f0dfc4")[i % 2], T(math.cos(a) * .52 * math.cos(t * .6), .12 + math.sin(a) * .72 * math.cos(t * .6), .95 + t * .33), False)
p.add(ball(.33, .4, .36, 14, 9), "#5d4a56", T(0, -.8, 1.0)); p.add(ball(.22, .2, .17, 12, 8), "#7b6370", T(0, -1.1, .86)); eyes(p, .17, -1.1, 1.12, .1, lid="#5d4a56")
for i in range(11): a = i * .5; r = .34 - i * .018; p.both(ball(.15 - i * .009, .13, .15 - i * .009, 8, 6), ("#e9c27a", "#c99a52")[i % 2], T(.4 + i * .022, -.78 + math.sin(a) * r, 1.16 + math.cos(a) * r - .1))
p.both(rod(.13, .5), "#5d4a56", T(.34, -.35)); p.both(rod(.13, .5), "#5d4a56", T(.34, .6)); p.build("Ram")

p = P()                                                                # Grumble
for x, y, z, r in ((0, 0, .75, .55), (.5, .05, .6, .4), (-.5, .05, .62, .42), (.25, .12, 1.05, .38), (-.28, .1, 1.0, .36), (0, -.2, .55, .45)): p.add(ball(r, r * .85, r * .85, 14, 9), "#7f86b0" if z > .7 else "#6a709c", T(x, y, z))
eyes(p, .2, -.62, .8, .13, lid="#565c88"); p.add(ball(.15, .05, .06, 10, 6), "#2b2745", T(0, -.66, .55)); p.both(box(.05, .03, .26), "#ffe14d", T(.3, -.1, -.02) @ R(20, "Y"), False); p.build("Grumble")

p = P()                                                                # Digger
p.add(ball(.5, .5, .6, 16, 11), "#6b4a3c", T(0, .05, .55)); p.add(ball(.2, .22, .16, 12, 8), "#d99a86", T(0, -.46, .68)); p.add(ball(.11, .1, .09, 10, 6), "#ff7d9c", T(0, -.68, .72)); eyes(p, .17, -.43, .9, .08)
p.add(ball(.42, .42, .22, 16, 8), "#ffb52e", T(0, 0, 1.06)); p.add(lathe([(.54, 0), (.5, .05), (.4, .05)], 18), "#e0901c", T(0, -.04, 1.04)); p.add(ball(.1, .08, .1, 10, 6), "#fff2a0", T(0, -.42, 1.14))
for k in (-1, 0, 1): p.both(cone(.055, .3, 6), "#f6ead2", T(.5 + k * .08, -.38, .45) @ R(100, "X"))
p.both(ball(.17, .2, .14, 10, 7), "#8a6350", T(.5, -.22, .45)); p.build("Mole")
dirt = P()                                                             # the mound that shows where a Digger is
for i in range(7): a = i * .9; dirt.add(blob(.26, i, .3, 7, 5), ("#8a5a45", "#a8704a")[i % 2], T(.32 * math.cos(a), .32 * math.sin(a), .05), False)
dirt.add(blob(.38, 9, .3, 8, 5), "#a8704a", T(0, 0, .12), False); dirt.build("Mound")

p = P(); raccoon(p, 1.75, "#75708f", True)                             # Baron Von Bandit
p.add(lathe([(.95, 0), (.9, .07), (.52, .08), (.48, .95), (.5, 1.0), (0, 1.02)], 22), "#2b2745", T(.05, -.05, 2.42) @ R(-6, "Y")); p.add(lathe([(.535, 0), (.52, .2)], 22), "#e5323f", T(.05, -.05, 2.52) @ R(-6, "Y"))
p.add(lathe([(.25, 0), (.25, .03), (.2, .03), (.2, 0)], 18), "#ffc928", T(.28, -1.0, 2.13) @ R(90, "X")); p.both(ball(.32, .07, .09, 12, 6), INK, T(.2, -1.03, 1.68) @ R(12, "Y"))
p.add(ball(.85, .1, .9, 14, 9), "#c22c57", T(0, .72, 1.0) @ R(14, "X")); p.both(cone(.16, .3, 8), "#e5323f", T(.02, -.62, 1.35) @ R(90, "Y"))
baron = p.build("Baron")
for s, n in ((1, "L"), (-1, "R")):
    a = P(); a.add(ball(.2, .42, .2, 10, 8), "#5f5a7a", T(0, -.3, 0)); a.add(ball(.21, .2, .19, 10, 7), "#ffffff", T(0, -.66, 0)); a.build("BaronArm" + n, baron, (s * .82, -.1, 1.12))

p = P()                                                                # Stormclaw
p.add(ball(.85, 1.25, .85, 20, 13), "#3d4a86", T(0, .15, 1.35)); p.add(ball(.62, .7, .62, 18, 11), "#e9eefc", T(0, -.62, 1.2)); p.add(ball(.6, .62, .58, 18, 12), "#ffffff", T(0, -1.15, 2.05))
p.add(lathe([(.25, 0), (.22, .25), (.1, .55), (0, .72)], 10), "#ffb52e", T(0, -1.62, 2.02) @ R(112, "X")); eyes(p, .28, -1.58, 2.2, .18, lid="#3d4a86")
for i in range(7): a = (i - 3) * 22; p.add(cone(.14, .7, 6), ("#ffffff", "#c9d4ff")[i % 2], T(math.sin(math.radians(a)) * .35, -.85, 2.4) @ R(a, "Y") @ R(-28, "X"))
for i in range(5): p.add(ball(.2, .8, .06, 10, 6), ("#2c3768", "#ffffff")[i % 2], T((i - 2) * .26, 1.7, 1.2) @ R((i - 2) * -11, "Z") @ R(-8, "X"))
p.both(rod(.12, .6), "#ffb52e", T(.4, -.15, .1))
for k in (-1, 0, 1): p.both(cone(.09, .42, 7), "#ffb52e", T(.4 + k * .13, -.22, .1) @ R(96, "X") @ R(k * 18, "Y"))
eagle = p.build("Stormclaw"); wings("Stormclaw", eagle, (.62, .05, 1.75), "#3d4a86", "#c9d4ff", 2.5, 6)

# ---------------------------------------------------------------- what can hatch
def chick(body, belly, beak, wingc, size=1.0):
    p = P(); p.add(ball(.72, .7, .78, 18, 12), body, T(0, 0, .85)); p.add(ball(.52, .4, .55, 16, 10), belly, T(0, -.36, .74)); p.add(ball(.5, .48, .47, 16, 11), body, T(0, -.16, 1.62)); p.add(cone(.16, .36, 8), beak, T(0, -.58, 1.55) @ R(96, "X"))
    eyes(p, .2, -.55, 1.74, .14); p.both(ball(.2, .3, .08, 10, 6), beak, T(.28, -.2, .08)); p.both(ball(.13, .42, .4, 12, 8), wingc, T(.72, .05, .9) @ R(-14, "Y")); return p
p = chick("#fff4e0", "#ffffff", "#ffa51f", "#f0dfc4")
for k in range(4): p.add(ball(.1, .16, .2, 8, 6), "#e5323f", T(0, -.38 + k * .17, 2.12 - k * .03))
p.add(ball(.08, .07, .15, 8, 6), "#e5323f", T(0, -.66, 1.36)); p.add(ball(.12, .3, .34, 8, 6), "#f0dfc4", T(0, .75, 1.1) @ R(-35, "X")); p.build("HatchNone")
p = chick("#ff6a3c", "#ffd98a", "#ffb52e", "#c9402a")
for k in range(6): p.add(cone(.11, .28, 6), "#ffd02e", T(0, -.1 + k * .16, 2.05 - k * .23) @ R(-12 - k * 16, "X"))
p.both(cone(.1, .42, 7), "#fff0cf", T(.26, -.1, 1.98) @ R(22, "Y")); p.both(ball(.75, .34, .05, 12, 6), "#ffb52e", T(1.05, .25, 1.35) @ R(-35, "Y"))
for k in range(5): p.add(ball(.2 - k * .03, .18, .2 - k * .03, 9, 6), "#ff6a3c", T(0, .65 + k * .22, .5 - k * .05))
p.build("HatchEmber")
p = chick("#35507e", "#ffffff", "#ffb52e", "#2a3f66"); p.add(ball(.36, .16, .34, 14, 9), "#ffffff", T(0, -.52, 1.6)); eyes(p, .17, -.68, 1.72, .12)
for k in range(5): p.add(cone(.09, .4, 6), ("#bfe9f7", "#ffffff")[k % 2], T((k - 2) * .14, -.1, 1.98) @ R((k - 2) * 15, "Y"))
p.add(lathe([(.54, 0), (.56, .12), (.5, .2)], 18), "#e5323f", T(0, -.1, 1.2)); p.build("HatchFrost")
p = chick("#ffd02e", "#fff6c9", "#ff8a1f", "#f0a81a")
for s in (1, -1):
    for k in range(3): p.add(box(.16, .05, .42), ("#ffffff", "#8fe3ff")[k % 2], T(s * (.85 + k * .25), .1, 1.1 + k * .28) @ R(s * (35 if k % 2 else 62), "Y"), False)
for k in (-1, 0, 1): p.add(cone(.11, .62, 6), "#8fe3ff", T(k * .13, -.08, 1.98) @ R(k * 22, "Y") @ R(-14, "X"))
p.build("HatchThunder")
p = chick("#ff8fd0", "#ffe3f3", "#ffb52e", "#e86db4"); p.both(ball(.12, .1, .42, 10, 8), "#ff8fd0", T(.2, -.05, 2.3) @ R(10, "Y")); p.both(ball(.07, .06, .3, 8, 6), "#ffe3f3", T(.2, -.13, 2.3) @ R(10, "Y"))
p.both(ball(.22, .5, .13, 10, 7), "#e86db4", T(.32, -.3, .1)); p.build("HatchBouncy")
p = P(); p.add(ball(.75, .95, .7, 18, 12), "#ffc928", T(0, .1, .85))                                                             # goose: long neck
for k in range(7): p.add(ball(.24, .24, .24, 12, 8), "#ffc928", T(0, -.62 - .1 * math.sin(k * .5), 1.1 + k * .2))
p.add(ball(.34, .38, .31, 14, 9), "#ffc928", T(0, -.78, 2.55)); p.add(ball(.16, .34, .09, 10, 6), "#ff8a1f", T(0, -1.18, 2.48)); eyes(p, .17, -1.02, 2.66, .11); p.both(ball(.12, .6, .4, 12, 8), "#ffe27a", T(.72, .2, .95))
p.both(ball(.2, .3, .07, 10, 6), "#ff8a1f", T(.3, -.15, .07)); p.add(lathe([(.2, 0), (.24, .1), (.3, .28), (.22, .1), (0, .1)], 10), "#e5323f", T(0, -.75, 2.82), False); p.build("HatchGolden")
p = chick("#1f9d8b", "#8fd45f", "#ffb52e", "#17786b")
for i in range(9):
    a = (i - 4) * 19; X = T(0, .6, .9) @ R(a, "Y"); p.add(ball(.2, .05, .85, 10, 7), "#4fae4a", X @ T(0, .05, .95)); p.add(ball(.17, .06, .19, 10, 7), "#2f6bff", X @ T(0, -.02, 1.5)); p.add(ball(.08, .07, .09, 8, 6), "#ffd02e", X @ T(0, -.06, 1.5))
for k in (-1, 0, 1): p.add(rod(.02, .35, 5), "#17786b", T(k * .08, -.1, 2.02) @ R(k * 20, "Y")); p.add(ball(.06, .05, .06, 7, 5), "#2f6bff", T(k * .2, -.1, 2.4 - abs(k) * .03))
p.build("HatchMossy")

# ---------------------------------------------------------------- export
win = bpy.context.window; prev = win.scene; win.scene = scn
try:
    with bpy.context.temp_override(window=win, scene=scn):
        bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_active_scene=True, export_cameras=False, export_lights=False, export_animations=False, export_yup=True, export_vertex_color="ACTIVE")
finally:
    win.scene = prev
result = {"models": sorted(o.name for o in scn.collection.all_objects), "triangles": sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scn.collection.all_objects), "kB": os.path.getsize(OUT) // 1024}
