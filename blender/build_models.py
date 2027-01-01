"""Baut die Modelle fuer die Spiel-Ebene und die Zinnfiguren fuer die Schlachten und exportiert sie als GLB.

In Blender: Text-Editor > dieses Skript oeffnen > Run Script.
Arbeitet nur in der eigenen Szene "Modell-Test", andere Szenen bleiben unberuehrt.

Alle Modelle sind 10 Einheiten breit, stehen auf z = 0 und schauen nach -y. Weiche Schatten stecken als Farbe in den
Ecken (`schatten`), so sieht es auch ohne Lichtberechnung im Browser plastisch aus.
"""
import math
import os
import random
from contextlib import contextmanager

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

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
MAX_KB = 200  # Budget pro Modell, geladen wird nur, was gerade auf der Karte steht

# Linear, nicht sRGB. `seite` und `sockel` faerbt die App je nach Kriegspartei um (web/src/modelle.ts).
PALETTE = {
    "gras": (0.235, 0.40, 0.085), "gras2": (0.17, 0.31, 0.07), "erde": (0.20, 0.115, 0.06), "fels": (0.30, 0.285, 0.26),
    "fels2": (0.42, 0.40, 0.36), "stein": (0.56, 0.50, 0.41), "stein2": (0.43, 0.38, 0.31), "beton": (0.42, 0.42, 0.385),
    "beton2": (0.30, 0.305, 0.28), "dunkel": (0.018, 0.02, 0.026), "glas": (0.06, 0.12, 0.17), "ziegel": (0.55, 0.13, 0.05),
    "ziegel2": (0.42, 0.095, 0.04), "schiefer": (0.12, 0.135, 0.17), "holz": (0.33, 0.155, 0.06), "holz2": (0.19, 0.085, 0.035),
    "hell": (0.62, 0.42, 0.22), "gelb": (0.95, 0.52, 0.03), "weiss": (0.86, 0.84, 0.77), "putz": (0.80, 0.72, 0.56),
    "rot": (0.66, 0.025, 0.02), "wasser": (0.035, 0.30, 0.42), "gischt": (0.62, 0.80, 0.84), "weg": (0.56, 0.44, 0.27),
    "stahl": (0.16, 0.175, 0.19), "tanne": (0.045, 0.175, 0.075), "tanne2": (0.07, 0.235, 0.085), "laub": (0.14, 0.33, 0.06),
    "kupfer": (0.15, 0.42, 0.32), "bronze": (0.25, 0.135, 0.045), "schnee": (0.86, 0.90, 0.95), "haut": (0.72, 0.42, 0.27),
    "gruen": (0.04, 0.20, 0.09), "blau": (0.03, 0.11, 0.42), "rosa": (0.80, 0.16, 0.25), "seite": (0.60, 0.02, 0.012),
    "sockel": (0.55, 0.02, 0.012),
}


def material(name):
    mat = bpy.data.materials.get("wm_" + name)
    if not mat:
        mat = bpy.data.materials.new("wm_" + name)
        mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*PALETTE[name], 1)
    bsdf.inputs["Roughness"].default_value = 0.9
    mat.diffuse_color = (*PALETTE[name], 1)
    return mat


