"""The small craft of the home page: assets/craft/{uav,cube,plane,balloon}-0.bin (desktop) and -1.bin (phone). Needs only Python.

    python3 _tools/craft_models.py

Illustrative models, no particular products, but all of them in true metres, so that the page can show them at one scale:
  uav      a survey drone with four rotors, 0.9 m from motor to motor, 1.3 m over the blades; an optical and a thermal camera
  cube     a CubeSat of six units, 226 x 340 x 100 mm (CubeSat Design Specification), 1.1 m over its open wings
  plane    a twin-engined survey aircraft, 13.4 m wide and 8.6 m long, as a Diamond DA42 is
  balloon  a small sounding balloon at 25 km: 1 m wide at launch, some 3 m up there, where the air is about 30 times thinner
The two large satellites have other models: the optical one 2.8 m high, 1.2 m thick, 6.6 m over the wings (much like FORMOSAT-5), the SAR one 20.5 m (Sentinel-1: 21 m).

Metres, X to the side, Y up, Z ahead. The format is that of the satellites, read by the loader in assets/craft/craft.js: raw deflate; length of the header (u32); header (JSON);
then column by column, as differences, zigzag-coded, split into planes of bytes: position i16 x3 (/32767 * scale), normal i16 x2 (octahedral), uv i16 x2 (/4096),
aux u8 x4 (open sky, tone, material, node), triangles u16 x3. Node 0 is the body, 1 to 4 are the rotors; their places stand in craft.js too (UAV_ROTORS there); so do those of the wings of the CubeSat and of the propellers of the aircraft.
"""
import json, math, struct, zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "assets" / "craft"
AL, ANOD, WHITE, CFRP, VOID, LENS, AMBER, BLACK, GOLD, CELL = 4, 7, 9, 10, 11, 16, 18, 20, 14, 24      # places in the list of materials in craft.js
ROTORS = [(0.46, 0.112, 0.40), (-0.46, 0.112, 0.40), (0.46, 0.112, -0.40), (-0.46, 0.112, -0.40)]
sub = lambda a, b: tuple(x - y for x, y in zip(a, b))
cross = lambda a, b: (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
dot = lambda a, b: sum(x * y for x, y in zip(a, b))
def unit(v): l = math.sqrt(dot(v, v)) or 1; return tuple(x / l for x in v)


class Mesh:
    def __init__(self, fine): self.v, self.t, self.cells, self.fine, self.tone = [], [], [], fine, 0

    def grid(self, rows, mat, node=0, ao=235, closed=True):
        """rows of (point, normal, uv); neighbours are joined"""
        self.tone = (self.tone * 73 + 41) % 251; base, n = len(self.v), len(rows[0])
        for r in rows:
            for p, nn, uv in r:
                shade = ao * (0.72 + 0.28 * min(1, max(0, nn[1] * 0.5 + 0.8)))
                self.v.append((p, unit(nn), uv, (round(shade), self.tone, mat, node)))
        for i in range(len(rows) - 1):
            for j in range(n - 1):
                a, b, c, d = base + i * n + j, base + i * n + j + 1, base + (i + 1) * n + j, base + (i + 1) * n + j + 1
                for tri in ((a, c, b), (b, c, d)): self.tri(*tri)

    def tri(self, a, b, c):
        p, q, r = (self.v[i][0] for i in (a, b, c)); g = cross(sub(q, p), sub(r, p))
        if dot(g, g) < 1e-16: return
        m = [sum(self.v[i][1][k] for i in (a, b, c)) for k in range(3)]; (self.cells if self.v[a][3][2] == CELL else self.t).append((a, b, c) if dot(g, m) > 0 else (a, c, b))

    def tube(self, a, b, r, mat, r2=None, node=0, sides=None, caps=True, ao=235):
        """a round bar from a to b"""
        n = sides or (20 if self.fine else 10); r2 = r if r2 is None else r2; d = unit(sub(b, a)); u = unit(cross(d, (0, 0, 1) if abs(d[2]) < 0.9 else (0, 1, 0))); w = cross(d, u); l = math.dist(a, b)
        ring = [tuple(u[k] * math.cos(t) + w[k] * math.sin(t) for k in range(3)) for t in (2 * math.pi * j / n for j in range(n + 1))]
        at = lambda c, rr, o: tuple(c[k] + o[k] * rr for k in range(3))
        self.grid([[(at(c, rr, o), o, (j / n * 6.28 * r, y)) for j, o in enumerate(ring)] for c, rr, y in ((a, r, 0), (b, r2, l))], mat, node, ao)
        if caps:
            for c, rr, s in ((a, r, -1), (b, r2, 1)):
                nn = tuple(x * s for x in d); self.grid([[(at(c, q, o), nn, (o[0] * q, o[2] * q)) for o in ring] for q in (0, rr)], mat, node, ao)

    def loft(self, rings, mat, node=0, ao=235):
        """a skin over closed rings of points; the normals are measured, away from the middle of each ring"""
        rows = []
        for i, r in enumerate(rings):
            n = len(r); c = tuple(sum(p[k] for p in r) / n for k in range(3)); row = []
            for j in range(n + 1):
                p = r[j % n]; u = sub(r[(j + 1) % n], r[j - 1 if j % n else n - 1]); a, b = rings[max(0, i - 1)][j % n], rings[min(len(rings) - 1, i + 1)][j % n]; g = cross(u, sub(b, a))
                if dot(g, g) < 1e-14: g = sub(p, c)
                if dot(g, sub(p, c)) < 0: g = tuple(-x for x in g)
                row.append((p, g, (p[0], p[2])))
            rows.append(row)
        self.grid(rows, mat, node, ao)

    def wing(self, sections, mat, upright=False):
        """sections (span, height, leading edge, chord, thickness), along X or, upright, along Y"""
        n = 24 if self.fine else 12; rings = []
        for sp, h, lead, chord, th in sections:
            r = []
            for j in range(n):
                t = 2 * math.pi * j / n; k = (1 - math.cos(t)) / 2; y = math.copysign(1, math.sin(t)) * th * chord * 2.6 * (0.2969 * math.sqrt(k) - 0.126 * k - 0.3516 * k * k + 0.2843 * k ** 3 - 0.1036 * k ** 4) * 1.9
                r.append((h + y, sp, lead - k * chord) if upright else (sp, h + y, lead - k * chord))
            rings.append(r)
        self.loft(rings, mat)

    def box(self, a, b, mat, node=0, ao=235):
        """a box with sharp edges between two corners; uv in metres, as the solar cells want it"""
        for k in range(3):
            u, w = [q for q in range(3) if q != k]
            for side, s in ((a, -1), (b, 1)):
                n = [0, 0, 0]; n[k] = s; rows = []
                for x in (a[u], b[u]):
                    row = []
                    for y in (a[w], b[w]): p = [0, 0, 0]; p[k], p[u], p[w] = side[k], x, y; row.append((tuple(p), tuple(n), (x - a[u], y - a[w])))
                    rows.append(row)
                self.grid(rows, mat, node, ao)

    def blob(self, c, size, e, mat, node=0, ao=235, warp=None):
        """a rounded box (superellipsoid): e = 1 a ball, towards 0 a box"""
        m, n = (22, 40) if self.fine else (12, 22); pw = lambda x, k: math.copysign(abs(x) ** k, x); rows = []
        for i in range(m + 1):
            f = -math.pi / 2 + math.pi * i / m; row = []
            for j in range(n + 1):
                t = 2 * math.pi * j / n; q = (pw(math.cos(f), e) * pw(math.cos(t), e), pw(math.sin(f), e), pw(math.cos(f), e) * pw(math.sin(t), e))
                nn = (pw(math.cos(f), 2 - e) * pw(math.cos(t), 2 - e) / size[0], pw(math.sin(f), 2 - e) / size[1], pw(math.cos(f), 2 - e) * pw(math.sin(t), 2 - e) / size[2])
                p = tuple(q[k] * size[k] for k in range(3)); p = warp(p) if warp else p
                row.append((tuple(c[k] + p[k] for k in range(3)), nn, (p[0], p[2])))
            rows.append(row)
        self.grid(rows, mat, node, ao)

    def blade(self, turn, node):
        """one blade of a rotor: a twisted, slightly bent leaf"""
        m, n = (18, 12) if self.fine else (9, 8); up, down = [], []
        for i in range(m + 1):
            s = i / m; x = 0.018 + 0.232 * s; chord = 0.017 + 0.024 * math.sin(math.pi * min(1, s * 1.15 + 0.12)) ** 0.8 * (1 - 0.35 * s); chord *= min(1, math.sqrt(max(0, 1 - s) * 9 + 0.03)); pitch = math.radians(22 - 14 * s); lift = 0.014 * s * s
            for side, rows in ((1, up), (-1, down)):
                row = []
                for j in range(n + 1):
                    k = j / n * 2 - 1; z, y = k * chord * 0.5, side * 0.0032 * (1 - k * k) ** 0.5 * (1.4 - s); z, y = z * math.cos(pitch) - y * math.sin(pitch), z * math.sin(pitch) + y * math.cos(pitch) + lift
                    nn = (0, side * math.cos(pitch), -side * math.sin(pitch) + 0.35 * k); c, q = math.cos(turn), math.sin(turn)
                    row.append(((x * c - z * q, 0.012 + y, x * q + z * c), (nn[0] * c - nn[2] * q, nn[1], nn[0] * q + nn[2] * c), (x, z)))
                rows.append(row)
        self.grid(up, CFRP, node); self.grid(down, CFRP, node)


def drone(fine):
    m = Mesh(fine)
    # the body, lower at the nose; the battery on its back, the two domes of the satellite navigation
    m.blob((0, 0.03, 0), (0.135, 0.062, 0.235), 0.42, WHITE, warp=lambda p: (p[0] * (1 - 0.18 * max(0, p[2] / 0.235) ** 2), p[1] * (1 - 0.32 * max(0, p[2] / 0.235) ** 2), p[2]))
    m.blob((0, 0.086, -0.035), (0.07, 0.034, 0.13), 0.3, AL); m.blob((0, 0.09, -0.15), (0.05, 0.026, 0.03), 0.3, ANOD)
    m.blob((0, 0.128, -0.1), (0.032, 0.012, 0.032), 0.7, WHITE); m.blob((0, 0.128, 0.03), (0.032, 0.012, 0.032), 0.7, WHITE)
    m.blob((0, 0.028, 0), (0.139, 0.012, 0.24), 0.42, ANOD)
    # what it sees obstacles with, at the nose
    for x in (-0.045, 0.045): m.tube((x, 0.026, 0.222), (x, 0.026, 0.243), 0.014, BLACK); m.tube((x, 0.026, 0.2432), (x, 0.026, 0.2436), 0.0105, LENS)
    # four arms, with a hinge, a motor and a rotor each
    for i, (x, y, z) in enumerate(ROTORS):
        sx, sz = math.copysign(1, x), math.copysign(1, z); a, b = (sx * 0.095, 0.04, sz * 0.13), (x, y - 0.062, z)
        m.tube(a, b, 0.0165, CFRP, 0.0145); k = 0.2; h = tuple(a[q] + (b[q] - a[q]) * k for q in range(3)); h2 = tuple(a[q] + (b[q] - a[q]) * (k + 0.13) for q in range(3)); m.tube(h, h2, 0.0215, AL)
        m.tube((x, y - 0.088, z), (x, y - 0.052, z), 0.027, ANOD); m.tube((x, y - 0.052, z), (x, y - 0.012, z), 0.0315, AL, 0.029); m.tube((x, y - 0.012, z), (x, y - 0.004, z), 0.023, ANOD, 0.014)
        m.blob((x, y - 0.094, z), (0.012, 0.008, 0.012), 1, AMBER)
        m.tube((0, -0.004, 0), (0, 0.02, 0), 0.0175, ANOD, 0.012, node=i + 1)
        for t in (0, math.pi): m.blade(t + 0.5 + i * 0.9, i + 1)
    # the legs
    for x in (-1, 1):
        for z in (-0.09, 0.09): m.tube((x * 0.085, -0.012, z), (x * 0.17, -0.215, z * 1.25), 0.0085, CFRP)
        m.tube((x * 0.17, -0.215, -0.2), (x * 0.17, -0.215, 0.2), 0.0095, CFRP)
        for z in (-0.2, 0.2): m.tube((x * 0.17, -0.215, z * 0.82), (x * 0.17, -0.215, z), 0.0135, BLACK)
    # the head under the nose: a fork, and a housing with a large optical lens, a thermal one and a small one for the laser
    m.tube((0, -0.02, 0.15), (0, -0.052, 0.15), 0.036, ANOD); m.blob((0, -0.062, 0.15), (0.082, 0.012, 0.022), 0.3, AL)
    for x in (-1, 1): m.blob((x * 0.077, -0.1, 0.15), (0.0085, 0.05, 0.022), 0.4, AL)
    m.blob((0, -0.112, 0.155), (0.064, 0.05, 0.052), 0.3, WHITE)
    for x, y, r in ((-0.026, -0.104, 0.027), (0.033, -0.096, 0.0195), (0.034, -0.136, 0.0105)):
        m.tube((x, y, 0.198), (x, y, 0.222), r, BLACK); m.tube((x, y, 0.2222), (x, y, 0.2226), r * 0.8, LENS if r != 0.0195 else AMBER)
    return m


def cubesat(fine):
    m = Mesh(fine); X, Y, Z = 0.113, 0.17, 0.05
    m.box((-X + .004, -Y + .004, -Z + .004), (X - .004, Y - .004, Z - .004), ANOD)
    for x in (-1, 1):
        for z in (-1, 1): m.box((x * X - .0045, -Y - .006, z * Z - .0045), (x * X + .0045, Y + .006, z * Z + .0045), AL)      # the rails it slides out of its launcher on
    for y in (-1, 0, 1): m.box((-X, y * (Y - .004) - .004, -Z + .001), (X, y * (Y - .004) + .004, Z - .001), AL)
    # cells on the front, a radiator and a star tracker on the back
    for x in (-1, 1):
        for y in (-1, 1): m.box((min(x * .008, x * .1), min(y * .01, y * .155), Z - .004), (max(x * .008, x * .1), max(y * .01, y * .155), Z - .0015), CELL)
    m.box((-.09, .01, -Z), (.09, .15, -Z + .004), WHITE); m.tube((.05, -.08, -Z + .004), (.05, -.08, -Z - .03), .017, BLACK, .021); m.tube((.05, -.08, -Z - .0302), (.05, -.08, -Z - .0306), .016, LENS)
    # the camera at the lower end, with its hood; an S-band patch beside it
    m.tube((-.045, -Y, 0), (-.045, -Y - .062, 0), .04, BLACK, .043); m.tube((-.045, -Y - .0622, 0), (-.045, -Y - .0626, 0), .037, LENS); m.tube((-.045, -Y - .004, 0), (-.045, -Y - .014, 0), .046, AL)
    m.box((.022, -Y - .012, -.036), (.094, -Y - .003, .036), WHITE); m.box((.036, -Y - .0145, -.022), (.08, -Y - .012, .022), GOLD)
    # aerials like steel tape
    for x, z in ((-1, 1), (1, -1)): m.tube((x * .1, Y, z * .035), (x * .2, Y + .16, z * .06), .0018, AMBER, sides=6)
    m.tube((0, Y + .002, 0), (0, Y + .014, 0), .03, WHITE, .026)
    for n, s in ((1, 1), (2, -1)):
        m.tube((0, 0, 0), (s * .03, 0, 0), .006, AL, node=n)
        for k in range(2):
            a = .03 + k * .212; x0, x1 = sorted((s * a, s * (a + .205))); m.box((x0, -.165, -.0025), (x1, .165, .002), CFRP, n); m.box((x0 + .004, -.16, .002), (x1 - .004, .16, .003), CELL, n)
            for y in (-.09, .09): m.tube((s * (a - .006), y, 0), (s * (a + .006), y, 0), .005, AL, node=n)
    return m


def plane(fine):
    m = Mesh(fine); n = 28 if fine else 14
    def ring(z, y, w, h, e=0.85): pw = lambda v: math.copysign(abs(v) ** e, v); return [(w * pw(math.cos(2 * math.pi * j / n)), y + h * pw(math.sin(2 * math.pi * j / n)), z) for j in range(n)]
    # Z = 0 lies at the wing. The hull, slender behind the cabin
    m.loft([ring(*q) for q in ((3.02, -.12, .02, .02), (2.95, -.12, .14, .12), (2.6, -.08, .34, .3), (2.0, 0, .52, .5), (1.2, .1, .62, .66), (.3, .12, .62, .68), (-.7, .1, .5, .56), (-1.8, .1, .27, .33), (-3.4, .16, .16, .2), (-4.9, .22, .12, .15), (-5.45, .24, .03, .05))], WHITE)
    m.loft([ring(*q) for q in ((1.95, .3, .3, .16), (1.6, .42, .5, .32), (.9, .5, .575, .42), (.2, .5, .57, .4), (-.5, .42, .42, .28), (-.8, .38, .2, .12))], LENS)      # the canopy
    for x in (-1, 1): m.wing([(x * a, b, c, d, t) for a, b, c, d, t in ((.3, -.3, .75, 1.55, .15), (1.7, -.18, .62, 1.4, .15), (4.6, .03, .42, 1.08, .14), (6.4, .17, .22, .76, .12), (6.62, .3, .06, .5, .1), (6.7, .62, -.2, .3, .08))], WHITE)
    m.wing([(0, .3, -4.05, 1.35, .1), (0.9, .3, -4.35, 1.15, .1), (1.85, .3, -4.75, .8, .09)], WHITE, upright=True)
    for x in (-1, 1): m.wing([(x * .02, 2.02, -4.72, .92, .09), (x * 1.55, 2.02, -4.86, .66, .08), (x * 1.62, 2.02, -4.95, .4, .06)], WHITE)
    # engines, propellers of three blades, and the pod with the cameras under the nose
    for i, x in enumerate((-1.72, 1.72)):
        m.loft([[(x + p[0], p[1] - .02, p[2]) for p in ring(*q)] for q in ((1.86, 0, .1, .1), (1.75, 0, .24, .24), (1.2, -.02, .33, .34), (.3, -.04, .33, .32), (-.8, 0, .16, .16), (-1.15, .03, .02, .02))], WHITE)
        m.tube((0, 0, -.04), (0, 0, .24), .13, AL, .03, node=i + 1)
        for k in range(3):
            t = 2 * math.pi * k / 3; c, q = math.cos(t), math.sin(t); m.loft([[(c * r - q * u, q * r + c * u, w) for u, w in ((-b, -.03), (0, -.012), (b, .03), (0, .036))] for r, b in ((.1, .05), (.35, .085), (.7, .075), (.93, .03))], CFRP, node=i + 1)
    m.tube((0, -.5, 1.85), (0, -.66, 1.85), .1, ANOD); m.blob((0, -.8, 1.85), (.2, .2, .2), 1, BLACK); m.tube((-.06, -.84, 2.0), (-.06, -.86, 2.055), .07, LENS); m.tube((.08, -.8, 2.0), (.08, -.81, 2.05), .05, AMBER)
    m.blob((0, -.5, .1), (.26, .13, .75), .7, ANOD)
    for x in (-1, 1): m.blob((x * 6.66, .3, .02), (.03, .03, .08), 1, AMBER)
    return m


def balloon(fine):
    m = Mesh(fine); n, k = (56, 40) if fine else (26, 18); rings = []
    for i in range(k + 1):
        a = math.pi * i / k; y = 3.95 * math.cos(a); r = 3.85 * math.sin(a) * (1 - .1 * max(0, -math.cos(a)) ** 2); y -= .5 * max(0, -math.cos(a)) ** 3
        rings.append([(max(r, .004) * math.cos(2 * math.pi * j / n), y, max(r, .004) * math.sin(2 * math.pi * j / n)) for j in range(n)])
    m.loft(rings, WHITE); m.tube((0, -4.4, 0), (0, -4.9, 0), .1, WHITE, .05)
    m.tube((0, -4.9, 0), (0, -8.4, 0), .022, BLACK)
    m.loft([[(r * math.cos(2 * math.pi * j / 16), y, r * math.sin(2 * math.pi * j / 16)) for j in range(16)] for r, y in ((.02, -5.5), (.2, -5.62), (.3, -5.95), (.12, -6.5), (.02, -6.9))], AMBER)
    m.box((-.22, -8.8, -.22), (.22, -8.4, .22), WHITE); m.box((-.225, -8.66, -.225), (.225, -8.56, .225), ANOD); m.tube((0, -8.8, 0), (0, -8.88, 0), .09, LENS)
    return m


def oct_(n):
    s = sum(map(abs, n)); x, y, z = (v / s for v in n)
    if z < 0: x, y = (1 - abs(y)) * (1 if x >= 0 else -1), (1 - abs(x)) * (1 if y >= 0 else -1)
    return round(x * 32767), round(y * 32767)

def coded(rows, size):
    out, mod = bytearray(), 256 ** size
    for k in range(len(rows[0])):
        last, zig = 0, []
        for r in rows: d = (r[k] - last + mod // 2) % mod - mod // 2; last = r[k]; zig.append((d << 1) ^ (d >> (8 * size - 1)) if d >= 0 else -2 * d - 1)
        for b in range(size): out += bytes((z >> (8 * b)) & 255 for z in zig)
    return bytes(out)

def write(name, m):
    scale = max(abs(c) for p, *_ in m.v for c in p); nv, nh, ni = len(m.v), 3 * len(m.t), 3 * (len(m.t) + len(m.cells)); assert nv < 65536
    head = {"v": 1, "nv": nv, "ni": ni, "i32": False, "scale": scale, "groups": [[0, 0], [0, nh], [nh, ni - nh]] + [[ni, 0]] * 3, "shadow": [[0, 0], [0, nh]] + [[ni, 0]] * 4}
    h = json.dumps(head, separators=(",", ":")).encode()
    raw = struct.pack("<I", len(h)) + h + coded([tuple(round(c / scale * 32767) for c in v[0]) for v in m.v], 2) + coded([oct_(v[1]) for v in m.v], 2) + coded([tuple(round(c * 4096) for c in v[2]) for v in m.v], 2) + coded([v[3] for v in m.v], 1) + coded(m.t + m.cells, 2)
    z = zlib.compressobj(9, zlib.DEFLATED, -15); data = z.compress(raw) + z.flush(); (OUT / name).write_bytes(data); print(name, nv, "points", ni // 3, "triangles", len(data) // 1024, "KB")

def scaled(m, k):
    m.v = [(tuple(c * k for c in p), n, uv, x) for p, n, uv, x in m.v]; return m

if __name__ == "__main__":
    for i, fine in enumerate((True, False)):
        write(f"uav-{i}.bin", scaled(drone(fine), 0.74))      # drawn for 1.22 m from motor to motor
        write(f"cube-{i}.bin", cubesat(fine)); write(f"plane-{i}.bin", plane(fine)); write(f"balloon-{i}.bin", scaled(balloon(fine), 0.39))      # drawn 7.7 m wide
