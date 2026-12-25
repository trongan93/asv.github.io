"""Coast lines of East Asia for the figure "one-pass", traced from the NASA water mask of the site's own globe (assets/space: water_4k, ea_water_4k). Writes assets/data/one-pass-coast.bin."""
import pathlib, sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
root = pathlib.Path(__file__).resolve().parents[2]; A = root / 'assets/space'; R = root / 'assets/data'
W, So, E, N, G = 72., -22., 172., 68., .05                       # box and grid in degrees: everything within 45 degrees of Taipei, a little more
w, h = round((E - W) / G), round((N - So) / G)
def on_grid(file, box):
    a = np.asarray(Image.open(A / file).convert('L'), np.float32) / 255; H, Wd = a.shape; a = ndi.uniform_filter(a, (max(1, round(G / ((box[3] - box[1]) / H))), max(1, round(G / ((box[2] - box[0]) / Wd)))))
    lon = W + (np.arange(w) + .5) * G; lat = N - (np.arange(h) + .5) * G; x = (lon - box[0]) / (box[2] - box[0]) * Wd - .5; y = (box[3] - lat) / (box[3] - box[1]) * H - .5
    v = ndi.map_coordinates(a, np.meshgrid(y, x, indexing='ij'), order=1, mode='nearest'); in_ = np.minimum.outer(np.minimum(lat - box[1], box[3] - lat), np.full(w, 99)); in_ = np.minimum(in_, np.minimum(lon - box[0], box[2] - lon)[None]); return v, in_
a, _ = on_grid('water_4k.avif', (-180, -90, 180, 90)); b, d = on_grid('ea_water_4k.avif', (100, 5, 145, 45)); t = np.clip(d / 1.0, 0, 1); water = a * (1 - t) + b * t
land = water < .5; lab, n = ndi.label(~land); size = np.bincount(lab.ravel()); size[0] = 0
land |= (lab > 0) & (size[lab] < 40000)                          # lakes and rivers are filled: only the coast is drawn. (The Black Sea side is outside the box)
lab, n = ndi.label(land); size = np.bincount(lab.ravel()); keep = size >= 26; keep[0] = False
# small islands only close to Taiwan
yy, xx = np.mgrid[:h, :w]; lon = W + (xx + .5) * G; lat = N - (yy + .5) * G; near = np.unique(lab[(np.abs(lon - 121.5) < 6) & (np.abs(lat - 24) < 5)]); keep[near] |= size[near] >= 4; keep[0] = False
f = np.where(keep[lab], np.maximum(.5 - water, 0) + .02, np.minimum(.5 - water, 0) - .02); f = np.where(keep[lab] & (water >= .5), .02, f); f[~keep[lab] & (water < .5)] = -.02
f = ndi.gaussian_filter(np.pad(f, 1, constant_values=-.5), .55)      # closed at the border of the box
def contours(f):
    """marching squares at 0, joined to rings"""
    H, Wd = f.shape; nxt = {}
    p = f > 0
    def pt(y, x, k):                                             # crossing on edge k of cell: 0 top 1 right 2 bottom 3 left -> key
        return {0: (2 * y, 2 * x + 1), 1: (2 * y + 1, 2 * x + 2), 2: (2 * y + 2, 2 * x + 1), 3: (2 * y + 1, 2 * x)}[k]
    c = p[:-1, :-1] * 8 + p[:-1, 1:] * 4 + p[1:, 1:] * 2 + p[1:, :-1] * 1; T = {1: [(2, 3)], 2: [(1, 2)], 3: [(1, 3)], 4: [(0, 1)], 5: [(0, 3), (2, 1)], 6: [(0, 2)], 7: [(0, 3)], 8: [(3, 0)], 9: [(2, 0)], 10: [(1, 0), (3, 2)], 11: [(1, 0)], 12: [(3, 1)], 13: [(2, 1)], 14: [(3, 2)]}
    for y, x in np.argwhere((c > 0) & (c < 15)):
        for a, b in T[c[y, x]]: nxt.setdefault(pt(y, x, a), []).append(pt(y, x, b))
    def place(k):
        y, x = k
        if y % 2 == 0: r, q = y // 2, x // 2; a, b = f[r, q], f[r, q + 1]; return (q + a / (a - b), r)
        r, q = y // 2, x // 2; a, b = f[r, q], f[r + 1, q]; return (q, r + a / (a - b))
    out = []
    while nxt:
        s = next(iter(nxt)); ring = [s]; k = s
        while True:
            l = nxt.get(k)
            if not l: break
            m = l.pop()
            if not l: del nxt[k]
            ring.append(m); k = m
            if k == s: break
        out.append(np.array([place(k) for k in ring]))
    return out
def simple(p, tol):
    keep = np.zeros(len(p), bool); keep[[0, -1]] = True; st = [(0, len(p) - 1)]
    if np.allclose(p[0], p[-1]): m = np.argmax(((p - p[0]) ** 2).sum(1)); keep[m] = True; st = [(0, m), (m, len(p) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        d = p[b] - p[a]; n = np.hypot(*d) + 1e-9; q = p[a + 1:b] - p[a]; e = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / n; i = e.argmax()
        if e[i] > tol: i += a + 1; keep[i] = True; st += [(a, i), (i, b)]
    return p[keep]
rings = []
for c in contours(f):
    ll = np.c_[W + (c[:, 0] - .5) * G, N - (c[:, 1] - .5) * G]; k = np.cos(np.radians(ll[:, 1].mean())); far = np.hypot((ll[:, 0] - 121.5) * np.cos(np.radians(25)), ll[:, 1] - 25).min()
    tol = .012 if far < 1 and abs(ll[:, 0].mean() - 121) < 1.6 else .03 if far < 14 else .06; q = simple(ll * [k, 1], tol) / [k, 1]
    if len(q) >= 4: rings.append(q)
rings.sort(key=len, reverse=True); print(len(rings), 'rings', sum(map(len, rings)), 'points', [len(r) for r in rings[:8]])
# hundredths of a degree from the south-west corner; every ring: number of points, then steps, zigzag, 7 bits a byte
out = bytearray()
def put(v):
    v = (v << 1) ^ (v >> 63)
    while True:
        b = v & 127; v >>= 7; out.append(b | (128 if v else 0))
        if not v: break
for r in rings:
    q = np.round((r - [W, So]) * 100).astype(int); q = q[np.r_[True, np.any(np.diff(q, axis=0) != 0, 1)]]; put(len(q)); x = y = 0
    for a, b in q: put(int(a) - x); put(int(b) - y); x, y = int(a), int(b)
(R / 'one-pass-coast.bin').write_bytes(out); print(len(out), 'bytes')