class Model:
    """Sammelt Formen in einem Mesh. `at` ist immer die Mitte der Unterseite."""

    def __init__(self, name):
        self.name, self.bm, self.mats, self.lage = name, bmesh.new(), [], Matrix()
        self.oben = []  # Einzelne Flaechen ohne Rueckseite, sie muessen nach oben schauen

    @contextmanager
    def an(self, at=(0, 0, 0), rz=0.0, mal=1.0):
        """Alles darin steht gedreht und verschoben, etwa ein Fenster an einer Wand."""
        vorher = self.lage
        self.lage = vorher @ Matrix.Translation(at) @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Scale(mal, 4)
        yield
        self.lage = vorher

    def _finish(self, verts, mat, at=(0, 0, 0), rz=0.0, smooth=False):
        verts = [v for v in verts if v.is_valid]
        bmesh.ops.transform(self.bm, matrix=self.lage @ Matrix.Translation(at) @ Matrix.Rotation(rz, 4, "Z"), verts=verts)
        if mat not in self.mats:
            self.mats.append(mat)
        for f in {f for v in verts for f in v.link_faces}:
            f.material_index = self.mats.index(mat)
            f.smooth = smooth

    def box(self, size, at, mat, rz=0.0, top=1.0, bev=0.0):
        verts = bmesh.ops.create_cube(self.bm, size=1)["verts"]
        for v in verts:
            k = top if v.co.z > 0 else 1
            v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, (v.co.z + 0.5) * size[2]))
        if bev:
            kanten = list({e for v in verts for e in v.link_edges})
            neu = bmesh.ops.bevel(self.bm, geom=kanten, offset=bev, segments=1, affect="EDGES")
            verts = list({v for f in neu["faces"] for v in f.verts} | {v for v in verts if v.is_valid})
        self._finish(verts, mat, at, rz)

    def cone(self, r1, r2, h, at, mat, seg=8, rz=0.0, smooth=None):
        verts = bmesh.ops.create_cone(
            self.bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=h,
            matrix=Matrix.Translation((0, 0, h / 2)))["verts"]
        self._finish(verts, mat, at, rz)
        if smooth if smooth is not None else seg >= 10:
            for f in {f for v in verts for f in v.link_faces}:
                f.smooth = abs(f.normal.z) < 0.95 or len(f.verts) < 5

    def rohr(self, p, q, r, mat, seg=6, r2=None):
        """Stab von p nach q: Balken, Rohre, Arme"""
        p, q = Vector(p), Vector(q)
        weg = q - p
        dreh = Vector((0, 0, 1)).rotation_difference(weg.normalized()).to_matrix().to_4x4()
        verts = bmesh.ops.create_cone(
            self.bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=weg.length,
            matrix=Matrix.Translation(p) @ dreh @ Matrix.Translation((0, 0, weg.length / 2)))["verts"]
        self._finish(verts, mat, smooth=False)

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

    def stein(self, r, at, mat="fels", squash=0.7, seed=0, sub=1, zack=0.18):
        rnd = random.Random(seed)
        verts = bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=r)["verts"]
        for v in verts:
            v.co *= rnd.uniform(1 - zack, 1 + zack * 0.7)
        if sub > 1 and mat.startswith("fels"):  # Fels bricht in Flaechen: ein paar Schnitte aus allen Richtungen
            for _ in range(11):
                d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.8))).normalized()
                weit = r * rnd.uniform(0.62, 0.84)
                for v in verts:
                    v.co -= max(0.0, v.co.dot(d) - weit) * d
        for v in verts:
            v.co.z *= squash
        self._finish(verts, mat, at, rnd.uniform(0, 6))

    def kugel(self, r, at, mat, squash=1.0, sub=2):
        verts = bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=r)["verts"]
        for v in verts:
            v.co.z *= squash
        self._finish(verts, mat, at, 0, True)

    def ring(self, profil, mat, at=(0, 0, 0), seg=16, smooth=True):
        """Dreht ein Profil aus (Radius, Hoehe) um die Achse: Kuppeln, Zwiebeltuerme, Raeder."""
        kreise = [[self.bm.verts.new((r * math.cos(i * math.tau / seg), r * math.sin(i * math.tau / seg), z)) for i in range(seg)]
                  for r, z in profil]
        for unten, oben in zip(kreise, kreise[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                self.bm.faces.new((unten[i], unten[j], oben[j], oben[i]))
        self.bm.faces.new(kreise[0][::-1])
        self.bm.faces.new(kreise[-1])
        self._finish([v for k in kreise for v in k], mat, at, 0, smooth)

    # Bausteine

    def insel(self, gras="gras", seed=1, rand="erde"):
        """Ein Stueck Landschaft: gewellter Rand, darunter Erde und Fels"""
        rnd = random.Random(seed)
        n = 20
        stoer = [rnd.uniform(-0.16, 0.12) for _ in range(n)]
        ringe = [(4.35, 0.0, 0.5, gras), (4.97, -0.12, 1, gras), (4.92, -0.42, 1, gras), (4.55, -0.62, 1.2, rand),
                 (4.05, -1.05, 1.4, rand), (3.1, -1.55, 2.2, "fels"), (1.5, -1.95, 2.0, "fels")]
        kreise = []
        for r, z, k, _ in ringe:
            kreise.append([self.bm.verts.new(((r + k * stoer[i]) * math.cos(i * math.tau / n),
                                              (r + k * stoer[i]) * math.sin(i * math.tau / n),
                                              z + (rnd.uniform(-0.14, 0.14) if z < -0.5 else 0))) for i in range(n)])
        oben = self.bm.faces.new(kreise[0])
        teile = {gras: [oben], rand: [], "fels": [self.bm.faces.new(kreise[-1][::-1])]}
        for a, (unten, b) in zip(kreise, zip(kreise[1:], ringe[1:])):
            for i in range(n):
                j = (i + 1) % n
                teile[b[3]].append(self.bm.faces.new((a[i], unten[i], unten[j], a[j])))
        for mat, flaechen in teile.items():
            if mat not in self.mats:
                self.mats.append(mat)
            for f in flaechen:
                f.material_index = self.mats.index(mat)
        for i in range(7):  # Grasbueschel und Steinchen am Rand
            w, r = rnd.uniform(0, math.tau), rnd.uniform(3.9, 4.5)
            at = (r * math.cos(w), r * math.sin(w), -0.03)
            if i % 3:
                self.cone(0.13, 0.0, 0.34, at, "gras2" if gras == "gras" else gras, 4, w)
            else:
                self.stein(0.2, at, "fels2", 0.7, seed * 9 + i)

    def tanne(self, at, h, schnee=False, seed=0):
        x, y, z = at
        self.cone(0.13 * h / 2.6, 0.1 * h / 2.6, h * 0.25, (x, y, z), "holz2", 5)
        for k in range(4):
            r = h * (0.33 - k * 0.07)
            hoch = z + h * (0.16 + k * 0.19)
            self.cone(r, r * 0.12, h * 0.3, (x, y, hoch), ("tanne", "tanne2")[k % 2], 7, seed + k * 0.5)
            if schnee:
                self.cone(r * 0.72, 0.02, h * 0.215, (x, y, hoch + h * 0.1), "schnee", 7, seed + k * 0.5)

    def baum(self, at, h, seed=0, mat="laub"):
        x, y, z = at
        rnd = random.Random(seed)
        self.cone(0.16, 0.1, h * 0.5, (x, y, z), "holz2", 5)
        for i in range(4):
            w = i * 2.1 + seed
            r = h * rnd.uniform(0.2, 0.28)
            self.stein(r, (x + math.cos(w) * h * 0.14, y + math.sin(w) * h * 0.14, z + h * (0.52 + 0.1 * i)), mat if i % 2 else "gras2", 0.85, seed + i, 1, 0.1)

    def busch(self, at, r, seed=0, mat="laub"):
        self.stein(r, at, mat, 0.75, seed, 1, 0.12)
        self.stein(r * 0.7, (at[0] + r * 0.8, at[1] - r * 0.2, at[2] - 0.04), "gras2", 0.75, seed + 1, 1, 0.12)

    def fenster(self, at, b=0.5, h=0.7, rz=0.0, laden=None, rahmen="weiss"):
        with self.an(at, rz):
            self.box((b + 0.16, 0.07, h + 0.16), (0, 0, -0.08), rahmen)
            self.box((b, 0.09, h), (0, -0.01, 0), "glas")
            self.box((0.05, 0.11, h), (0, -0.01, 0), rahmen)
            self.box((b + 0.26, 0.16, 0.07), (0, -0.04, -0.13), rahmen)
            if laden:
                for s in (-1, 1):
                    self.box((b * 0.52, 0.08, h + 0.1), (s * (b * 0.76 + 0.1), -0.03, -0.05), laden)

    def dach(self, w, d, h, at, mat, over=0.3, dick=0.2, rz=0.0):
        """Satteldach aus zwei Platten, der First laeuft entlang y."""
        with self.an(at, rz):
            f = h / (w / 2)
            for s in (-1, 1):
                self.prism([(0, h), (s * (w / 2 + over), -over * f), (s * (w / 2 + over), -over * f + dick), (0, h + dick * 1.15)],
                           d + 2 * over, (0, 0, 0), mat)
            self.box((0.2, d + 2 * over + 0.06, 0.12), (0, 0, h + dick * 0.9), mat)

    def zinnen(self, laenge, at, mat, rz=0.0, tief=0.36, breit=0.34, hoch=0.34):
        with self.an(at, rz):
            n = max(2, round(laenge / (breit * 1.9)))
            for k in range(n):
                self.box((breit, tief, hoch), (-laenge / 2 + breit / 2 + k * (laenge - breit) / (n - 1), 0, 0), mat)

    def fahne(self, at, h, mat, b=1.1, stange="stahl"):
        x, y, z = at
        self.cone(0.05, 0.04, h, at, stange, 6)
        self.kugel(0.09, (x, y, z + h), "gelb", 1, 1)
        self.prism([(0, 0), (b * 0.5, 0.06), (b, 0), (b, 0.62), (b * 0.5, 0.68), (0, 0.62)], 0.05, (x + 0.04, y, z + h - 0.72), mat)

    def rad(self, at, r, rz=0.0, mat="holz", speichen=8, dick=0.13):
        """Speichenrad, die Achse zeigt nach x."""
        with self.an(at, rz):
            n = 12
            for i in range(n):
                a, b = i * math.tau / n, (i + 1) * math.tau / n
                pts = [(k * math.cos(w), k * math.sin(w)) for k, w in ((r, a), (r, b), (r * 0.8, b), (r * 0.8, a))]
                self.prism(pts, dick, (0, 0, 0), mat, math.pi / 2)
            for i in range(speichen):
                a = i * math.tau / speichen
                self.rohr((0, 0, 0), (0, r * 0.82 * math.cos(a), r * 0.82 * math.sin(a)), r * 0.06, mat, 4)
            self.rohr((-dick, 0, 0), (dick, 0, 0), r * 0.2, "stahl", 8)

    def build(self, coll):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        for f in self.oben:
            f.normal_update()
            if f.normal.z < 0:
                f.normal_flip()
        bmesh.ops.triangulate(self.bm, faces=[f for f in self.bm.faces if len(f.verts) > 4])
        schatten(self.bm)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(material(m))
        me.color_attributes.active_color = me.color_attributes["schatten"]
        ob = bpy.data.objects.new(self.name, me)
        coll.objects.link(ob)
        return ob


def schatten(bm, strahlen=56, weit=3.2):
    """Wie viel Himmel sieht jede Ecke? Ecken in Winkeln werden dunkler, wie bei bewoelktem Himmel."""
    bm.normal_update()
    baum = BVHTree.FromBMesh(bm)
    farbe = bm.loops.layers.color.new("schatten")
    rnd = random.Random(7)
    richtungen = []
    for i in range(strahlen):  # gleichmaessig ueber die Halbkugel, zur Mitte hin dichter
        z = math.sqrt(1 - (i + 0.5) / strahlen)
        w = i * 2.399963 + rnd.uniform(0, 0.2)
        r = math.sqrt(1 - z * z)
        richtungen.append(Vector((r * math.cos(w), r * math.sin(w), z)))
    for f in bm.faces:
        mitte = f.calc_center_median()
        dreh = Vector((0, 0, 1)).rotation_difference(f.normal).to_matrix()
        dirs = [dreh @ d for d in richtungen]
        for l in f.loops:
            p = l.vert.co.lerp(mitte, 0.28) + f.normal * 0.012
            zu = 0.0
            for d in dirs:
                treffer = baum.ray_cast(p, d, weit)
                if treffer[0] is not None:
                    zu += 1 - 0.55 * treffer[3] / weit
            # Nie ganz dunkel, und in wenigen Stufen, damit sich Ecken teilen lassen
            hell = round(max(0.5, 1 - 0.72 * zu / strahlen) * 20) / 20
            l[farbe] = (hell, hell, hell, 1)


# Orte


def burg():
    m = Model("burg")
    m.insel(seed=2)
    m.stein(4.1, (0.1, 0.3, -0.2), "fels", 0.36, 11, 2, 0.12)
    m.cone(3.75, 3.6, 0.5, (0, 0.3, 0.95), "gras2", 12, 0.2, False)
    g, w, h = 1.4, 2.4, 1.35
    ecken = ((-w, -w + 0.3), (w, -w + 0.3), (w, w + 0.3), (-w, w + 0.3))
    for (ax, ay), (bx, by) in zip(ecken, ecken[1:] + ecken[:1]):
        rz = math.atan2(by - ay, bx - ax)
        mitte = ((ax + bx) / 2, (ay + by) / 2, g - 0.4)
        m.box((2 * w, 0.42, h + 0.4), mitte, "stein", rz)
        m.zinnen(2 * w - 1.2, (mitte[0], mitte[1], g + h), "stein", rz, 0.42)
    for i, (x, y) in enumerate(ecken):
        hoch = (1.95, 2.2, 2.7, 2.4)[i]
        m.cone(0.78, 0.68, hoch + 0.5, (x, y, g - 0.5), "stein", 12)
        m.cone(0.84, 0.84, 0.26, (x, y, g + hoch), "stein2", 12)
        m.cone(0.98, 0.0, 1.45, (x, y, g + hoch + 0.26), "ziegel", 12)
        m.box((0.13, 0.1, 0.42), (x, y - 0.72, g + hoch * 0.55), "dunkel")
    m.box((1.35, 0.95, 2.1), (0, -w + 0.2, g - 0.3), "stein2", 0, 1, 0.04)  # Torhaus
    m.zinnen(1.35, (0, -w - 0.12, g + 1.8), "stein2", 0, 0.3, 0.24, 0.26)
    m.prism([(-0.4, 0), (0.4, 0), (0.4, 0.75), (0.2, 1.05), (-0.2, 1.05), (-0.4, 0.75)], 0.1, (0, -w - 0.28, g - 0.25), "holz2")
    m.box((0.8, 1.5, 0.14), (0, -w - 1.0, g - 0.38), "holz")
    m.box((1.6, 1.6, 4.0), (-0.85, 1.35, g), "stein", 0, 0.95, 0.05)  # Bergfried
    m.box((1.86, 1.86, 0.75), (-0.85, 1.35, g + 3.9), "holz", 0, 1, 0.04)
    for s in (-0.55, 0, 0.55):
        m.box((0.24, 0.06, 0.34), (-0.85 + s, 1.35 - 0.95, g + 4.1), "dunkel")
    m.cone(1.52, 0.0, 1.9, (-0.85, 1.35, g + 4.65), "ziegel2", 4, math.pi / 4)
    for z in (1.5, 2.8):
        m.box((0.2, 0.1, 0.5), (-0.85, 1.35 - 0.8, g + z), "dunkel")
    m.box((2.0, 1.5, 1.95), (1.15, 1.35, g), "putz", 0, 1, 0.03)  # Palas
    m.dach(1.5, 2.0, 1.05, (1.15, 1.35, g + 1.95), "ziegel", 0.16, 0.14, math.pi / 2)
    for x in (0.65, 1.2, 1.75):
        m.fenster((x, 0.58, g + 1.1), 0.24, 0.42)
    m.fahne((-0.85, 1.35, g + 6.4), 1.5, "rot", 0.95)
    m.busch((-3.7, -1.9, 0.25), 0.55, 3)
    m.tanne((3.9, 0.6, 0.0), 2.2, seed=1)
    m.tanne((-4.0, 1.2, 0.0), 1.8, seed=2)
    return m


def ruine():
    m = Model("ruine")
    m.insel(seed=3)
    m.stein(3.9, (0.0, 0.4, -0.3), "fels", 0.33, 21, 2, 0.13)
    m.cone(3.3, 3.1, 0.4, (0, 0.4, 0.75), "gras2", 11, 0.3, False)
    g = 1.05
    # Turm, dem eine Ecke fehlt: vier Waende mit gebrochener Krone
    kronen = ([(-1.05, 0), (1.05, 0), (1.05, 3.1), (0.6, 3.5), (0.35, 2.7), (-0.1, 3.0), (-0.5, 4.2), (-1.05, 4.5)],
              [(-1.05, 0), (1.05, 0), (1.05, 1.2), (0.55, 1.5), (0.25, 2.3), (-0.3, 2.5), (-1.05, 3.1)],
              [(-1.05, 0), (1.05, 0), (1.05, 5.0), (0.5, 5.2), (0.2, 4.7), (-0.4, 4.9), (-1.05, 1.2)],
              [(-1.05, 0), (1.05, 0), (1.05, 4.5), (0.4, 4.9), (0.0, 4.6), (-0.5, 5.1), (-1.05, 5.0)])
    with m.an((-1.3, 1.0, g - 0.2)):
        for i, krone in enumerate(kronen):
            with m.an((0, 0, 0), i * math.pi / 2):
                m.prism(krone, 0.4, (0, -0.88, 0), "stein" if i % 2 else "stein2")
        m.box((0.42, 0.44, 0.95), (-0.25, -0.88, 1.2), "dunkel")
        m.box((0.2, 0.44, 0.6), (0.3, 0.88, 3.2), "dunkel")
    # Mauer mit Fensterbogen
    with m.an((1.5, 1.7, g - 0.2), 0.12):
        m.prism([(-1.7, 0), (-1.7, 2.1), (-1.1, 2.7), (-0.85, 2.3), (-0.85, 0)], 0.42, (0, 0, 0), "stein")
        m.prism([(0.05, 0), (0.05, 2.5), (0.6, 2.0), (0.9, 1.1), (1.5, 0.8), (1.7, 0)], 0.42, (0, 0, 0), "stein")
        m.box((0.95, 0.42, 0.75), (-0.4, 0, 0), "stein")
        bogen = [(0.45 * math.cos(w), 1.55 + 0.45 * math.sin(w)) for w in (0, 0.6, 1.2, 1.94, 2.54, 3.14)]
        m.prism([(0.45, 2.4), (-0.45, 2.55)] + [(x, z) for x, z in bogen[::-1]], 0.42, (-0.4, 0, 0), "stein2")
    with m.an((2.6, -0.4, g - 0.25), math.pi / 2 - 0.2):
        m.prism([(-1.5, 0), (-1.5, 0.7), (-0.8, 1.2), (-0.2, 0.8), (0.5, 1.5), (0.9, 0.9), (1.4, 1.0), (1.4, 0)], 0.4, (0, 0, 0), "stein2")
    for i, (x, y, r) in enumerate(((0.4, -1.3, 0.42), (1.1, -1.7, 0.3), (0.7, -0.7, 0.26), (-0.4, -1.9, 0.34), (1.7, 0.4, 0.3), (-2.9, -1.0, 0.36))):
        m.box((r * 1.7, r * 1.2, r), (x, y, g - 0.02), ("stein", "stein2")[i % 2], i * 1.3, 0.9, 0.05)
    for x, y, z, r in ((-2.4, 0.2, 1.7, 0.42), (-2.35, 0.3, 2.4, 0.33), (-0.2, 1.7, 1.5, 0.4), (3.0, 1.5, 1.3, 0.45), (2.2, 1.45, 1.5, 0.35)):
        m.stein(r, (x, y, z), "laub", 0.9, int(x * 10) + 60, 1, 0.12)
    m.baum((3.5, -1.9, 0.1), 2.7, 5)
    m.busch((-3.6, -1.7, 0.15), 0.5, 8)
    m.tanne((-3.9, 1.7, 0.0), 2.3, seed=3)
    return m


def lost():
    """Verlassenes Grandhotel: loechriges Mansarddach, vernagelte Fenster, kahler Baum"""
    m = Model("lost")
    m.insel("gras2", 4)
    m.box((7.4, 4.2, 0.25), (0, 0.7, -0.02), "weg", 0, 1, 0.05)
    m.box((6.6, 2.9, 3.0), (0, 0.9, 0.2), "putz", 0, 1, 0.04)
    m.box((2.0, 3.3, 3.9), (0, 0.85, 0.2), "putz", 0, 1, 0.04)
    for z in (1.6, 3.1):
        m.box((6.75, 3.02, 0.1), (0, 0.9, z), "stein2")
    m.box((2.16, 3.46, 0.14), (0, 0.85, 4.1), "stein2")
    rnd = random.Random(5)
    for s in (-1, 1):
        for i, x in enumerate((1.45, 2.15, 2.85)):
            for z in (0.55, 1.95):
                m.box((0.5, 0.08, 0.85), (s * x, -0.57, z), "dunkel")
                if rnd.random() < 0.6:  # Bretter davor
                    for k in range(2):
                        with m.an((s * x, -0.63, z + 0.2 + k * 0.36), 0):
                            m.prism([(-0.34, -0.06 + 0.12 * k), (0.34, 0.06 - 0.1 * k), (0.34, 0.2 - 0.1 * k), (-0.34, 0.08 + 0.12 * k)], 0.06, (0, 0, 0), "holz")
                else:
                    m.box((0.22, 0.07, 0.95), (s * x - 0.4, -0.6, z - 0.04), "gruen")
        # Dach: links fehlt die Haelfte, die Sparren liegen frei
        if s > 0:
            m.prism([(1.0, 0), (3.45, 0), (3.0, 1.15), (1.0, 1.15)], 3.1, (0, 0.9, 3.2), "schiefer")
        else:
            m.prism([(-2.1, 0), (-1.0, 0), (-1.0, 1.15), (-1.7, 1.15), (-1.5, 0.7), (-1.95, 0.5)], 3.1, (0, 0.9, 3.2), "schiefer")
            for x in (-2.35, -2.85, -3.3):
                m.rohr((x, -0.55, 3.2), (x + 0.12, 0.9, 4.3), 0.06, "holz2", 4)
                m.rohr((x, 2.35, 3.2), (x + 0.12, 0.9, 4.3), 0.06, "holz2", 4)
            m.rohr((-1.8, 0.9, 4.3), (-3.3, 0.9, 4.22), 0.07, "holz2", 4)
    m.ring([(1.5, 0), (1.42, 0.5), (1.15, 1.0), (0.7, 1.35), (0.2, 1.5)], "kupfer", (0, 0.85, 4.24), 12)  # Mittelkuppel
    m.cone(0.07, 0.03, 0.9, (0, 0.85, 5.7), "stahl", 6)
    m.box((0.95, 0.1, 1.5), (0, -0.82, 0.2), "holz2")
    m.box((1.7, 0.9, 0.12), (0, -1.1, 1.85), "stein2")
    for s in (-1, 1):
        m.cone(0.1, 0.1, 1.65, (s * 0.7, -1.42, 0.2), "weiss", 8)
    for z in (2.35, 3.2):
        m.box((0.7, 0.08, 0.6), (0, -0.82, z), "dunkel")
    m.box((0.5, 0.06, 0.12), (0.45, -0.86, 2.6), "holz", 0.0)
    # Kahler Baum
    x, y = 3.9, -1.7
    m.rohr((x, y, 0), (x + 0.1, y, 1.7), 0.16, "holz2", 6, 0.1)
    for a, b, h in ((0.75, 0.1, 2.7), (-0.65, 0.25, 2.55), (0.2, -0.5, 2.9), (-0.15, 0.5, 2.3)):
        m.rohr((x + 0.1, y, 1.4 + h * 0.08), (x + a, y + b, h), 0.075, "holz2", 4, 0.02)
        m.rohr((x + a * 0.6, y + b * 0.6, 1.4 + h * 0.3), (x + a * 0.6 + b, y + b * 0.6 + a * 0.4, h * 0.98), 0.045, "holz2", 4, 0.01)
    for i in range(5):  # Zaun, zwei Latten fehlen
        if i != 2:
            m.box((0.12, 0.1, 0.75), (-3.7 + i * 0.55, -2.6, -0.02), "holz2", 0.1 * (i % 2))
    m.rohr((-3.8, -2.6, 0.5), (-2.75, -2.62, 0.45), 0.05, "holz2", 4)
    m.busch((-2.9, -1.3, 0.2), 0.42, 31, "gras2")
    m.busch((2.6, -1.4, 0.2), 0.36, 33, "laub")
    return m


def berghuette():
    m = Model("berghuette")
    m.insel(seed=5)
    m.stein(1.6, (3.3, 2.4, 0.1), "fels2", 0.75, 3, 2)
    m.box((4.5, 3.5, 1.35), (0, 0.4, -0.05), "stein2", 0, 1, 0.05)
    for i, (x, z, b) in enumerate(((-1.7, 0.2, 0.5), (-0.95, 0.72, 0.45), (1.75, 0.25, 0.5), (0.95, 0.8, 0.4), (1.95, 0.85, 0.35))):
        m.box((b, 0.06, 0.26), (x, -1.36, z), "fels2", 0, 1, 0.03)
    m.box((4.3, 3.3, 1.45), (0, 0.4, 1.3), "holz")
    m.prism([(-2.15, 0), (2.15, 0), (0, 1.55)], 3.3, (0, 0.4, 2.75), "holz")
    for k in range(4):  # Balkenlagen
        m.box((4.42, 3.42, 0.06), (0, 0.4, 1.55 + k * 0.34), "holz2")
    m.dach(4.3, 3.3, 1.55, (0, 0.4, 2.75), "schiefer", 0.55, 0.2)
    for i, (x, y) in enumerate(((-1.3, -0.6), (-1.7, 0.7), (1.4, -0.3), (1.8, 1.2), (0.8, 1.5))):  # Steine auf dem Dach
        m.stein(0.19, (x, y, 2.98 + 1.55 * (1 - abs(x) / 2.15)), "fels2", 0.7, 80 + i)
    m.box((0.6, 0.6, 1.5), (1.05, 1.2, 3.4), "stein2", 0, 1, 0.04)
    m.box((0.76, 0.76, 0.14), (1.05, 1.2, 4.9), "stein")
    y = 0.4 - 1.65
    m.box((0.85, 0.12, 1.25), (0, y - 0.1, 0.0), "holz2")
    m.box((0.62, 0.14, 1.05), (0, y - 0.12, 0.05), "holz")
    for x in (-1.35, 1.35):
        m.fenster((x, y - 0.05, 1.75), 0.55, 0.62, 0, "rot")
        m.box((1.0, 0.24, 0.16), (x, y - 0.16, 1.48), "holz2")
        for k in range(4):
            m.stein(0.12, (x - 0.36 + k * 0.24, y - 0.2, 1.7), ("rosa", "rot")[k % 2], 1, 90 + k)
    m.fenster((0, y - 0.05, 3.15), 0.46, 0.5, 0, "rot")
    # Die Fahne: web/src/modelle.ts macht aus dem Kreuz in Oesterreich einen Streifen und kennt diese Stelle.
    m.cone(0.07, 0.05, 4.7, (-3.4, -1.7, 0), "weiss", 6)
    m.box((1.3, 0.07, 1.3), (-2.72, -1.7, 3.2), "rot")
    m.box((0.84, 0.11, 0.26), (-2.72, -1.7, 3.72), "weiss")
    m.box((0.26, 0.11, 0.84), (-2.72, -1.7, 3.43), "weiss")
    m.box((3.0, 1.5, 0.12), (1.9, -2.45, 0.0), "weg")  # Terrasse mit Tisch und Baenken
    m.box((1.7, 0.55, 0.1), (1.95, -2.5, 0.72), "hell")
    for s in (-1, 1):
        m.box((0.12, 0.4, 0.62), (1.95 + s * 0.6, -2.5, 0.1), "holz2")
        m.box((1.7, 0.24, 0.09), (1.95, -2.5 + s * 0.58, 0.42), "hell")
        m.box((0.1, 0.18, 0.34), (1.4, -2.5 + s * 0.58, 0.1), "holz2")
        m.box((0.1, 0.18, 0.34), (2.5, -2.5 + s * 0.58, 0.1), "holz2")
    for r in range(3):  # Holzbeige
        for k in range(4 - r):
            m.rohr((-2.35, -0.4 + k * 0.36 + r * 0.18, 0.18 + r * 0.31), (-2.95, -0.4 + k * 0.36 + r * 0.18, 0.18 + r * 0.31), 0.17, "hell", 6)
    m.tanne((-3.6, 2.0, 0), 3.0, seed=1)
    return m


def gasthof():
    m = Model("gasthof")
    m.insel(seed=6)
    m.box((6.6, 1.3, 0.1), (0, -2.0, -0.02), "weg")
    m.box((5.2, 3.4, 1.5), (0, 0.6, 0), "weiss", 0, 1, 0.04)
    m.box((5.0, 3.3, 1.5), (0, 0.6, 1.5), "holz")
    m.prism([(-2.5, 0), (2.5, 0), (0, 1.45)], 3.3, (0, 0.6, 3.0), "holz")
    m.dach(5.0, 3.3, 1.45, (0, 0.6, 3.0), "ziegel2", 0.65, 0.2)
    y = 0.6 - 1.7
    m.box((5.5, 0.75, 0.13), (0, y - 0.3, 1.5), "holz2")  # Balkon
    m.box((5.5, 0.09, 0.42), (0, y - 0.63, 1.62), "hell")
    for k in range(9):
        m.box((0.1, 0.13, 0.5), (-2.6 + k * 0.65, y - 0.63, 1.6), "holz2")
        m.stein(0.17, (-2.35 + k * 0.59, y - 0.7, 2.12), ("rosa", "rot", "rosa")[k % 3], 0.9, 40 + k)
    for x in (-1.75, 0, 1.75):
        m.fenster((x, y + 0.02, 2.1), 0.5, 0.62, 0, "gruen")
    m.fenster((-0.55, y + 0.02, 3.35), 0.4, 0.45, 0, "gruen")
    m.fenster((0.75, y + 0.02, 3.35), 0.4, 0.45, 0, "gruen")
    for x in (-1.8, 1.8):
        m.fenster((x, y - 0.01, 0.55), 0.75, 0.6)
    m.box((0.95, 0.12, 1.25), (0, y - 0.03, 0), "holz2")
    m.box((0.6, 0.6, 1.2), (-1.3, 1.4, 3.8), "weiss", 0, 1, 0.03)
    m.box((0.74, 0.74, 0.12), (-1.3, 1.4, 5.0), "ziegel2")
    m.rohr((2.62, y + 0.1, 2.6), (3.6, y - 0.5, 2.6), 0.045, "stahl", 5)  # Wirtshausschild
    with m.an((3.35, y - 0.35, 1.75), -0.54):
        m.box((0.85, 0.1, 0.72), (0, 0, 0), "gelb", 0, 1, 0.03)
        m.box((0.55, 0.13, 0.12), (0, 0, 0.18), "holz2")  # Bett
        m.box((0.1, 0.13, 0.36), (-0.27, 0, 0.14), "holz2")
        m.box((0.18, 0.13, 0.1), (-0.12, 0, 0.31), "weiss")
    for s in (-1, 1):
        m.cone(0.24, 0.3, 0.36, (s * 0.85, y - 0.4, 0.05), "ziegel", 8)
        m.stein(0.34, (s * 0.85, y - 0.4, 0.62), "laub", 1, 50 + s, 1, 0.1)
    for i, x in enumerate((-2.6, 2.6)):  # Sonnenschirme
        m.cone(0.04, 0.04, 1.5, (x, -2.5, 0), "stahl", 5)
        m.cone(0.8, 0.05, 0.4, (x, -2.5, 1.3), ("rot", "gelb")[i], 8)
        m.cone(0.4, 0.4, 0.06, (x, -2.5, 0.62), "hell", 8)
    m.tanne((-3.9, 1.4, 0), 2.8, seed=2)
    m.baum((3.8, 1.8, 0), 2.8, 12)
    return m


def kirche():
    m = Model("kirche")
    m.insel(seed=7)
    m.box((1.1, 2.6, 0.08), (-2.0, -2.0, -0.02), "weg")
    m.box((4.8, 3.0, 2.7), (1.0, 0.5, 0), "weiss", 0, 1, 0.03)
    m.box((4.95, 3.15, 0.35), (1.0, 0.5, 0), "stein2")
    m.prism([(-1.5, 0), (1.5, 0), (0, 1.9)], 4.8, (1.0, 0.5, 2.7), "weiss", math.pi / 2)
    m.dach(3.0, 4.8, 1.9, (1.0, 0.5, 2.7), "ziegel", 0.22, 0.17, math.pi / 2)
    m.ring([(1.25, 0), (1.25, 2.2), (1.42, 2.25), (0.75, 3.1), (0.02, 3.5)], "weiss", (3.35, 0.5, 0), 10)
    m.ring([(1.44, 0), (0.77, 0.86), (0.02, 1.28)], "ziegel", (3.35, 0.5, 2.27), 10)
    m.box((1.8, 1.8, 5.0), (-2.0, 0.5, 0), "weiss", 0, 0.97, 0.04)
    for z in (0, 2.5, 4.95):
        m.box((1.95, 1.95, 0.2), (-2.0, 0.5, z), "stein2")
    m.ring([(1.28, 0), (1.05, 0.35), (0.62, 0.9), (0.5, 1.5), (0.28, 2.6), (0.03, 4.0)], "schiefer", (-2.0, 0.5, 5.15), 8, False)
    m.kugel(0.15, (-2.0, 0.5, 9.2), "gelb", 1, 1)
    m.box((0.08, 0.08, 0.8), (-2.0, 0.5, 9.3), "gelb")
    m.box((0.46, 0.08, 0.08), (-2.0, 0.5, 9.75), "gelb")
    m.prism([(-0.42, 0), (0.42, 0), (0.42, 0.95), (0, 1.4), (-0.42, 0.95)], 0.12, (-2.0, -0.42, 0), "holz2")
    for rz, dx, dy in ((0, 0, -0.9), (-math.pi / 2, -0.9, 0)):  # Uhr und Schalloeffnung
        with m.an((-2.0 + dx, 0.5 + dy, 0), rz):
            m.rohr((0, 0, 4.0), (0, -0.07, 4.0), 0.48, "schiefer", 12)
            m.rohr((0, -0.07, 4.0), (0, -0.09, 4.0), 0.4, "weiss", 12)
            m.box((0.06, 0.05, 0.32), (0, -0.11, 4.0), "gelb")
            m.box((0.24, 0.05, 0.06), (0.1, -0.11, 3.98), "gelb")
            m.prism([(-0.24, 0), (0.24, 0), (0.24, 0.45), (0, 0.72), (-0.24, 0.45)], 0.1, (0, 0, 2.75), "dunkel")
    for x in (-0.35, 0.95, 2.25):
        m.prism([(-0.27, 0), (0.27, 0), (0.27, 1.0), (0, 1.4), (-0.27, 1.0)], 0.08, (x, -1.02, 0.85), "stein")
        m.prism([(-0.19, 0.08), (0.19, 0.08), (0.19, 0.96), (0, 1.26), (-0.19, 0.96)], 0.12, (x, -1.03, 0.85), "glas")
    for x in (0.3, 1.6):
        m.box((0.3, 0.5, 1.9), (x, -1.15, 0), "stein2", 0, 0.8)
    for i, (x, y) in enumerate(((0.9, -2.6), (1.8, -2.9), (2.7, -2.4))):  # Friedhof
        m.box((0.13, 0.1, 0.75), (x, y, 0), "stein2")
        m.box((0.44, 0.1, 0.12), (x, y, 0.42), "stein2")
        m.stein(0.14, (x, y - 0.25, 0.05), ("rot", "gelb", "rosa")[i], 0.7, 20 + i)
    m.baum((-3.9, -1.0, 0), 2.7, 21)
    m.busch((3.9, -1.5, 0.15), 0.45, 22)
    return m


def museum():
    m = Model("museum")
    m.insel(seed=8)
    for i in range(4):
        m.box((7.6 - i * 0.4, 5.3 - i * 0.4, 0.2), (0, 0.3, i * 0.2 - 0.02), "stein")
    m.box((5.6, 3.2, 2.9), (0, 0.9, 0.78), "putz", 0, 1, 0.03)
    m.prism([(-0.5, 0), (0.5, 0), (0.5, 1.7), (-0.5, 1.7)], 0.1, (0, -0.74, 0.78), "holz2")
    m.box((1.24, 0.12, 0.16), (0, -0.76, 2.48), "stein")
    for k in range(6):
        x = -2.6 + k * 1.04
        m.box((0.62, 0.62, 0.16), (x, -1.55, 0.78), "weiss")
        m.cone(0.25, 0.2, 2.5, (x, -1.55, 0.94), "weiss", 10)
        m.box((0.6, 0.6, 0.18), (x, -1.55, 3.44), "weiss")
    m.box((6.3, 4.5, 0.42), (0, 0.25, 3.62), "weiss", 0, 1, 0.04)
    m.prism([(-3.15, 0), (3.15, 0), (0, 1.35)], 4.4, (0, 0.25, 4.04), "weiss")
    m.prism([(-2.5, 0.14), (2.5, 0.14), (0, 1.12)], 0.08, (0, -1.98, 4.04), "blau")
    m.rohr((0, -2.0, 4.5), (0, -2.1, 4.5), 0.3, "gelb", 10)
    m.dach(6.3, 4.4, 1.35, (0, 0.25, 4.04), "schiefer", 0.12, 0.13)
    for s in (-1, 1):
        m.box((0.75, 0.07, 1.9), (s * 1.85, -0.76, 1.35), ("rot", "blau")[s > 0])
        m.box((0.9, 0.1, 0.09), (s * 1.85, -0.78, 3.22), "gelb")
        m.box((0.7, 0.7, 0.55), (s * 3.1, -2.15, 0.36), "stein", 0, 1, 0.05)
        m.stein(0.42, (s * 3.1, -2.15, 1.25), "laub", 1.1, 30 + s, 1, 0.08)
        m.tanne((s * 4.1, 1.6, 0), 2.1, seed=s)
    return m


def staat():
    """Kuppelbau mit zwei Fluegeln, wie das Bundeshaus"""
    m = Model("staat")
    m.insel(seed=9)
    m.box((8.6, 4.0, 0.28), (0, 0.6, -0.02), "stein", 0, 1, 0.06)
    for s in (-1, 1):
        m.box((2.6, 2.5, 2.5), (s * 2.75, 0.8, 0.24), "putz", 0, 1, 0.03)
        m.box((2.75, 2.65, 0.14), (s * 2.75, 0.8, 2.7), "weiss")
        m.prism([(-1.35, 0), (1.35, 0), (0.95, 0.75), (-0.95, 0.75)], 2.55, (s * 2.75, 0.8, 2.84), "kupfer")
        for x in (2.0, 2.75, 3.5):
            m.fenster((s * x, -0.47, 0.6), 0.34, 0.6)
            m.fenster((s * x, -0.47, 1.7), 0.34, 0.65)
        m.fahne((s * 3.75, -1.7, 0.2), 3.2, "rot" if s < 0 else "weiss", 1.0)
    m.box((3.0, 3.3, 3.1), (0, 0.6, 0.24), "putz", 0, 1, 0.04)
    m.prism([(-1.6, 0), (1.6, 0), (0, 0.85)], 0.7, (0, -1.05, 3.34), "weiss")
    m.box((3.2, 3.45, 0.18), (0, 0.6, 3.26), "weiss")
    for k in range(4):
        x = -1.05 + k * 0.7
        m.cone(0.15, 0.13, 2.4, (x, -1.25, 0.8), "weiss", 8)
    m.box((2.7, 0.55, 0.56), (0, -1.25, 0.24), "stein")
    m.box((0.7, 0.1, 0.52), (0, -1.55, 0.25), "holz2")
    for x in (-0.7, 0, 0.7):
        m.box((0.36, 0.08, 1.4), (x, -1.07, 1.1), "glas")
    m.cone(1.38, 1.38, 1.0, (0, 0.6, 3.4), "putz", 16)
    for k in range(10):
        w = k * math.tau / 10
        with m.an((1.38 * math.cos(w), 0.6 + 1.38 * math.sin(w), 3.55), w + math.pi / 2):
            m.box((0.34, 0.1, 0.6), (0, 0, 0), "glas")
    m.cone(1.52, 1.52, 0.16, (0, 0.6, 4.4), "weiss", 16)
    m.ring([(1.46, 0), (1.4, 0.45), (1.2, 0.95), (0.86, 1.35), (0.42, 1.6)], "kupfer", (0, 0.6, 4.56), 16)
    for k in range(8):  # goldene Rippen
        w = k * math.tau / 8
        for (r1, z1), (r2, z2) in zip(((1.47, 0), (1.41, 0.45), (1.21, 0.95)), ((1.41, 0.45), (1.21, 0.95), (0.87, 1.35))):
            m.rohr((r1 * math.cos(w), 0.6 + r1 * math.sin(w), 4.56 + z1), (r2 * math.cos(w), 0.6 + r2 * math.sin(w), 4.56 + z2), 0.045, "gelb", 4)
    m.cone(0.36, 0.34, 0.65, (0, 0.6, 6.14), "weiss", 8)
    m.cone(0.46, 0.0, 0.7, (0, 0.6, 6.79), "kupfer", 8)
    m.box((0.08, 0.08, 0.55), (0, 0.6, 7.45), "gelb")
    m.box((0.34, 0.08, 0.08), (0, 0.6, 7.75), "gelb")
    for s in (-1, 1):
        m.busch((s * 2.4, -2.3, 0.15), 0.36, 60 + s)
    return m


def denkmal():
    m = Model("denkmal")
    m.insel(seed=10)
    for i, s in enumerate((5.0, 4.1, 3.2)):
        m.box((s, s, 0.34), (0, 0.3, i * 0.34 - 0.02), "stein", 0, 1, 0.05)
    m.box((2.1, 2.1, 1.7), (0, 0.3, 1.0), "stein2", 0, 0.92, 0.05)
    m.box((2.25, 2.25, 0.2), (0, 0.3, 2.68), "stein", 0, 1, 0.04)
    m.box((1.2, 0.08, 0.8), (0, -0.74, 1.4), "bronze", 0, 1, 0.02)
    for k in range(3):
        m.box((0.85 - 0.2 * (k == 2), 0.05, 0.07), (0, -0.79, 1.98 - k * 0.2), "gelb")
    m.box((1.25, 1.25, 4.4), (0, 0.3, 2.88), "stein", 0, 0.66, 0.03)
    m.cone(0.6, 0.0, 0.75, (0, 0.3, 7.26), "gelb", 4, math.pi / 4)
    for i in range(12):  # Kranz
        a = i * math.tau / 12
        m.stein(0.19, (0.52 * math.cos(a), -1.5, 1.05 + 0.52 * math.sin(a)), ("tanne", "tanne2")[i % 2], 1, 70 + i)
    m.prism([(-0.16, 0), (0.16, 0), (0.05, 0.5), (-0.05, 0.5)], 0.06, (0, -1.68, 0.2), "rot")
    pfosten = ((-2.9, -2.6), (-1.1, -3.1), (1.1, -3.1), (2.9, -2.6))
    for x, y in pfosten:  # Kette
        m.cone(0.14, 0.11, 0.75, (x, y, 0), "stahl", 8)
        m.kugel(0.14, (x, y, 0.82), "stahl", 1, 1)
    for a, b in ((0, 1), (2, 3)):
        (x1, y1), (x2, y2) = pfosten[a], pfosten[b]
        for k in range(4):
            p, q = k / 4, (k + 1) / 4
            tief = lambda t: 0.66 - 0.9 * t * (1 - t)
            m.rohr((x1 + (x2 - x1) * p, y1 + (y2 - y1) * p, tief(p)), (x1 + (x2 - x1) * q, y1 + (y2 - y1) * q, tief(q)), 0.04, "stahl", 4)
    for s in (-1, 1):
        m.tanne((s * 3.7, 1.6, 0), 2.9, seed=s)
        m.box((1.0, 0.5, 0.16), (s * 3.3, -0.9, -0.02), "erde", s * 1.2)
        for k in range(4):
            m.stein(0.15, (s * (3.2 + 0.08 * k), -1.3 + k * 0.28, 0.2), ("rot", "gelb")[k % 2], 0.9, 75 + k)
    return m


def kriegsdenkmal():
    """Breite Stele mit Helm und Feuerschale"""
    m = Model("kriegsdenkmal")
    m.insel(seed=11)
    m.box((7.0, 4.6, 0.2), (0, 0, -0.02), "stein", 0, 1, 0.05)
    m.box((5.6, 1.5, 0.45), (0, 0.9, 0.18), "stein2", 0, 1, 0.05)
    m.box((3.9, 0.9, 3.7), (0, 0.9, 0.6), "beton", 0, 0.95, 0.06)
    m.box((4.0, 1.05, 0.26), (0, 0.9, 4.28), "beton2", 0, 1, 0.05)
    m.box((0.36, 0.12, 1.9), (0, 0.42, 2.0), "bronze")
    m.box((1.2, 0.12, 0.36), (0, 0.42, 3.05), "bronze")
    for s in (-1, 1):
        for k in range(5):
            m.box((0.85, 0.05, 0.09), (s * 1.2, 0.44, 1.35 + k * 0.32), "beton2")
    m.box((1.5, 0.9, 0.5), (0, -0.35, 0.18), "stein2", 0, 1, 0.05)
    m.ring([(0.62, 0), (0.6, 0.2), (0.44, 0.52), (0.18, 0.68), (0.02, 0.72)], "gruen", (0, -0.35, 0.72), 14)  # Helm
    m.cone(0.72, 0.6, 0.12, (0, -0.35, 0.68), "gruen", 14)
    for s in (-1, 1):
        m.cone(0.16, 0.13, 1.0, (s * 2.3, -0.8, 0.18), "stahl", 8)
        m.cone(0.25, 0.55, 0.36, (s * 2.3, -0.8, 1.16), "stahl", 10)
        for k, (r, h, mat) in enumerate(((0.36, 0.7, "rot"), (0.25, 0.85, "gelb"))):
            m.cone(r, 0.0, h, (s * 2.3 + 0.04 * k, -0.8 - 0.05 * k, 1.48), mat, 6, k)
        m.tanne((s * 3.9, 1.9, 0), 3.0, seed=s + 2)
    for i in range(10):
        a = i * math.tau / 10
        m.stein(0.17, (0.45 * math.cos(a), -1.75 + 0.1 * math.sin(a), 0.66 + 0.45 * math.sin(a)), ("tanne", "tanne2")[i % 2], 1, 140 + i)
    m.prism([(-0.13, 0), (0.13, 0), (0.05, 0.4), (-0.05, 0.4)], 0.06, (0, -1.9, 0.18), "rot")
    return m


def tafel():
    m = Model("tafel")
    m.insel(seed=12)
    m.stein(2.7, (0.1, 0.8, 1.0), "fels2", 1.0, 5, 2, 0.12)
    m.stein(1.5, (-2.2, 0.9, 0.4), "fels", 0.8, 6, 2, 0.13)
    m.stein(1.2, (2.4, 1.0, 0.3), "fels", 0.8, 7, 2, 0.13)
    m.box((3.5, 0.4, 2.5), (0, -1.75, 0.55), "stein2", 0, 0.98, 0.06)
    m.box((3.1, 0.14, 2.1), (0, -1.95, 0.75), "bronze", 0, 1, 0.03)
    for k in range(5):
        m.box((2.3 - (k % 2) * 0.6, 0.06, 0.13), (0, -2.04, 2.42 - k * 0.34), "gelb")
    for s in (-1, 1):
        for z in (0.95, 2.6):
            m.kugel(0.09, (s * 1.35, -2.03, z), "gelb", 1, 1)
    m.box((3.6, 0.8, 0.3), (0, -2.7, -0.02), "holz2", 0, 1, 0.04)
    for k in range(9):
        m.stein(0.2, (-1.5 + k * 0.375, -2.7 + 0.1 * (k % 2), 0.42), ("rot", "gelb", "rosa", "weiss")[k % 4], 0.9, 40 + k)
    m.busch((-3.4, -1.0, 0.15), 0.45, 44)
    m.tanne((3.7, 1.8, 0), 2.7, seed=4)
    return m


def aussicht():
    """Felskanzel mit Gelaender, Fernrohr und Bank"""
    m = Model("aussicht")
    m.insel(seed=13)
    m.stein(3.3, (0.2, 0.6, -0.1), "fels", 0.75, 12, 2, 0.13)
    m.stein(2.0, (-2.2, 1.7, 0.2), "fels2", 0.7, 13, 2, 0.13)
    m.cone(2.9, 3.1, 0.42, (0, 0.1, 1.75), "stein2", 14, 0, False)
    m.cone(3.0, 3.0, 0.08, (0, 0.1, 2.17), "weg", 14, 0, False)
    z = 2.2
    n = 9
    punkte = [Vector((2.8 * math.cos(w), 0.1 + 2.8 * math.sin(w), z)) for w in (math.pi * (0.92 + i * 1.16 / (n - 1)) for i in range(n))]
    for p in punkte:
        m.rohr(p, p + Vector((0, 0, 1.0)), 0.07, "stahl", 6)
    for p, q in zip(punkte, punkte[1:]):
        for h in (0.5, 0.98):
            m.rohr(p + Vector((0, 0, h)), q + Vector((0, 0, h)), 0.05 if h < 0.9 else 0.08, "stahl" if h < 0.9 else "hell", 5)
    m.cone(0.42, 0.3, 0.16, (0.6, -1.2, z), "stahl", 10)  # Fernrohr
    m.cone(0.11, 0.09, 1.15, (0.6, -1.2, z + 0.14), "stahl", 8)
    m.rohr((0.9, -0.62, z + 1.32), (0.32, -1.72, z + 1.55), 0.2, "gelb", 10, 0.27)
    m.rohr((0.32, -1.72, z + 1.55), (0.25, -1.85, z + 1.58), 0.31, "stahl", 10)
    with m.an((-1.1, 0.7, z), 0.35):
        for k in range(3):
            m.box((1.8, 0.16, 0.08), (0, -0.2 + k * 0.2, 0.45), "hell")
        for k in range(2):
            m.box((1.8, 0.07, 0.18), (0, 0.32, 0.65 + k * 0.26), "hell")
        for s in (-1, 1):
            m.box((0.1, 0.5, 0.45), (s * 0.7, 0, 0), "stahl")
            m.box((0.1, 0.08, 1.0), (s * 0.7, 0.36, 0), "stahl")
    m.box((0.12, 0.12, 2.5), (1.9, 1.3, z - 0.1), "holz2")  # Wegweiser
    m.prism([(-0.9, 0), (0.4, 0), (0.4, 0.34), (-0.9, 0.34), (-1.15, 0.17)], 0.09, (1.9, 1.22, z + 1.85), "gelb")
    m.prism([(-0.3, 0), (0.9, 0), (1.15, 0.17), (0.9, 0.34), (-0.3, 0.34)], 0.09, (1.9, 1.22, z + 1.4), "gelb")
    m.tanne((3.9, 0.2, 0), 2.5, seed=5)
    m.tanne((-3.9, -0.6, 0), 2.1, seed=6)
    m.busch((2.6, -2.9, 0.1), 0.4, 15)
    return m


def see():
    m = Model("see")
    m.insel(seed=14)
    ufer = random.Random(3)
    rand = [ufer.uniform(-0.25, 0.25) for _ in range(16)]
    for r, z, mat in ((3.5, 0.03, "weg"), (3.15, 0.07, "wasser")):
        verts = [m.bm.verts.new((0.35 + (r + rand[i]) * 1.12 * math.cos(i * math.tau / 16), -0.95 + (r * 0.8 + rand[i]) * math.sin(i * math.tau / 16), z)) for i in range(16)]
        m.oben.append(m.bm.faces.new(verts))
        m._finish(verts, mat)
    m.stein(2.1, (-1.2, 2.9, 0.9), "fels", 1.35, 101, 2, 0.13)
    m.stein(1.7, (1.5, 3.0, 0.7), "fels2", 1.25, 102, 2, 0.13)
    m.stein(1.0, (-2.9, 2.2, 0.3), "fels2", 0.9, 103, 2, 0.13)
    for k, (b, z, y) in enumerate(((0.75, 1.55, 2.15), (0.95, 0.75, 1.95), (1.2, 0.05, 1.7))):  # Wasserfall in Stufen
        m.box((b, 0.3, 0.95), (0.3, y, z), "gischt", 0, 0.88, 0.05)
    for i, x in enumerate((-0.35, 0.1, 0.6, 1.0)):
        m.stein(0.26, (x, 1.35 - 0.1 * (i % 2), 0.12), "gischt", 0.7, 110 + i, 1, 0.1)
    for k in range(3):  # Wellen
        m.box((0.9 - 0.2 * k, 0.05, 0.03), (-0.9 + k * 1.3, -1.6 + 0.5 * (k % 2), 0.08), "gischt")
    for k in range(6):  # Steg
        m.box((0.75, 0.2, 0.07), (2.4 - 0.02 * k, -3.1 + k * 0.27, 0.32), "hell")
    for x, y in ((2.1, -3.0), (2.75, -3.0), (2.0, -1.8), (2.65, -1.8)):
        m.cone(0.07, 0.07, 0.62, (x, y, 0), "holz2", 5)
    with m.an((0.8, -1.9, 0.1), 0.5):  # Ruderboot
        m.prism([(-0.95, 0.4), (-0.7, 0), (0.7, 0), (1.05, 0.42), (0.8, 0.42), (0.55, 0.16), (-0.55, 0.16), (-0.72, 0.4)], 0.6, (0, 0, 0), "rot")
        for s in (-1, 1):
            m.prism([(-0.95, 0.4), (-0.7, 0), (0.7, 0), (1.05, 0.42)], 0.07, (0, s * 0.3, 0), "rot")
        m.box((0.16, 0.6, 0.06), (0, 0, 0.28), "hell")
    for i, (x, y) in enumerate(((-2.9, -2.2), (-3.15, -1.9), (-2.7, -2.5))):  # Schilf
        m.cone(0.05, 0.02, 1.2 - 0.2 * i, (x, y, 0), "gras2", 4)
        m.rohr((x, y, 0.8 - 0.15 * i), (x, y, 1.1 - 0.15 * i), 0.07, "holz2", 5)
    for i, (x, y, h) in enumerate(((-3.9, 0.7, 3.2), (4.0, 1.4, 3.4), (3.4, 2.4, 2.6), (-3.2, 1.0, 2.2), (4.1, -1.2, 2.1))):
        m.tanne((x, y, 0), h, seed=i)
    return m


def skilift():
    m = Model("skilift")
    m.insel("schnee", 15, "fels")
    m.stein(3.7, (0.9, 1.5, -0.2), "schnee", 0.5, 8, 2, 0.07)
    m.stein(1.3, (-2.6, 2.0, 0.1), "fels2", 0.8, 9, 2, 0.13)
    m.box((0.95, 0.95, 0.5), (0, 0, 0.6), "beton", 0, 1, 0.05)
    m.cone(0.3, 0.2, 5.2, (0, 0, 1.0), "stahl", 10)
    m.box((3.7, 0.3, 0.26), (0, 0, 6.1), "gelb", 0, 1, 0.04)
    for s in (-1, 1):
        x = s * 1.65
        m.box((0.16, 1.4, 0.2), (x, 0, 6.2), "stahl")
        for y in (-0.5, 0, 0.5):  # Rollen
            m.rohr((x - 0.08, y, 6.46), (x + 0.08, y, 6.46), 0.17, "dunkel", 8)
        m.rohr((x, -4.7, 6.3), (x, 4.7, 6.95), 0.045, "dunkel", 5)
        y = s * 2.3
        oben = 6.62 + y * 0.069
        m.rohr((x, y, oben), (x, y, oben - 1.45), 0.05, "stahl", 5)
        m.box((1.5, 0.6, 0.12), (x, y - 0.05, oben - 2.05), "rot", 0, 1, 0.03)
        m.box((1.5, 0.12, 0.72), (x, y + 0.25, oben - 2.0), "rot", 0, 1, 0.03)
        for t in (-1, 1):
            m.rohr((x + t * 0.68, y + 0.2, oben - 1.9), (x + t * 0.68, y, oben - 1.45), 0.04, "stahl", 4)
        m.rohr((x - 0.7, y, oben - 1.45), (x + 0.7, y, oben - 1.45), 0.05, "stahl", 5)
        m.box((1.5, 0.06, 0.06), (x, y - 0.42, oben - 1.62), "stahl")
    for i, (x, y, h) in enumerate(((-3.6, -1.9, 2.6), (3.7, -2.2, 2.9), (-3.9, 0.3, 2.0), (2.7, -3.1, 1.8))):
        m.tanne((x, y, 0), h, True, i)
    for s in (-1, 1):  # Ski im Schnee
        m.box((0.13, 0.05, 1.7), (-1.6 + s * 0.12, -2.7, 0), ("blau", "gelb")[s > 0], s * 0.15, 0.9)
        m.rohr((-1.0 + s * 0.12, -2.8, 0), (-1.0 + s * 0.1, -2.7, 1.2), 0.03, "stahl", 4)
    return m


def riesenrad():
    m = Model("riesenrad")
    m.insel(seed=16)
    m.box((6.4, 3.2, 0.26), (0, 0.4, -0.02), "stein", 0, 1, 0.05)
    mitte, r = Vector((0, 0.4, 5.0)), 3.7
    for s in (-1, 1):
        for x in (-1, 1):
            m.rohr((x * 2.2, 0.4 + s * 1.05, 0.2), (0, 0.4 + s * 0.75, 5.0), 0.16, "stahl", 6, 0.11)
        m.rohr((-1.3, 0.4 + s * 0.94, 2.3), (1.3, 0.4 + s * 0.94, 2.3), 0.08, "stahl", 5)
    n = 15
    for i in range(n):
        a, b = i * math.tau / n, (i + 1) * math.tau / n
        pa, pb = Vector((math.cos(a), 0, math.sin(a))), Vector((math.cos(b), 0, math.sin(b)))
        for s in (-1, 1):
            quer = Vector((0, s * 0.55, 0))
            m.rohr(mitte + quer + pa * r, mitte + quer + pb * r, 0.085, "weiss", 5)
            if i % 2 == (s > 0):
                m.rohr(mitte + quer * 0.8, mitte + quer + pa * r, 0.045, "weiss", 3)
        m.rohr(mitte + pa * r - Vector((0, 0.55, 0)), mitte + pa * r + Vector((0, 0.55, 0)), 0.05, "weiss", 4)
        with m.an(mitte + pa * r + Vector((0, 0, -0.75))):
            m.box((0.66, 1.0, 0.6), (0, 0, 0), "rot", 0, 1, 0.05)
            m.box((0.7, 0.82, 0.24), (0, 0, 0.24), "glas")
            m.prism([(-0.4, 0), (0.4, 0), (0, 0.22)], 1.08, (0, 0, 0.6), "ziegel2")
    m.rohr(mitte - Vector((0, 0.95, 0)), mitte + Vector((0, 0.95, 0)), 0.36, "stahl", 12)
    m.rohr(mitte - Vector((0, 1.0, 0)), mitte - Vector((0, 0.95, 0)), 0.22, "gelb", 10)
    m.box((1.2, 0.95, 1.0), (-3.4, -1.9, -0.02), "weiss", 0, 1, 0.04)  # Kasse
    for k in range(4):
        m.box((0.34, 0.4, 0.09), (-3.91 + k * 0.34, -2.5, 1.0), ("rot", "weiss")[k % 2])
    m.cone(1.0, 0.0, 0.75, (-3.4, -1.9, 0.98), "rot", 4, math.pi / 4)
    m.box((0.6, 0.08, 0.4), (-3.4, -2.38, 0.42), "glas")
    m.baum((3.6, -1.7, 0), 2.4, 17)
    m.busch((1.9, -2.6, 0.12), 0.4, 18)
    return m


def pavillon():
    m = Model("pavillon")
    m.insel(seed=17)
    m.box((1.5, 2.4, 0.08), (0, -3.2, -0.02), "weg")
    for i, r in enumerate((3.5, 3.2, 2.9)):
        m.cone(r, r, 0.2, (0, 0.2, i * 0.2 - 0.02), "stein", 16)
    for i in range(8):
        a = (i + 0.5) * math.tau / 8
        x, y = 2.35 * math.cos(a), 0.2 + 2.35 * math.sin(a)
        m.box((0.6, 0.6, 0.14), (x, y, 0.58), "weiss", a)
        m.cone(0.23, 0.19, 2.6, (x, y, 0.7), "weiss", 10)
        m.box((0.56, 0.56, 0.14), (x, y, 3.3), "weiss", a)
    m.cone(2.85, 2.85, 0.4, (0, 0.2, 3.42), "weiss", 16)
    m.cone(3.0, 2.9, 0.14, (0, 0.2, 3.8), "stein", 16)
    m.ring([(2.7, 0), (2.6, 0.5), (2.25, 1.1), (1.65, 1.6), (0.85, 1.92), (0.3, 2.0)], "kupfer", (0, 0.2, 3.94), 16)
    m.cone(0.32, 0.28, 0.45, (0, 0.2, 5.9), "weiss", 8)
    m.ring([(0.34, 0), (0.42, 0.2), (0.2, 0.5), (0.02, 0.85)], "gelb", (0, 0.2, 6.33), 8)
    m.cone(0.95, 0.85, 0.4, (0, 0.2, 0.58), "stein2", 12)  # Brunnen in der Mitte
    m.cone(0.75, 0.75, 0.04, (0, 0.2, 0.97), "wasser", 12)
    m.cone(0.14, 0.1, 0.9, (0, 0.2, 0.98), "weiss", 8)
    m.stein(0.3, (0, 0.2, 2.0), "gischt", 1, 15, 1, 0.1)
    for s in (-1, 1):
        for k in range(3):
            m.stein(0.42, (s * (1.4 + k * 0.72), -3.1 + k * 0.45, 0.24), "laub", 0.85, 30 + k + s, 1, 0.08)
            m.stein(0.13, (s * (1.4 + k * 0.72), -3.4 + k * 0.45, 0.45), ("rot", "gelb", "rosa")[k], 1, 36 + k)
    m.baum((-3.7, 1.8, 0), 2.6, 18)
    m.baum((3.8, 1.7, 0), 2.4, 19)
    return m


def marktstand():
    """Christkindlmarkt und Markt: Stand mit Lichtern, Tanne mit Schmuck"""
    m = Model("marktstand")
    m.insel("schnee", 18)
    m.box((4.6, 2.6, 1.25), (-1.0, 0.6, 0), "holz", 0, 1, 0.03)
    for k in range(7):
        m.box((0.05, 0.05, 1.2), (-3.0 + k * 0.67, -0.72, 0), "holz2")
    m.box((5.0, 0.75, 0.14), (-1.0, -0.85, 1.25), "hell", 0, 1, 0.03)
    for x in (-3.15, 1.15):
        for y in (-1.0, 1.8):
            m.box((0.18, 0.18, 3.0), (x, y, 0), "holz2")
    m.box((4.3, 0.14, 1.8), (-1.0, 1.8, 1.25), "holz")
    m.box((3.9, 0.4, 0.1), (-1.0, 1.55, 2.0), "hell")
    for k in range(6):
        m.stein(0.17, (-2.6 + k * 0.64, 1.5, 2.25), ("rot", "gelb", "gruen", "weiss")[k % 4], 1, 50 + k)
    for k in range(7):  # Dach in Streifen, obenauf Schnee
        mat = ("rot", "weiss")[k % 2]
        for s in (-1, 1):
            m.prism([(0, 1.3), (s * 2.0, 0), (s * 2.0, 0.12), (0, 1.45)], 0.72, (-1.0 + (k - 3) * 0.72, 0.4, 3.0), mat, math.pi / 2)
        m.prism([(-0.36, 0), (0.36, 0), (0.2, -0.32), (-0.2, -0.32)], 0.08, (-1.0 + (k - 3) * 0.72, -1.6, 3.06), mat)
    m.box((5.1, 0.7, 0.16), (-1.0, 0.4, 4.36), "schnee", 0, 0.9, 0.05)
    for k in range(9):  # Lichterkette
        m.kugel(0.1, (-3.3 + k * 0.575, -1.68, 2.62 - 0.12 * (k % 2)), "gelb", 1, 1)
    for k, mat in enumerate(("gelb", "rot", "weiss", "rot", "gelb", "gruen")):  # Ware
        m.stein(0.22, (-2.8 + k * 0.7, -0.85, 1.56), mat, 1, 60 + k)
    m.cone(0.2, 0.2, 0.7, (3.0, 0.5, 0), "holz2", 6)
    for k in range(4):
        m.cone(1.65 - k * 0.36, 0.1, 1.75, (3.0, 0.5, 0.6 + k * 1.0), ("tanne", "tanne2")[k % 2], 9, k * 0.4)
        for i in range(5):
            a, w = i * math.tau / 5 + k * 0.7, 1.4 - k * 0.32
            m.kugel(0.14, (3.0 + w * math.cos(a), 0.5 + w * math.sin(a), 0.85 + k * 1.0), ("gelb", "rot")[i % 2], 1, 1)
    for i in range(5):  # Stern
        a = math.pi / 2 + i * math.tau / 5
        m.prism([(-0.1 * math.sin(a), 0.1 * math.cos(a)), (0.42 * math.cos(a), 0.42 * math.sin(a)), (0.1 * math.sin(a), -0.1 * math.cos(a))], 0.1, (3.0, 0.5, 5.75), "gelb")
    m.box((0.6, 0.6, 0.55), (2.0, -2.1, 0), "rot", 0.3, 1, 0.03)
    m.box((0.64, 0.14, 0.58), (2.0, -2.1, 0), "gelb", 0.3)
    m.box((0.45, 0.45, 0.4), (2.7, -1.8, 0), "gruen", -0.2, 1, 0.03)
    m.box((0.1, 0.48, 0.43), (2.7, -1.8, 0), "weiss", -0.2)
    return m


def teufelsbruecke():
    m = Model("teufelsbruecke")
    m.insel("fels2", 19, "fels")
    m.box((3.4, 8.6, 0.1), (0, 0, 0), "wasser")
    for i, (x, y, b) in enumerate(((-0.6, -3.0, 1.1), (0.7, -2.2, 0.9), (0.2, -3.7, 1.3), (-0.4, 1.9, 1.2), (0.6, 3.0, 1.0), (-0.9, -1.2, 0.7))):
        m.box((b, 0.16, 0.05), (x, y, 0.1), "gischt", 0.2 * (-1) ** i)
    for i, (x, y, r) in enumerate(((-0.9, -2.6, 0.45), (0.95, -3.3, 0.36), (0.5, 2.6, 0.5), (-0.8, 3.4, 0.4))):
        m.stein(r, (x, y, 0.15), "fels2", 0.7, 20 + i)
    for s in (-1, 1):  # Felswaende der Schoellenen
        m.stein(2.1, (s * 3.4, 0.2, 0.9), "fels", 1.25, 30 + s, 2, 0.13)
        m.stein(1.8, (s * 3.5, 2.4, 2.0), "fels2", 1.95, 40 + s, 2, 0.13)
        m.stein(1.2, (s * 3.3, -2.2, 0.5), "fels2", 1.1, 50 + s, 2, 0.13)
        m.tanne((s * 3.7, -1.2, 2.2), 1.7, seed=s)
    r, n, deck, breit = 1.85, 13, 3.8, 1.35
    z0 = 1.35
    for i in range(n):  # Bogen aus Keilsteinen
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        p0, p1 = (-r * math.cos(a0), r * math.sin(a0)), (-r * math.cos(a1), r * math.sin(a1))
        m.prism([(p0[0], z0 + p0[1]), (p1[0], z0 + p1[1]), (p1[0], deck), (p0[0], deck)], breit, (0, 0, 0), "stein2")
        k = 1.15
        m.prism([(p0[0], z0 + p0[1]), (p1[0], z0 + p1[1]), (p1[0] * k, z0 + p1[1] * k), (p0[0] * k, z0 + p0[1] * k)],
                breit + 0.14, (0, 0, 0), ("stein", "putz")[i % 2])
    for s in (-1, 1):
        m.box((1.8, breit, deck - 0.1), (s * (r + 0.9), 0, 0.1), "stein2")
        m.box((7.4, 0.2, 0.42), (0, s * (breit / 2 - 0.02), deck), "stein", 0, 1, 0.03)
    m.box((7.4, breit - 0.3, 0.06), (0, 0, deck), "weg")
    return m


def bunker():
    m = Model("bunker")
    m.insel(seed=20)
    m.stein(3.6, (0.2, 1.7, -0.1), "gras2", 0.72, 61, 2, 0.07)
    m.stein(1.4, (-3.1, 1.2, 0.3), "fels2", 0.9, 62, 2, 0.13)
    m.stein(1.2, (3.3, 0.9, 0.3), "fels", 0.9, 63, 2, 0.13)
    m.box((4.9, 2.4, 2.0), (0, 0.1, -0.05), "beton", 0, 0.97, 0.1)
    m.box((5.3, 2.8, 0.42), (0, 0.15, 1.92), "beton2", 0, 0.95, 0.1)
    m.stein(2.3, (0.3, 0.8, 2.15), "gras", 0.28, 64, 2, 0.07)
    for x, b in ((-1.45, 1.5), (0.6, 1.0)):  # Scharten mit Stufen
        m.box((b + 0.5, 0.12, 0.85), (x, -1.1, 0.72), "beton2")
        m.box((b + 0.2, 0.16, 0.55), (x, -1.12, 0.86), "beton")
        m.box((b, 0.2, 0.28), (x, -1.13, 1.0), "dunkel")
    m.rohr((-1.45, -0.9, 1.13), (-1.45, -1.75, 1.13), 0.08, "stahl", 8)
    m.box((0.85, 0.14, 1.45), (1.85, -1.12, -0.02), "gruen", 0, 1, 0.03)
    m.rohr((1.58, -1.24, 0.7), (1.76, -1.24, 0.7), 0.05, "stahl", 5)
    m.cone(0.2, 0.2, 0.5, (-1.7, 1.0, 2.6), "stahl", 8)
    m.cone(0.3, 0.12, 0.16, (-1.7, 1.0, 3.1), "stahl", 8)
    m.tanne((-3.7, -0.6, 0), 2.5, seed=1)
    m.tanne((3.9, -0.9, 0), 2.1, seed=2)
    m.tanne((1.8, 2.9, 1.2), 2.2, seed=3)
    for k in range(3):
        m.stein(0.3, (-2.9 + k * 0.7, -2.6 - 0.2 * (k % 2), 0.12), "fels2", 0.7, 66 + k)
    return m


def festung():
    """Artilleriewerk: Panzerkuppel mit Geschuetz auf dem Fels"""
    m = Model("festung")
    m.insel("gras2", 21, "fels")
    m.stein(4.0, (0, 0.6, -0.2), "fels", 0.62, 71, 2, 0.12)
    m.stein(1.8, (2.4, 1.9, 1.2), "fels2", 1.0, 72, 2, 0.13)
    m.cone(2.7, 2.35, 0.9, (-0.4, 0.1, 1.9), "beton", 14, 0, False)
    m.cone(1.95, 1.8, 0.26, (-0.4, 0.1, 2.8), "beton2", 14, 0, False)
    m.ring([(1.65, 0), (1.6, 0.4), (1.3, 0.85), (0.75, 1.15), (0.25, 1.22)], "stahl", (-0.4, 0.1, 3.05), 14)
    m.rohr((-0.4, -0.9, 3.55), (-0.75, -3.6, 4.15), 0.2, "stahl", 10, 0.14)
    m.rohr((-0.72, -3.4, 4.1), (-0.79, -3.85, 4.2), 0.2, "stahl", 10)
    m.box((0.6, 0.3, 0.55), (-0.45, -1.35, 3.35), "gruen", 0, 0.9, 0.04)
    m.cone(0.18, 0.18, 0.3, (0.2, 0.4, 4.2), "gruen", 8)
    with m.an((1.6, -2.3, 0.2), 0.25):  # Stolleneingang
        m.box((2.0, 1.0, 1.9), (0, 0.2, 0), "beton", 0, 0.95, 0.07)
        m.prism([(-0.55, 0), (0.55, 0), (0.55, 0.95), (0.28, 1.3), (-0.28, 1.3), (-0.55, 0.95)], 0.1, (0, -0.32, 0), "dunkel")
        m.prism([(-0.5, 0), (0.0, 0), (0.0, 1.22), (-0.26, 1.22), (-0.5, 0.92)], 0.08, (0, -0.36, 0), "gruen")
        m.box((1.2, 0.08, 0.2), (0, -0.33, 1.48), "weiss")
    m.cone(0.07, 0.03, 2.6, (2.6, 1.6, 2.8), "stahl", 5)  # Antenne
    m.tanne((-3.6, 1.4, 0.4), 2.4, seed=7)
    m.tanne((-3.7, -1.6, 0), 1.9, seed=8)
    return m


def sperre():
    """Panzersperre: Betonhoecker quer durchs Gelaende, in der Mitte die Strasse mit Stahltraegern"""
    m = Model("sperre")
    m.insel(seed=22)
    m.box((2.0, 9.0, 0.06), (0, 0, 0), "beton2")
    for y in (-3.3, -2.0, 2.0, 3.3):
        m.box((0.12, 0.7, 0.02), (0, y, 0.06), "weiss")
    for reihe, y in enumerate((-1.25, 0.0, 1.25)):
        for s in (-1, 1):
            for k in range(3 if reihe != 1 else 2):
                x = s * (1.75 + k * 1.15 + (0.55 if reihe == 1 else 0))
                m.box((0.95, 0.95, 1.35), (x, y, -0.05), ("beton", "beton2")[(k + reihe) % 2], 0.06 * (k - 1), 0.32, 0.05)
    for x in (-0.65, 0, 0.65):  # Stahltraeger in Schaechten
        for y in (-0.5, 0.5):
            m.box((0.42, 0.42, 0.05), (x, y, 0.05), "stahl")
            m.box((0.08, 0.3, 1.25), (x, y, 0.05), "ziegel2")
            for t in (-1, 1):
                m.box((0.26, 0.06, 1.25), (x, y + t * 0.15, 0.05), "ziegel2")
    m.busch((-3.3, 2.7, 0.15), 0.45, 91)
    m.tanne((3.2, 2.9, 0), 2.6, seed=9)
    m.tanne((-2.7, 3.3, 0), 2.0, seed=10)
    m.stein(0.35, (2.6, -2.9, 0.1), "fels2", 0.7, 93)
    m.busch((-2.4, -3.1, 0.1), 0.35, 94)
    return m


def schlachtfeld():
    m = Model("schlachtfeld")
    m.insel(seed=23)
    m.stein(3.6, (0.4, 1.2, -0.3), "weg", 0.3, 24, 2, 0.08)
    for s, mat in ((-1, "rot"), (1, "blau")):  # gekreuzte Fahnen
        fuss, spitze = Vector((0.6 - s * 0.9, 2.0, 0.4)), Vector((0.6 + s * 1.9, 2.0 + 0.1 * s, 6.0))
        m.rohr(fuss, spitze, 0.09, "holz2", 6)
        m.rohr(spitze, spitze + (spitze - fuss).normalized() * 0.5, 0.12, "gelb", 5, 0.0)
        ab = spitze - (spitze - fuss).normalized() * 0.2
        m.prism([(0, 0), (s * 1.0, -0.15), (s * 2.1, 0.1), (s * 1.75, -0.75), (s * 1.6, -1.6), (s * 0.5, -1.75), (s * -0.72, -1.55)], 0.07, ab, mat)
    with m.an((-1.3, -1.4, 0.05), -0.75):  # Kanone
        for s in (-1, 1):
            m.rad((s * 0.72, 0, 0.92), 0.92, 0, "holz", 8, 0.14)
        m.rohr((-0.7, 0, 0.92), (0.7, 0, 0.92), 0.1, "holz2", 6)
        m.rohr((0, 1.1, 1.0), (0, -1.7, 1.5), 0.3, "bronze", 12, 0.21)
        m.rohr((0, -1.62, 1.48), (0, -1.82, 1.52), 0.28, "bronze", 12)
        m.kugel(0.17, (0, 1.24, 0.97), "bronze", 1, 1)
        for s in (-1, 1):
            m.rohr((s * 0.3, -0.35, 1.05), (s * 0.12, 2.5, 0.1), 0.11, "holz", 4)
    for i, (x, y, z) in enumerate(((2.3, -2.2, 0.3), (2.95, -2.2, 0.3), (2.62, -1.65, 0.3), (2.62, -2.02, 0.8))):
        m.kugel(0.33, (x, y, z), "dunkel", 1, 2)
    for i, (x, y) in enumerate(((2.6, 0.2), (3.5, 0.5))):  # Schanzkoerbe
        m.cone(0.5, 0.56, 1.1, (x, y, 0.05), "hell", 9)
        for z in (0.3, 0.75):
            m.cone(0.56, 0.58, 0.1, (x, y, z), "holz2", 9)
        m.stein(0.5, (x, y, 1.15), "erde", 0.45, 95 + i)
    m.busch((-3.7, 1.3, 0.15), 0.45, 96)
    return m


def steinmaennchen():
    m = Model("steinmaennchen")
    z = 0.0
    for i, (r, flach) in enumerate(((2.9, 0.42), (2.35, 0.46), (1.95, 0.4), (1.5, 0.5), (1.15, 0.44), (0.72, 0.8))):
        m.stein(r, (0.16 * (-1) ** i, 0.12 * (i % 3 - 1), z + r * flach * 0.92), ("fels2", "stein2", "stein")[i % 3], flach, 90 + i, 2, 0.1)
        z += r * flach * 1.72
    m.stein(0.5, (2.9, -1.2, 0.25), "fels2", 0.7, 97)
    m.stein(0.36, (-2.7, -1.6, 0.2), "stein2", 0.7, 98)
    return m


# Zinnfiguren fuer die Schlachten. `seite` und `sockel` faerbt die App, die Front zeigt nach -y.


def sockel(m, r=3.0, lang=1.0):
    with m.an((0, 0, 0)):
        verts = bmesh.ops.create_cone(m.bm, cap_ends=True, segments=14, radius1=r, radius2=r * 0.92, depth=0.7,
                                      matrix=Matrix.Translation((0, 0, 0.35)))["verts"]
        for v in verts:
            v.co.y *= lang
        m._finish(verts, "sockel")
        verts = bmesh.ops.create_cone(m.bm, cap_ends=True, segments=14, radius1=r * 0.72, radius2=r * 0.68, depth=0.12,
                                      matrix=Matrix.Translation((0, 0, 0.72)))["verts"]
        for v in verts:
            v.co.y *= lang
        m._finish(verts, "gras")


def mann(m, at, rz=0.0, rock="seite", hose="weiss", hut="zweispitz", mal=1.0):
    """Eine Figur, rund sieben Einheiten hoch, ohne Waffe"""
    with m.an(at, rz, mal):
        for s in (-1, 1):
            m.rohr((s * 0.5, 0.05 * s, 0), (s * 0.42, 0, 2.5), 0.42, hose, 7, 0.5)
            m.box((0.72, 1.15, 0.42), (s * 0.5, -0.18, 0), "dunkel", 0, 0.8)
            m.rohr((s * 0.5, 0.05 * s, 0.1), (s * 0.48, 0.03 * s, 1.15), 0.46, "dunkel", 7)
        m.cone(1.15, 0.92, 1.0, (0, 0.05, 1.95), rock, 8)
        m.cone(0.92, 1.12, 1.75, (0, 0, 2.85), rock, 8)
        m.cone(1.02, 1.0, 0.22, (0, 0, 2.8), "weiss", 8)
        m.cone(0.34, 0.34, 0.3, (0, 0, 4.55), "haut", 7)
        m.kugel(0.68, (0, -0.03, 5.25), "haut", 1.08, 2)
        if hut == "tschako":
            m.cone(0.72, 0.82, 1.15, (0, 0, 5.6), "dunkel", 10)
            m.box((0.42, 0.1, 0.42), (0, -0.78, 5.85), "gelb")
            m.cone(0.13, 0.2, 0.7, (0, -0.5, 6.7), rock, 6)
        elif hut == "zweispitz":
            m.prism([(-1.35, 0), (1.35, 0), (0.95, 0.42), (0.45, 1.0), (-0.45, 1.0), (-0.95, 0.42)], 0.62, (0, 0, 5.62), "dunkel")
            m.kugel(0.2, (0.45, -0.34, 6.15), rock, 1, 1)
        elif hut == "breit":
            m.cone(1.45, 1.4, 0.14, (0, 0, 5.68), "dunkel", 12)
            m.cone(0.72, 0.6, 0.62, (0, 0, 5.8), "dunkel", 10)
            m.cone(0.75, 0.74, 0.16, (0, 0, 5.84), rock, 10)
            m.rohr((0.7, 0.2, 5.9), (0.95, 0.9, 6.9), 0.13, "weiss", 4, 0.02)
        elif hut == "boerk":  # Filzhaube der Janitscharen, hinten faellt sie herab
            m.cone(0.74, 0.7, 0.4, (0, 0, 5.45), "gelb", 10)
            m.cone(0.7, 0.62, 1.25, (0, 0, 5.85), "weiss", 10)
            m.prism([(0.1, 7.1), (0.75, 6.9), (1.15, 4.6), (0.6, 4.6), (0.35, 6.3)], 0.95, (0, 0, 0), "weiss", math.pi / 2)
        elif hut == "helm":
            m.ring([(1.02, 0), (0.98, 0.1), (0.74, 0.18), (0.66, 0.62), (0.36, 0.98), (0.05, 1.08)], "stahl", (0, 0, 5.4), 10)


def schuetze(name, hut, hose="weiss", tornister=True):
    """Fussvolk mit Gewehr: die Kopfbedeckung verraet die Zeit"""
    m = Model(name)
    sockel(m, 2.9)
    mann(m, (0, 0.1, 0.78), hose=hose, hut=hut)
    with m.an((0, 0.1, 0.78)):
        for s in (-1, 1):  # gekreuzte Riemen
            m.prism([(-s * 0.95, 1.7), (-s * 0.62, 1.7), (s * 0.72, 0.1), (s * 0.4, 0.1)], 0.12, (0, -0.98, 2.85), "weiss")
        m.rohr((1.12, 0, 4.4), (1.42, -0.5, 3.1), 0.32, "seite", 6, 0.28)  # Arme
        m.rohr((1.42, -0.5, 3.1), (0.85, -1.35, 3.5), 0.27, "seite", 6, 0.22)
        m.rohr((-1.12, 0, 4.4), (-1.3, -0.75, 3.4), 0.32, "seite", 6, 0.28)
        m.rohr((-1.3, -0.75, 3.4), (-0.3, -1.65, 4.0), 0.27, "seite", 6, 0.22)
        m.kugel(0.27, (0.85, -1.4, 3.5), "haut", 1, 1)
        m.kugel(0.27, (-0.25, -1.75, 4.05), "haut", 1, 1)
        m.rohr((1.35, -0.7, 3.05), (-0.75, -2.55, 4.75), 0.2, "holz", 6, 0.13)  # Gewehr mit Bajonett
        m.rohr((-0.6, -2.42, 4.63), (-1.35, -3.08, 5.25), 0.1, "stahl", 5)
        m.rohr((-1.3, -3.05, 5.22), (-1.95, -3.6, 5.75), 0.08, "gischt", 4, 0.01)
        if tornister:
            m.box((1.5, 0.75, 1.5), (0, 1.25, 3.05), "holz2", 0, 0.92)
            m.rohr((-0.8, 1.3, 4.75), (0.8, 1.3, 4.75), 0.3, "stein2", 7)
        else:
            m.box((0.5, 0.9, 0.8), (-1.15, 0.35, 1.9), "holz2")
    return m


def fuesilier():
    return schuetze("fuesilier", "zweispitz")


def grenadier():
    return schuetze("grenadier", "tschako")


def musketier():
    return schuetze("musketier", "breit", "holz2", False)


def janitschar():
    return schuetze("janitschar", "boerk", "weiss", False)


def spiesser():
    m = Model("spiesser")
    sockel(m, 2.9)
    mann(m, (0, 0.1, 0.78), hose="seite", hut="helm")
    with m.an((0, 0.1, 0.78)):
        m.cone(1.02, 1.2, 1.45, (0, -0.06, 3.1), "stahl", 9)  # Brustpanzer
        m.cone(1.2, 0.95, 0.4, (0, 0, 2.75), "seite", 8)
        for s in (-1, 1):
            m.kugel(0.45, (s * 1.2, 0, 4.35), "stahl", 0.9, 1)
        m.rohr((1.2, 0, 4.2), (1.6, -0.7, 3.1), 0.3, "seite", 6, 0.26)
        m.rohr((1.6, -0.7, 3.1), (1.45, -1.3, 4.0), 0.25, "seite", 6, 0.22)
        m.rohr((-1.2, 0, 4.2), (-1.45, -0.55, 3.0), 0.3, "seite", 6, 0.26)
        m.kugel(0.28, (1.45, -1.35, 4.05), "haut", 1, 1)
        m.rohr((1.55, -1.1, 0.0), (1.2, -1.75, 9.4), 0.12, "holz", 6)  # Halbarte
        m.rohr((1.2, -1.75, 9.3), (1.15, -1.84, 10.6), 0.17, "gischt", 4, 0.01)
        m.prism([(0, 0), (-1.05, 0.45), (-1.2, -0.45), (-0.95, -1.1), (0, -0.75)], 0.12, (1.2, -1.74, 9.0), "gischt")
        m.prism([(0, -0.1), (0.75, -0.35), (0, -0.55)], 0.12, (1.22, -1.74, 9.0), "gischt")
        m.box((0.18, 0.4, 2.0), (-1.35, 0.35, 1.5), "stahl")
    return m


def reiter():
    m = Model("reiter")
    sockel(m, 2.9, 1.55)
    with m.an((0, 0.3, 0.78)):
        fell = "holz2"
        for x, y, vor in ((-0.6, -1.75, -0.9), (0.6, -1.75, 0.15), (-0.6, 1.75, 0.5), (0.6, 1.75, -0.35)):  # Beine im Galopp
            m.rohr((x, y, 2.9), (x, y + vor * 0.55, 1.45), 0.42, fell, 6, 0.27)
            m.rohr((x, y + vor * 0.55, 1.45), (x, y + vor, 0.1), 0.24, fell, 6, 0.2)
            m.cone(0.3, 0.24, 0.3, (x, y + vor, 0), "dunkel", 6)
        m.rohr((0, 2.2, 3.35), (0, -1.9, 3.5), 1.05, fell, 9, 1.0)
        m.kugel(1.08, (0, 2.1, 3.38), fell, 1, 2)
        m.kugel(1.02, (0, -1.8, 3.5), fell, 1, 2)
        m.rohr((0, -2.0, 3.8), (0, -3.15, 6.0), 0.85, fell, 8, 0.5)  # Hals und Kopf
        m.rohr((0, -2.95, 6.05), (0, -4.35, 5.2), 0.55, fell, 7, 0.33)
        for s in (-1, 1):
            m.cone(0.15, 0.0, 0.5, (s * 0.26, -2.95, 6.35), fell, 4)
        m.prism([(-3.3, 6.5), (-2.75, 6.4), (-1.35, 4.5), (-1.75, 4.35)], 0.24, (0, 0, 0), "dunkel", math.pi / 2)
        m.rohr((0, 2.95, 3.9), (0, 3.9, 2.1), 0.32, "dunkel", 6, 0.1)
        m.box((2.3, 2.2, 0.24), (0, 0.45, 4.3), "seite", 0, 0.92)  # Schabracke
        for s in (-1, 1):
            m.box((0.16, 2.0, 1.3), (s * 1.1, 0.5, 3.1), "seite")
            m.rohr((s * 0.6, 0.25, 4.7), (s * 1.3, -0.25, 3.3), 0.42, "weiss", 7, 0.34)
            m.rohr((s * 1.3, -0.25, 3.3), (s * 1.3, 0.05, 1.9), 0.34, "dunkel", 7, 0.28)
        m.cone(0.95, 1.08, 1.8, (0, 0.35, 4.55), "seite", 8)
        m.kugel(0.66, (0, 0.3, 7.0), "haut", 1.06, 2)
        m.ring([(0.76, 0), (0.74, 0.4), (0.5, 0.85), (0.1, 1.0)], "stahl", (0, 0.32, 7.1), 10)
        m.prism([(-0.55, 0), (0.75, 0.05), (0.95, 0.75), (0.1, 0.95), (-0.45, 0.6)], 0.22, (0, 0.32, 7.75), "rot", math.pi / 2)
        m.rohr((-1.05, 0.3, 6.1), (-1.3, -0.8, 5.0), 0.3, "seite", 6, 0.24)
        m.rohr((-1.3, -0.8, 5.0), (-0.3, -1.7, 5.1), 0.24, "seite", 6, 0.2)
        m.rohr((1.05, 0.3, 6.1), (1.9, -0.2, 7.2), 0.3, "seite", 6, 0.24)  # Saebel erhoben
        m.kugel(0.27, (1.95, -0.25, 7.3), "haut", 1, 1)
        m.rohr((1.95, -0.25, 7.3), (1.75, -1.6, 9.3), 0.12, "gischt", 4, 0.03)
    return m


def ritter():
    """Gepanzerter Reiter mit Lanze, Schild und Topfhelm auf einem Pferd mit Decke"""
    m = Model("ritter")
    sockel(m, 2.9, 1.55)
    with m.an((0, 0.3, 0.78)):
        fell = "holz2"
        for x, y, vor in ((-0.6, -1.75, -0.9), (0.6, -1.75, 0.15), (-0.6, 1.75, 0.5), (0.6, 1.75, -0.35)):
            m.rohr((x, y, 2.4), (x, y + vor * 0.55, 1.3), 0.4, fell, 6, 0.27)
            m.rohr((x, y + vor * 0.55, 1.3), (x, y + vor, 0.1), 0.24, fell, 6, 0.2)
            m.cone(0.3, 0.24, 0.3, (x, y + vor, 0), "dunkel", 6)
        m.rohr((0, 2.3, 3.4), (0, -1.9, 3.5), 1.12, "seite", 9, 1.06)  # Rossdecke bis zu den Knien
        m.kugel(1.14, (0, 2.2, 3.38), "seite", 1, 2)
        m.kugel(1.08, (0, -1.85, 3.5), "seite", 1, 2)
        for s in (-1, 1):
            m.box((0.2, 2.0, 2.0), (s * 1.08, -1.75, 1.45), "seite", 0, 0.92)
            m.box((0.2, 2.2, 2.0), (s * 1.12, 1.75, 1.45), "seite", 0, 0.92)
            for y in (-1.75, 1.75):
                m.box((0.24, 2.05, 0.28), (s * 1.12, y, 1.45), "weiss")
        m.rohr((0, -2.0, 3.8), (0, -3.15, 6.0), 0.92, "seite", 8, 0.56)
        m.rohr((0, -2.95, 6.05), (0, -4.25, 5.25), 0.6, "stahl", 7, 0.36)  # Rossstirn
        m.rohr((0, 3.0, 3.9), (0, 3.9, 2.1), 0.32, "dunkel", 6, 0.1)
        m.box((1.7, 0.4, 1.3), (0, 1.35, 4.35), "holz")  # Sattel
        for s in (-1, 1):
            m.rohr((s * 0.6, 0.25, 4.7), (s * 1.32, -0.45, 3.3), 0.42, "stahl", 7, 0.34)
            m.rohr((s * 1.32, -0.45, 3.3), (s * 1.36, -0.3, 1.8), 0.32, "stahl", 7, 0.26)
        m.cone(0.95, 1.1, 1.8, (0, 0.35, 4.55), "seite", 8)
        for s in (-1, 1):
            m.kugel(0.44, (s * 1.12, 0.3, 6.15), "stahl", 0.9, 1)
        m.cone(0.66, 0.74, 1.25, (0, 0.3, 6.45), "gischt", 9)  # Topfhelm
        m.cone(0.74, 0.5, 0.28, (0, 0.3, 7.7), "gischt", 9)
        m.box((1.02, 0.12, 0.14), (0, -0.42, 7.2), "dunkel")
        m.prism([(-0.5, 0), (0.6, 0), (0.95, 1.0), (0.2, 1.3), (-0.55, 0.8)], 0.26, (0, 0.32, 7.9), "seite", math.pi / 2)
        m.rohr((1.05, 0.3, 6.0), (1.5, -0.1, 5.0), 0.32, "stahl", 6, 0.28)
        m.kugel(0.3, (1.5, -0.35, 4.95), "stahl", 1, 1)
        m.rohr((1.5, 2.4, 4.45), (1.3, -5.6, 6.0), 0.17, "holz", 6, 0.12)  # Lanze eingelegt
        m.cone(0.2, 0.42, 0.4, (1.46, -0.85, 4.95), "stahl", 7)
        m.rohr((1.3, -5.6, 6.0), (1.28, -6.3, 6.14), 0.2, "gischt", 4, 0.01)
        m.prism([(-0.75, 1.0), (0.75, 1.0), (0.7, -0.2), (0, -1.2), (-0.7, -0.2)], 0.2, (-1.5, -0.35, 5.2), "weiss", math.pi / 2)  # Schild
        m.box((0.24, 0.3, 1.7), (-1.52, -0.35, 4.35), "seite")
    return m


def bogenschuetze():
    m = Model("bogenschuetze")
    sockel(m, 2.9)
    mann(m, (0, 0.1, 0.78), hose="holz2", hut="helm")
    with m.an((0, 0.1, 0.78)):
        m.rohr((-1.12, 0, 4.4), (-1.0, -2.1, 4.5), 0.32, "seite", 6, 0.22)  # Bogenarm gestreckt
        m.kugel(0.27, (-1.0, -2.25, 4.5), "haut", 1, 1)
        m.rohr((1.12, 0, 4.4), (1.5, 0.55, 4.35), 0.32, "seite", 6, 0.26)
        m.rohr((1.5, 0.55, 4.35), (0.1, -0.75, 4.55), 0.26, "seite", 6, 0.2)
        bogen = [(-1.0, -1.35, 1.2), (-1.0, -2.05, 2.5), (-1.0, -2.35, 3.9), (-1.0, -2.35, 5.1), (-1.0, -2.05, 6.5), (-1.0, -1.35, 7.8)]
        for a, b in zip(bogen, bogen[1:]):
            m.rohr(a, b, 0.17, "holz", 5)
        for ende in (bogen[0], bogen[-1]):
            m.rohr(ende, (-0.1, -0.75, 4.55), 0.05, "weiss", 3)
        m.rohr((-0.1, -0.75, 4.55), (-1.05, -3.2, 4.5), 0.07, "weiss", 4)
        m.rohr((0.75, 1.1, 3.0), (0.2, 1.3, 5.0), 0.42, "holz2", 6)  # Koecher
        for x in (0.0, 0.25, 0.45):
            m.rohr((x, 1.3, 4.9), (x - 0.1, 1.35, 5.7), 0.08, "weiss", 4)
    return m


def geschuetz():
    m = Model("geschuetz")
    sockel(m, 3.7, 1.15)
    with m.an((0, 0.5, 0.78)):
        for s in (-1, 1):
            m.rad((s * 1.45, 0, 1.75), 1.75, 0, "seite", 8, 0.28)
        m.rohr((-1.4, 0, 1.75), (1.4, 0, 1.75), 0.2, "holz2", 6)
        m.rohr((0, 1.5, 2.1), (0, -3.6, 3.1), 0.62, "bronze", 12, 0.42)
        m.rohr((0, -3.4, 3.06), (0, -3.8, 3.14), 0.56, "bronze", 12)
        m.rohr((0, -1.0, 2.58), (0, -1.25, 2.63), 0.62, "bronze", 12)
        m.kugel(0.33, (0, 1.75, 2.05), "bronze", 1, 1)
        for s in (-1, 1):
            m.rohr((s * 0.6, -0.6, 2.0), (s * 0.25, 3.6, 0.15), 0.24, "holz", 4)
        for x, y in ((2.6, 1.6), (2.6, 2.4), (3.1, 2.0)):
            m.kugel(0.36, (x, y, 0.36), "dunkel", 1, 1)
        m.kugel(0.36, (2.76, 2.0, 0.92), "dunkel", 1, 1)
    return m


def zelt():
    m = Model("zelt")
    sockel(m, 3.9)
    with m.an((0, 0.3, 0.78)):
        m.cone(2.9, 2.7, 1.5, (0, 0, 0), "weiss", 12, 0, False)
        for i in range(12):
            if i % 2:
                a, b = i * math.tau / 12 - 0.02, (i + 1) * math.tau / 12 + 0.02
                pts = [m.bm.verts.new((r * math.cos(w), r * math.sin(w), z)) for r, w, z in ((3.08, a, 1.45), (3.08, b, 1.45), (0.12, b, 4.75), (0.12, a, 4.75))]
                m.oben.append(m.bm.faces.new(pts))
                m._finish(pts, "seite")
        m.cone(3.05, 0.1, 3.3, (0, 0, 1.42), "weiss", 12, 0, False)
        m.prism([(-0.75, 0), (0.75, 0), (0, 2.6)], 0.2, (0, -2.72, 0), "dunkel")
        m.cone(0.09, 0.07, 3.0, (0, 0, 4.6), "holz2", 6)
        m.kugel(0.2, (0, 0, 7.6), "gelb", 1, 1)
        m.prism([(0, 0), (1.2, 0.15), (2.4, -0.05), (2.0, 0.6), (2.4, 1.3), (1.2, 1.45), (0, 1.3)], 0.1, (0.05, 0, 6.05), "seite")
    return m


def schiff():
    m = Model("schiff")
    m.cone(4.6, 4.4, 0.3, (0, 0, 0), "wasser", 16)
    for i in range(6):
        w = i * math.tau / 6 + 0.3
        m.box((1.0, 0.14, 0.06), (3.5 * math.cos(w), 3.5 * math.sin(w), 0.3), "gischt", w + 1.5)
    with m.an((0, 0, 0.25), math.pi / 2):
        davor = set(m.bm.verts)
        m.prism([(-3.6, 1.9), (-2.7, 0.1), (-1.2, 0), (1.2, 0), (2.6, 0.1), (3.9, 2.1), (1.2, 1.5), (-1.2, 1.5)], 2.3, (0, 0, 0), "holz")
        m.prism([(-3.65, 1.95), (-1.2, 1.55), (1.2, 1.55), (3.95, 2.15), (3.95, 2.45), (1.2, 1.85), (-1.2, 1.85), (-3.65, 2.25)], 2.4, (0, 0, 0), "seite")
        for v in set(m.bm.verts) - davor:  # Bug und Heck laufen spitz zu, der Rumpf liegt hier entlang y.
            if abs(v.co.y) > 2:
                v.co.x *= 0.12 if v.co.y > 0 else 0.4
        m.box((3.0, 1.7, 0.1), (0, 0, 1.8), "hell")
        m.cone(0.14, 0.09, 5.6, (0.1, 0, 1.5), "holz2", 6)
        m.rohr((-0.0, -1.9, 6.0), (-0.0, 1.9, 6.0), 0.09, "holz2", 5)
        m.prism([(-1.8, 0), (1.8, 0), (1.65, 3.3), (-1.65, 3.3)], 0.14, (0.25, 0, 2.7), "weiss", math.pi / 2)
        m.prism([(-0.6, 0), (0.6, 0), (0.56, 3.3), (-0.56, 3.3)], 0.2, (0.25, 0, 2.7), "seite", math.pi / 2)
        m.prism([(0, 0), (1.3, 0.3), (0, 0.75)], 0.08, (0.1, 0, 6.9), "seite")
    return m


def stadt():
    """Befestigte Stadt fuer Wien, Murten und das Fort Bard"""
    m = Model("stadt")
    sockel(m, 4.7)
    with m.an((0, 0, 0.78)):
        n = 6
        for i in range(n):
            a, b = i * math.tau / n, (i + 1) * math.tau / n
            p, q = Vector((3.4 * math.cos(a), 3.4 * math.sin(a), 0)), Vector((3.4 * math.cos(b), 3.4 * math.sin(b), 0))
            rz = math.atan2(q.y - p.y, q.x - p.x)
            m.box(((q - p).length, 0.5, 1.5), (p + q) / 2, "stein", rz)
            m.zinnen((q - p).length - 1.2, ((p + q) / 2 + Vector((0, 0, 1.5))), "stein", rz, 0.5, 0.4, 0.4)
            m.cone(0.75, 0.66, 2.2, p, "stein2", 10)
            m.cone(0.9, 0.0, 1.2, p + Vector((0, 0, 2.2)), "seite", 10)
        m.prism([(-0.5, 0), (0.5, 0), (0.5, 0.75), (0, 1.15), (-0.5, 0.75)], 0.2, (0, -3.15, 0), "dunkel")
        for i, (x, y, h, rz) in enumerate(((-1.4, -0.9, 1.4, 0), (0.4, -1.5, 1.2, 1.57), (1.7, -0.5, 1.5, 0), (-1.5, 1.0, 1.6, 1.57), (1.5, 1.3, 1.4, 1.57))):
            m.box((1.1, 1.3, h), (x, y, 0), ("putz", "weiss")[i % 2], rz)
            m.dach(1.1, 1.3, 0.75, (x, y, h), "ziegel", 0.12, 0.14, rz)
        m.box((1.1, 1.1, 3.9), (0.1, 0.5, 0), "stein")  # Turm in der Mitte
        m.cone(0.85, 0.0, 3.4, (0.1, 0.5, 3.9), "schiefer", 8)
        m.box((0.1, 0.1, 0.7), (0.1, 0.5, 7.2), "gelb")
    return m


MODELS = (burg, ruine, lost, berghuette, gasthof, kirche, museum, staat, denkmal, kriegsdenkmal, tafel, aussicht, see, skilift,
          riesenrad, pavillon, marktstand, teufelsbruecke, bunker, festung, sperre, schlachtfeld, steinmaennchen,
          fuesilier, grenadier, musketier, janitschar, spiesser, bogenschuetze, ritter, reiter, geschuetz, zelt, schiff, stadt)


def main(nur=None):
    """`nur` baut einzelne Modelle neu, die anderen bleiben stehen."""
    scene = bpy.data.scenes.get(SCENE) or bpy.data.scenes.new(SCENE)
    for ob in list(scene.collection.objects):  # nur eigene Objekte aus frueheren Laeufen
        if not nur or ob.name in nur:
            bpy.data.batch_remove([ob, ob.data])  # samt Netz, sonst heisst das naechste «burg.001»
    bpy.context.window.scene = scene
    os.makedirs(OUT, exist_ok=True)
    report = {}
    for i, make in enumerate(MODELS):
        if nur and make.__name__ not in nur:
            continue
        ob = make().build(scene.collection)
        for o in scene.collection.objects:
            o.select_set(o == ob)
        bpy.context.view_layer.objects.active = ob
        path = os.path.join(OUT, ob.name + ".glb")
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_vertex_color="NAME",
                                  export_vertex_color_name="schatten", export_all_vertex_colors=False,
                                  use_active_scene=True)  # sonst landen Objekte anderer Szenen in der Datei
        kb = os.path.getsize(path) / 1024
        ob.data.calc_loop_triangles()
        report[ob.name] = {"dreiecke": len(ob.data.loop_triangles), "kb": round(kb)}
        ob.location = ((i % 6 - 2.5) * 12.5, -(i // 6) * 15, 0)  # Vorschau-Raster, erst nach dem Export
    zu_gross = {n: r for n, r in report.items() if r["kb"] > MAX_KB}
    assert not zu_gross, f"mehr als {MAX_KB} KB: {zu_gross}"
    return report


result = main(globals().get("NUR"))
