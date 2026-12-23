"""Baut die Low-Poly-Modelle fuer die Spiel-Ebene und exportiert sie als GLB.

In Blender: Text-Editor > dieses Skript oeffnen > Run Script.
Arbeitet nur in der eigenen Szene "Modell-Test", andere Szenen bleiben unberuehrt.
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

SCENE = "Modell-Test"


def script_dir():
    if os.path.isfile(__file__):
        return os.path.dirname(os.path.abspath(__file__))
    # Aus dem Text-Editor gestartet enthaelt __file__ nur den Textnamen, nicht den Ordner.
    text = bpy.data.texts.get(os.path.basename(__file__))
    if not text or not text.filepath:
        raise RuntimeError("Skript bitte mit Text > Open aus dem Repo oeffnen, nicht hineinkopieren.")
    return os.path.dirname(bpy.path.abspath(text.filepath))


OUT = os.path.join(os.path.dirname(script_dir()), "models")
MAX_KB = 100  # Budget pro Modell, damit die Karte schnell bleibt

PALETTE = {
    "grass": (0.20, 0.34, 0.09), "rock": (0.23, 0.23, 0.22), "granite": (0.47, 0.44, 0.38),
    "concrete": (0.40, 0.40, 0.36), "dark": (0.015, 0.015, 0.018), "tile": (0.42, 0.10, 0.045),
    "slate": (0.10, 0.11, 0.14), "wood": (0.27, 0.12, 0.045), "yellow": (0.95, 0.52, 0.01),
    "white": (0.85, 0.85, 0.82), "red": (0.65, 0.015, 0.015), "water": (0.05, 0.30, 0.38),
    "path": (0.50, 0.40, 0.24), "steel": (0.12, 0.13, 0.13), "fir": (0.05, 0.17, 0.07),
    "copper": (0.12, 0.36, 0.27), "bronze": (0.16, 0.09, 0.04),
}


def material(name):
    mat = bpy.data.materials.get("wm_" + name)
    if not mat:
        mat = bpy.data.materials.new("wm_" + name)
        mat.use_nodes = True
        bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Base Color"].default_value = (*PALETTE[name], 1)
        bsdf.inputs["Roughness"].default_value = 0.35 if name == "water" else 0.9
        mat.diffuse_color = (*PALETTE[name], 1)
    return mat


class Model:
    """Sammelt Formen in einem Mesh. `at` ist immer die Mitte der Unterseite."""

    def __init__(self, name):
        self.name, self.bm, self.mats = name, bmesh.new(), []

    def _finish(self, verts, mat, at, rz):
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(at) @ Matrix.Rotation(rz, 4, "Z"), verts=verts)
        if mat not in self.mats:
            self.mats.append(mat)
        for f in {f for v in verts for f in v.link_faces}:
            f.material_index = self.mats.index(mat)

    def box(self, size, at, mat, rz=0.0, top=1.0):
        verts = bmesh.ops.create_cube(self.bm, size=1)["verts"]
        for v in verts:
            k = top if v.co.z > 0 else 1
            v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, (v.co.z + 0.5) * size[2]))
        self._finish(verts, mat, at, rz)

    def cone(self, r1, r2, h, at, mat, seg=8, rz=0.0):
        verts = bmesh.ops.create_cone(
            self.bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=h,
            matrix=Matrix.Translation((0, 0, h / 2)))["verts"]
        self._finish(verts, mat, at, rz)

    def prism(self, pts, depth, at, mat, rz=0.0):
        """Zieht ein Polygon aus (x, z)-Punkten entlang y."""
        a = [self.bm.verts.new((x, -depth / 2, z)) for x, z in pts]
        b = [self.bm.verts.new((x, depth / 2, z)) for x, z in pts]
        self.bm.faces.new(a)
        self.bm.faces.new(b[::-1])
        for i in range(len(pts)):
            j = (i + 1) % len(pts)
            self.bm.faces.new((a[i], b[i], b[j], a[j]))
        self._finish(a + b, mat, at, rz)

    def stone(self, r, at, mat="rock", squash=0.7, seed=0, sub=1):
        rnd = random.Random(seed)
        verts = bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=r)["verts"]
        for v in verts:
            v.co *= rnd.uniform(0.82, 1.12)
            v.co.z *= squash
        self._finish(verts, mat, at, rnd.uniform(0, 6))

    def base(self, r=5.0, top="grass"):
        self.cone(r * 0.72, r, 1.1, (0, 0, -1.25), "rock", 12)
        self.cone(r, r * 0.97, 0.15, (0, 0, -0.15), top, 12)

    def gable(self, w, d, h, at, mat, over=0.25, rz=0.0):
        self.prism([(-w / 2 - over, 0), (w / 2 + over, 0), (0, h)], d + 2 * over, at, mat, rz)

    def build(self, coll):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(material(m))
        ob = bpy.data.objects.new(self.name, me)
        coll.objects.link(ob)
        return ob


def aussicht():
    """Kleine Terrasse mit Gelaender, Bank und Fernrohr"""
    m = Model("aussicht")
    m.base(5)
    m.stone(3.6, (0.4, 1.4, 0.0), "rock", 0.5, 12, 2)
    m.cone(3.5, 3.4, 0.35, (0, 0, 1.2), "granite", 10)
    m.cone(3.2, 3.2, 0.06, (0, 0, 1.55), "path", 10)
    for i in range(6):  # Gelaender auf der Talseite
        a, b = math.pi * (1.02 + i * 0.16), math.pi * (1.02 + (i + 1) * 0.16)
        p, q = Vector((3.1 * math.cos(a), 3.1 * math.sin(a), 1.6)), Vector((3.1 * math.cos(b), 3.1 * math.sin(b), 1.6))
        m.box((0.16, 0.16, 1.25), p, "wood", a)
        for z in (0.55, 1.1):
            m.box(((q - p).length, 0.1, 0.14), (p + q) / 2 + Vector((0, 0, z)), "wood", math.atan2(q.y - p.y, q.x - p.x))
    m.cone(0.4, 0.3, 0.2, (0.5, -1.2, 1.6), "steel", 8)
    m.cone(0.12, 0.12, 1.5, (0.5, -1.2, 1.7), "steel", 6)
    m.prism([(-0.75, -0.24), (0.8, -0.12), (0.8, 0.36), (-0.75, 0.24)], 0.5, (0.5, -1.2, 3.35), "yellow", -1.1)
    m.box((2.1, 0.6, 0.14), (-0.9, 1.2, 2.2), "wood", 0.2)
    m.box((2.1, 0.1, 0.55), (-0.96, 1.5, 2.45), "wood", 0.2)
    for s in (-1, 1):
        m.box((0.16, 0.5, 0.6), (-0.9 + s * 0.8, 1.2 + s * 0.16, 1.6), "steel", 0.2)
    for x, y, h in ((-3.9, 1.5, 2.6), (3.9, 1.7, 3.1)):
        m.cone(0.15, 0.15, 0.5, (x, y, 0), "wood", 6)
        for k in range(3):
            m.cone(0.95 - k * 0.24, 0.0, h * 0.5, (x, y, 0.4 + k * h * 0.24), "fir", 7, k * 0.4)
    return m


def kirche():
    m = Model("kirche")
    m.base(5)
    m.box((7.6, 4.6, 0.2), (0, 0.2, 0), "path")
    m.box((4.6, 2.9, 2.6), (0.9, 0.3, 0.2), "white")
    m.prism([(-1.75, 0), (1.75, 0), (0, 1.9)], 5.0, (0.9, 0.3, 2.8), "tile", math.pi / 2)
    m.cone(1.3, 1.3, 2.2, (3.2, 0.3, 0.2), "white", 8)
    m.cone(1.5, 0.0, 1.2, (3.2, 0.3, 2.4), "tile", 8)
    m.box((1.7, 1.7, 5.0), (-2.1, 0.3, 0.2), "white")
    m.box((1.95, 1.95, 0.22), (-2.1, 0.3, 5.2), "granite")
    m.cone(1.32, 0.0, 3.0, (-2.1, 0.3, 5.4), "slate", 4, math.pi / 4)
    m.box((0.08, 0.08, 0.95), (-2.1, 0.3, 8.3), "yellow")
    m.box((0.5, 0.08, 0.08), (-2.1, 0.3, 8.85), "yellow")
    m.box((0.75, 0.1, 1.3), (-2.1, -0.58, 0.2), "wood")
    m.cone(0.42, 0.42, 0.1, (-2.1, -0.52, 4.2), "yellow", 10)
    m.box((0.62, 0.12, 0.62), (-2.1, -0.56, 3.95), "yellow")
    for x in (-0.4, 0.8, 2.0):
        m.box((0.42, 0.1, 1.25), (x, -1.18, 1.0), "dark")
    m.cone(0.15, 0.15, 0.5, (3.7, -2.4, 0), "wood", 6)
    m.stone(1.1, (3.7, -2.4, 1.2), "fir", 1.0, 14, 2)
    return m


def riesenrad():
    m = Model("riesenrad")
    m.base(5)
    m.box((6.0, 3.0, 0.3), (0, 0.4, 0), "granite")
    mitte, r = Vector((0, 0.4, 4.9)), 3.5
    for s in (-1, 1):  # Stuetzen
        for x in (-1, 1):
            m.prism([(x * 2.1 - 0.16, 0), (x * 2.1 + 0.16, 0), (0.13, 4.7), (-0.13, 4.7)], 0.2, (0, 0.4 + s * 0.85, 0.3), "steel")
    n = 12
    for i in range(n):
        a, b = i * math.tau / n, (i + 1) * math.tau / n
        for s in (-1, 1):  # Kranz und Speichen
            aussen = [(k * math.cos(w), k * math.sin(w)) for k, w in ((r, a), (r, b), (r - 0.22, b), (r - 0.22, a))]
            m.prism(aussen, 0.16, mitte + Vector((0, s * 0.5, 0)), "white")
        if i % 2 == 0:
            quer = Vector((-math.sin(a), 0, math.cos(a))) * 0.06
            ende = Vector((math.cos(a), 0, math.sin(a))) * (r - 0.1)
            m.prism([(quer.x, quer.z), (-quer.x, -quer.z), (ende.x - quer.x, ende.z - quer.z), (ende.x + quer.x, ende.z + quer.z)],
                    0.12, mitte, "white")
        m.box((0.72, 0.8, 0.72), mitte + Vector((r * math.cos(a), 0, r * math.sin(a) - 0.4)), ("red", "yellow")[i % 2])
    m.cone(0.4, 0.4, 0.5, mitte + Vector((0, 0, -0.25)), "red", 10)
    m.box((1.3, 1.0, 1.1), (-3.2, -1.9, 0), "white")
    m.cone(1.1, 0.0, 0.8, (-3.2, -1.9, 1.1), "red", 4, math.pi / 4)
    return m


def pavillon():
    m = Model("pavillon")
    m.base(5)
    for i, r in enumerate((3.6, 3.3, 3.0)):
        m.cone(r, r, 0.22, (0, 0, i * 0.22), "granite", 12)
    for i in range(8):
        a = (i + 0.5) * math.tau / 8
        m.cone(0.26, 0.21, 2.9, (2.45 * math.cos(a), 2.45 * math.sin(a), 0.66), "white", 8)
    m.cone(2.95, 2.95, 0.4, (0, 0, 3.56), "white", 12)
    for r1, r2, z, h in ((2.8, 2.35, 3.96, 0.75), (2.35, 1.45, 4.71, 0.7), (1.45, 0.35, 5.41, 0.4)):  # Kuppel
        m.cone(r1, r2, h, (0, 0, z), "copper", 12)
    m.cone(0.3, 0.25, 0.5, (0, 0, 5.8), "white", 8)
    m.cone(0.35, 0.0, 0.6, (0, 0, 6.3), "yellow", 8)
    m.cone(0.75, 0.6, 1.1, (0, 0, 0.66), "granite", 8)
    m.stone(0.55, (0, 0, 2.1), "yellow", 1.2, 15)
    for s in (-1, 1):
        m.stone(0.75, (s * 4.0, -1.2, 0.45), "fir", 0.9, 16 + s, 2)
    return m


def tafel():
    m = Model("tafel")
    m.base(5)
    m.box((6.2, 1.1, 0.4), (0, 0.4, 0), "granite")
    m.box((5.2, 0.75, 4.2), (0, 0.4, 0.4), "concrete", 0, 0.96)
    m.box((5.6, 1.0, 0.35), (0, 0.4, 4.6), "granite")
    m.box((3.5, 0.14, 2.3), (0, -0.02, 1.6), "bronze")
    for k in range(4):
        m.box((2.7 - (k % 2) * 0.6, 0.06, 0.16), (0, -0.1, 3.35 - k * 0.42), "yellow")
    for x, mat in ((-1.2, "red"), (-0.5, "yellow"), (0.3, "red"), (1.1, "white")):
        m.stone(0.34, (x, -1.0, 0.45), mat, 0.8, int(x * 10) + 40)
    m.box((3.4, 0.7, 0.4), (0, -1.0, 0), "wood")
    return m


def marktstand():
    """Christkindlmarkt und Markt: Stand mit gestreiftem Dach, Tanne mit Lichtern"""
    m = Model("marktstand")
    m.base(5, "white")
    m.box((4.6, 2.6, 1.3), (-0.9, 0.5, 0), "wood")
    m.box((4.9, 0.7, 0.18), (-0.9, -0.95, 1.3), "path")
    for x in (-3.0, 1.2):
        for y in (-0.95, 1.65):
            m.box((0.2, 0.2, 3.1), (x, y, 0), "wood")
    m.box((4.3, 0.15, 1.8), (-0.9, 1.65, 1.3), "wood")
    for k in range(6):  # Dach in Streifen
        m.prism([(-1.9, 0), (1.9, 0), (0, 1.35)], 0.84, (-3.0 + k * 0.84, 0.35, 3.1), ("red", "white")[k % 2], math.pi / 2)
    for k, mat in enumerate(("yellow", "red", "yellow", "red", "yellow")):
        m.stone(0.24, (-2.5 + k * 0.8, -0.95, 1.6), mat, 1, 60 + k)
        m.stone(0.17, (-2.6 + k * 0.85, -1.6, 2.95), "yellow", 1, 70 + k)
    m.cone(0.22, 0.22, 0.7, (3.1, 0.6, 0), "wood", 6)
    for k in range(4):
        m.cone(1.6 - k * 0.34, 0.0, 1.9, (3.1, 0.6, 0.6 + k * 1.05), "fir", 9, k * 0.4)
        for i in range(4):
            a, w = i * math.tau / 4 + k * 0.7, 1.25 - k * 0.28
            m.stone(0.17, (3.1 + w * math.cos(a), 0.6 + w * math.sin(a), 0.95 + k * 1.05), ("yellow", "red")[i % 2], 1, 80 + k * 4 + i)
    m.stone(0.35, (3.1, 0.6, 5.75), "yellow", 1.1, 99)
    return m


def berghuette():
    m = Model("berghuette")
    m.base(5)
    m.box((4.4, 3.4, 1.3), (0, 0.3, 0), "granite")
    m.box((4.2, 3.2, 1.5), (0, 0.3, 1.3), "wood")
    m.prism([(-2.1, 0), (2.1, 0), (0, 1.7)], 3.2, (0, 0.3, 2.8), "wood")
    for s in (-1, 1):  # zwei Dachflaechen
        m.prism([(0, 1.72), (s * 2.75, -0.5), (s * 2.75, -0.24), (0, 1.98)], 4.3, (0, 0.3, 2.8), "slate")
    m.box((0.55, 0.55, 1.5), (1.1, 1.0, 3.5), "granite")
    y = 0.3 - 1.6
    m.box((0.8, 0.12, 1.25), (0, y - 0.1, 0), "dark")
    for x in (-1.25, 1.25):
        m.box((0.62, 0.1, 0.7), (x, y - 0.02, 1.7), "dark")
        for s, c in ((-1, "red"), (1, "red")):
            m.box((0.24, 0.12, 0.74), (x + s * 0.45, y - 0.04, 1.68), c)
    m.box((0.6, 0.1, 0.6), (0, y - 0.02, 3.1), "dark")
    m.cone(0.06, 0.05, 4.6, (-3.4, -1.7, 0), "white", 6)
    m.box((1.3, 0.07, 1.3), (-2.72, -1.7, 3.2), "red")
    m.box((0.84, 0.11, 0.26), (-2.72, -1.7, 3.72), "white")
    m.box((0.26, 0.11, 0.84), (-2.72, -1.7, 3.43), "white")
    m.box((1.7, 0.5, 0.12), (2.3, -2.6, 0.5), "wood")
    for x in (1.65, 2.95):
        m.box((0.14, 0.4, 0.5), (x, -2.6, 0), "wood")
    m.stone(0.7, (-3.2, 2.4, 0.15), "rock", 0.7, 3)
    m.stone(0.45, (3.6, 1.9, 0.1), "rock", 0.7, 4)
    return m


def burg():
    m = Model("burg")
    m.base(5)
    m.cone(4.5, 3.7, 1.3, (0, 0, 0), "rock", 9, 0.2)
    m.cone(3.7, 3.6, 0.1, (0, 0, 1.3), "grass", 9, 0.2)
    g, w, h = 1.4, 2.45, 1.5
    for i in range(4):
        rz = i * math.pi / 2
        rot = Matrix.Rotation(rz, 3, "Z")
        m.box((2 * w, 0.36, h), rot @ Vector((0, -w, g)), "granite", rz)
        for k in range(7):
            m.box((0.36, 0.36, 0.34), rot @ Vector((-w + 0.35 + k * 0.7, -w, g + h)), "granite", rz)
    m.box((0.95, 0.1, 1.05), (0, -w - 0.17, g), "dark")
    for x, y in ((-w, -w), (w, w), (w, -w), (-w, w)):
        m.cone(0.68, 0.62, 2.3, (x, y, g), "granite", 10)
        m.cone(0.88, 0.0, 1.15, (x, y, g + 2.3), "tile", 10)
    m.box((1.55, 1.55, 4.3), (-0.95, 0.9, g), "granite")
    m.box((1.8, 1.8, 0.5), (-0.95, 0.9, g + 4.3), "granite")
    m.cone(1.45, 0.0, 1.6, (-0.95, 0.9, g + 4.8), "tile", 4, math.pi / 4)
    for z in (1.9, 3.2):
        m.box((0.24, 0.1, 0.55), (-0.95, 0.9 - 0.78, g + z), "dark")
    m.box((1.9, 1.5, 1.9), (1.05, 0.95, g), "white")
    m.gable(1.9, 1.5, 1.1, (1.05, 0.95, g + 1.9), "tile", 0.18)
    for x in (0.65, 1.45):
        m.box((0.28, 0.1, 0.42), (x, 0.95 - 0.76, g + 1.0), "dark")
    m.cone(0.04, 0.04, 1.0, (-0.95, 0.9, g + 6.2), "steel", 6)
    m.box((0.75, 0.05, 0.42), (-0.57, 0.9, g + 6.75), "red")
    return m


def teufelsbruecke():
    m = Model("teufelsbruecke")
    m.base(5, "rock")
    m.box((3.6, 8.4, 0.12), (0, 0, 0), "water")
    for i, (x, y, r) in enumerate(((-0.9, -2.6, 0.45), (0.9, -3.3, 0.35), (0.5, 2.6, 0.5), (-0.8, 3.4, 0.4))):
        m.stone(r, (x, y, 0.15), "granite", 0.7, 20 + i)
    for s in (-1, 1):  # Felswaende der Schoellenen
        m.stone(2.0, (s * 3.4, 0.2, 0.9), "rock", 1.25, 30 + s, 2)
        m.stone(1.7, (s * 3.5, 2.3, 1.8), "rock", 1.9, 40 + s, 2)
        m.stone(1.1, (s * 3.3, -2.2, 0.5), "rock", 1.1, 50 + s, 2)
    r, n, deck, width = 1.85, 12, 3.75, 1.25
    z0 = 1.35
    for i in range(n):  # Bogen aus Keilsteinen
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        p0, p1 = (-r * math.cos(a0), r * math.sin(a0)), (-r * math.cos(a1), r * math.sin(a1))
        m.prism([(p0[0], z0 + p0[1]), (p1[0], z0 + p1[1]), (p1[0], deck), (p0[0], deck)], width, (0, 0, 0), "granite")
        k = 1.13
        m.prism([(p0[0], z0 + p0[1]), (p1[0], z0 + p1[1]), (p1[0] * k, z0 + p1[1] * k), (p0[0] * k, z0 + p0[1] * k)],
                width + 0.14, (0, 0, 0), "concrete")
    for s in (-1, 1):
        m.box((1.7, width, deck - 0.1), (s * (r + 0.85), 0, 0.1), "granite")
        m.box((7.1, 0.2, 0.42), (0, s * (width / 2 - 0.02), deck), "granite")
    m.box((7.1, width - 0.3, 0.06), (0, 0, deck), "path")
    return m


def bunker():
    m = Model("bunker")
    m.base(5)
    m.stone(2.7, (-0.9, 2.0, 0.0), "grass", 0.95, 61, 2)
    m.box((4.4, 2.6, 2.1), (-0.9, 0.2, 0), "concrete")
    m.box((4.7, 2.9, 0.4), (-0.9, 0.25, 2.1), "concrete", 0, 0.93)
    m.box((2.0, 0.12, 0.5), (-1.5, -1.1, 1.0), "dark")
    m.box((2.4, 0.5, 0.2), (-1.5, -1.2, 1.5), "concrete")
    m.box((0.75, 0.12, 1.45), (0.6, -1.1, 0), "steel")
    m.stone(0.75, (-3.5, -0.4, 0.2), "rock", 0.8, 62)
    m.stone(0.5, (1.9, 0.7, 0.15), "rock", 0.8, 63)
    for row, y in enumerate((-2.3, -3.4)):  # Panzersperre "Toblerone"
        for k in range(5 - row):
            m.cone(0.62, 0.16, 0.95, (-2.5 + k * 1.3 + row * 0.65, y, 0), "concrete", 4, math.pi / 4)
    return m


def denkmal():
    m = Model("denkmal")
    m.base(5)
    for i, s in enumerate((5.2, 4.2, 3.2)):
        m.box((s, s, 0.4), (0, 0, i * 0.4), "granite")
    m.box((2.0, 2.0, 1.5), (0, 0, 1.2), "concrete", 0, 0.9)
    m.box((1.2, 0.1, 0.7), (0, -1.0, 1.55), "dark")
    m.box((1.3, 1.3, 4.6), (0, 0, 2.7), "granite", 0, 0.62)
    m.cone(0.58, 0.0, 0.8, (0, 0, 7.3), "granite", 4, math.pi / 4)
    for i in range(10):  # Kranz
        a = i * math.tau / 10
        m.stone(0.2, (0.55 * math.cos(a), -1.75, 1.5 + 0.55 * math.sin(a)), "fir", 1, 70 + i)
    m.box((0.3, 0.08, 0.6), (0, -1.8, 0.55), "red")
    for s in (-1, 1):
        m.cone(0.75, 0.0, 2.2, (s * 3.7, 1.6, 0.3), "fir", 7)
        m.cone(0.14, 0.14, 0.4, (s * 3.7, 1.6, 0), "wood", 6)
    return m


def schlachtfeld():
    m = Model("schlachtfeld")
    m.base(5)
    m.cone(3.2, 2.2, 0.6, (0.6, 1.2, 0), "path", 11)
    for s, farbe in ((-1, "red"), (1, "white")):  # zwei Fahnen
        x, y = 0.6 + s * 1.3, 1.6
        m.cone(0.08, 0.06, 5.4, (x, y, 0.5), "wood", 6)
        m.prism([(0, 0), (s * 1.9, 0.25), (s * 1.5, 0.75), (s * 1.9, 1.3), (0, 1.4)], 0.08, (x, y, 4.4), farbe)
    m.prism([(0, 0), (2.9, 0.75), (2.75, 1.25), (-0.5, 0.55), (-0.5, 0.1)], 0.55, (-1.9, -1.6, 0.75), "steel", -0.35)
    m.prism([(-1.6, 0), (-1.2, 0), (0.6, 0.85), (0.4, 1.1)], 0.4, (-1.9, -1.6, 0), "wood", -0.35)
    rot = Matrix.Rotation(-0.35, 3, "Z")
    for s in (-1, 1):  # Raeder der Kanone
        teller = [(0.85 * math.cos(i * math.tau / 10), 0.85 * math.sin(i * math.tau / 10)) for i in range(10)]
        m.prism(teller, 0.14, Vector((-1.9, -1.6, 0.85)) + rot @ Vector((0.4, s * 0.55, 0)), "wood", -0.35)
    for i, (x, y, z) in enumerate(((2.3, -2.2, 0.3), (2.9, -2.2, 0.3), (2.6, -1.7, 0.3), (2.6, -2.05, 0.78))):
        m.stone(0.33, (x, y, z), "dark", 1, 80 + i)
    m.stone(0.6, (-3.4, 1.9, 0.1), "rock", 0.7, 84)
    return m


def steinmaennchen():
    m = Model("steinmaennchen")
    z = 0.0
    for i, r in enumerate((2.6, 2.2, 1.75, 1.4, 1.0, 0.7)):
        m.stone(r, (0.12 * (-1) ** i, 0.1 * (i % 3 - 1), z + r * 0.42), "granite" if i % 2 else "concrete", 0.55, 90 + i, 2)
        z += r * 0.84
    return m


def museum():
    m = Model("museum")
    m.base(5)
    for i in range(3):
        m.box((7.4 - i * 0.5, 5.4 - i * 0.5, 0.25), (0, 0.4, i * 0.25), "granite")
    m.box((5.2, 3.0, 2.9), (0, 0.9, 0.75), "white")
    m.box((1.0, 0.1, 1.9), (0, -0.65, 0.75), "dark")
    for k in range(6):
        m.cone(0.27, 0.22, 2.9, (-2.6 + k * 1.04, -1.5, 0.75), "white", 8)
    m.box((6.1, 4.6, 0.45), (0, 0.4, 3.65), "granite")
    m.gable(5.9, 4.4, 1.5, (0, 0.4, 4.1), "tile", 0.15)
    for s in (-1, 1):
        m.box((0.7, 0.08, 1.9), (s * 1.9, -0.66, 1.4), "red")
    return m


def see():
    m = Model("see")
    m.base(5)
    m.cone(3.3, 3.3, 0.06, (0.4, -0.9, 0), "path", 12)
    m.cone(2.9, 2.9, 0.1, (0.4, -0.9, 0), "water", 12)
    m.stone(2.0, (-0.9, 3.0, 0.9), "rock", 1.35, 101, 2)
    m.stone(1.6, (1.3, 3.2, 0.7), "rock", 1.2, 102, 2)
    m.box((0.8, 0.5, 2.7), (0.35, 2.0, 0.05), "white", 0, 0.8)
    for x, y, h in ((-3.7, 0.7, 2.9), (-3.0, -2.6, 2.2), (3.9, 1.5, 3.2), (3.7, -2.4, 2.3)):
        m.cone(0.15, 0.15, 0.5, (x, y, 0), "wood", 6)
        for k in range(3):
            m.cone(0.95 - k * 0.24, 0.0, h * 0.5, (x, y, 0.4 + k * h * 0.24), "fir", 7, k * 0.4)
    return m


def skilift():
    m = Model("skilift")
    m.base(5, "white")
    m.cone(4.3, 1.9, 1.5, (0.7, 1.3, 0), "white", 9)
    m.cone(0.3, 0.2, 5.6, (0, 0, 0.6), "steel", 8)
    m.box((3.4, 0.3, 0.3), (0, 0, 6.0), "steel")
    for s in (-1, 1):
        m.box((0.05, 9.4, 0.06), (s * 1.6, 0, 6.3), "dark")
        y = s * 2.2
        m.box((0.08, 0.08, 1.9), (s * 1.6, y, 4.4), "steel")
        m.box((1.2, 0.55, 0.12), (s * 1.6, y, 4.3), "red")
        m.box((1.2, 0.1, 0.7), (s * 1.6, y + 0.25, 4.4), "red")
    for x, y in ((-3.3, -2.2), (3.4, -2.5)):
        for k in range(3):
            m.cone(0.9 - k * 0.24, 0.0, 1.3, (x, y, 0.3 + k * 0.62), "fir", 7, k * 0.4)
    return m


MODELS = (aussicht, berghuette, burg, teufelsbruecke, bunker, denkmal, schlachtfeld, steinmaennchen, museum, see,
          skilift, kirche, riesenrad, pavillon, tafel, marktstand)


def main():
    scene = bpy.data.scenes.get(SCENE) or bpy.data.scenes.new(SCENE)
    for ob in list(scene.collection.objects):  # nur eigene Objekte aus frueheren Laeufen
        bpy.data.batch_remove([ob, ob.data])  # samt Netz, sonst heisst das naechste «burg.001»
    bpy.context.window.scene = scene
    os.makedirs(OUT, exist_ok=True)
    report = {}
    for i, make in enumerate(MODELS):
        ob = make().build(scene.collection)
        for o in scene.collection.objects:
            o.select_set(o == ob)
        bpy.context.view_layer.objects.active = ob
        path = os.path.join(OUT, ob.name + ".glb")
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True,
                                  use_active_scene=True)  # sonst landen Objekte anderer Szenen in der Datei
        kb = os.path.getsize(path) / 1024
        assert kb <= MAX_KB, f"{ob.name}: {kb:.0f} KB > {MAX_KB} KB"
        ob.data.calc_loop_triangles()
        report[ob.name] = {"dreiecke": len(ob.data.loop_triangles), "kb": round(kb, 1)}
        ob.location = ((i % 4 - 1.5) * 11.5, -(i // 4) * 15, 0)  # Vorschau-Raster, erst nach dem Export
    return report


result = main()
