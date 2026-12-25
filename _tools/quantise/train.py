"""Trains the tiny water network of the figure "quantise" with numpy, on pictures that are on the disk already.
  python train.py [steps] [name]
Input: the colour picture as the visitor sees it (8 bit, bands 4-3-2). Teacher: water index NDWI = (green - nir) / (green + nir), which needs the infrared band the network never gets.
  Taichung harbour      NDWI at 10 m, threshold .05
  Yilan, Keelung, Feitsui  NDWI at 160 m of the same acquisition (5 Nov 2026); only cells that are clearly water or clearly land count, the rest has no label
Kept apart: vertical strips of these places for validation (choice of the step to keep) and for the test; Guandu and Dadu are never seen at all.
"""
import os, sys, json, time, pathlib
os.environ.setdefault('OPENBLAS_NUM_THREADS', '4')
import numpy as np
D = pathlib.Path(os.environ.get('ASV_WORK', '.')) / 'build/figures/quantise'
STEPS = int(sys.argv[1]) if len(sys.argv) > 1 else 200; NAME = sys.argv[2] if len(sys.argv) > 2 else 'net'
rng = np.random.default_rng(7)

# ---------- layers: (kind, from, in, out, stride, dilation). u = twice as large, bilinear, then joined with an earlier layer
ARCH = [dict(n='e1', x=['in'], i=3, o=8, k=3, s=1, d=1), dict(n='e2', x=['e1'], i=8, o=12, k=3, s=2, d=1), dict(n='e3', x=['e2'], i=12, o=16, k=3, s=2, d=1), dict(n='e4', x=['e3'], i=16, o=16, k=3, s=1, d=2),
        dict(n='d2', x=['^e4', 'e2'], i=28, o=12, k=1, s=1, d=1), dict(n='d1', x=['^d2', 'e1'], i=20, o=8, k=3, s=1, d=1), dict(n='out', x=['d1'], i=8, o=1, k=1, s=1, d=1)]
def init():
    P = {}
    for l in ARCH:
        P[l['n']] = [(rng.standard_normal((l['o'], l['i'], l['k'], l['k'])) * np.sqrt(2 / (l['i'] * l['k'] ** 2))).astype(np.float32), np.zeros(l['o'], np.float32)]
    P['out'][0] *= .3; return P
# arrays are (channels, pictures, rows, columns): the nine shifted copies of a layer lie one after the other in memory, one matrix product does the rest
def conv(x, W, b, s, d, keep=True):
    k = W.shape[2]; p = d * (k // 2); C, B, H, Wd = x.shape
    if p: x = np.pad(x, ((0, 0), (0, 0), (p, p), (p, p)), 'edge')
    Ho, Wo = H // s, Wd // s; v = np.empty((k * k, C, B, Ho, Wo), np.float32)
    for r in range(k):
        for q in range(k): v[r * k + q] = x[:, :, r * d:r * d + Ho * s:s, q * d:q * d + Wo * s:s]
    v = v.reshape(k * k * C, -1); y = W.reshape(W.shape[0], C, k * k).transpose(0, 2, 1).reshape(W.shape[0], -1) @ v; y += b[:, None]
    return y.reshape(-1, B, Ho, Wo), (v if keep else None, x.shape, s, d, k, p)
def conv_back(g, W, c):
    v, sh, s, d, k, p = c; O, B, Ho, Wo = g.shape; C = sh[0]; g2 = g.reshape(O, -1); M = W.reshape(O, C, k * k).transpose(0, 2, 1).reshape(O, -1)
    dW = (g2 @ v.T).reshape(O, k * k, C).transpose(0, 2, 1).reshape(W.shape); db = g2.sum(1); e = (M.T @ g2).reshape(k * k, C, B, Ho, Wo); X = np.zeros(sh, np.float32)
    for r in range(k):
        for q in range(k): X[:, :, r * d:r * d + Ho * s:s, q * d:q * d + Wo * s:s] += e[r * k + q]
    if p:                                         # what the repeated border collected goes back to the edge pixels
        X[:, :, p] += X[:, :, :p].sum(2); X[:, :, -p - 1] += X[:, :, -p:].sum(2); X = X[:, :, p:-p]
        X[:, :, :, p] += X[:, :, :, :p].sum(3); X[:, :, :, -p - 1] += X[:, :, :, -p:].sum(3); X = X[:, :, :, p:-p]
    return dW, db, X
def up(x):
    def one(x):                                  # along the last axis: 3/4 and 1/4, edge repeated
        a = np.concatenate([x[..., :1], x[..., :-1]], -1); b = np.concatenate([x[..., 1:], x[..., -1:]], -1); y = np.empty(x.shape[:-1] + (x.shape[-1] * 2,), np.float32); y[..., ::2] = .75 * x + .25 * a; y[..., 1::2] = .75 * x + .25 * b; return y
    return one(one(x).swapaxes(-1, -2)).swapaxes(-1, -2)
def up_back(g):
    def one(g):
        a, b = g[..., ::2], g[..., 1::2]; x = .75 * (a + b); x[..., :-1] += .25 * a[..., 1:]; x[..., 0] += .25 * a[..., 0]; x[..., 1:] += .25 * b[..., :-1]; x[..., -1] += .25 * b[..., -1]; return x
    return one(one(g.swapaxes(-1, -2)).swapaxes(-1, -2))
def forward(P, x, keep=False):
    A = {'in': x}; K = {}
    for l in ARCH:
        t = np.concatenate([up(A[n[1:]]) if n[0] == '^' else A[n] for n in l['x']], 0); y, c = conv(t, *P[l['n']], l['s'], l['d'], keep)
        if l['n'] != 'out': y = np.maximum(y, 0)
        A[l['n']] = y; K[l['n']] = c
    return A['out'][0], (A, K)
def backward(P, g, M):
    A, K = M; G = {'out': g[None]}; R = {}
    for l in ARCH[::-1]:
        y = G.pop(l['n'])
        if l['n'] != 'out': y = y * (A[l['n']] > 0)
        dW, db, X = conv_back(y, P[l['n']][0], K[l['n']]); R[l['n']] = [dW, db]; at = 0
        for n in l['x']:
            m = n.lstrip('^'); C = A[m].shape[0]; part = X[at:at + C]; at += C
            if m == 'in': continue
            if n[0] == '^': part = up_back(part)
            G[m] = G.get(m, 0) + part
    return R
sig = lambda z: 1 / (1 + np.exp(-np.clip(z, -30, 30)))
to_in = lambda u8: (u8.astype(np.float32) / 255 - .4) * 4       # the same line stands in the shader

# ---------- data
import data
def split(n, shape):
    """1 train, 2 validation, 3 test, 0 gap between them"""
    h, w = shape; m = np.zeros(shape, np.uint8)
    if n == 'taichung': m[340:] = 1; m[190:320] = 2; m[:170] = 3; return m      # rows: every strip has sea, harbour and land
    a, b = int(w * .16), int(w * .32)                                        # columns; three strips each, so that every part has coast or river
    for k in range(4):
        x = k * w // 4; q = w // 4; m[:, x:x + int(q * .62)] = 1; m[:, x + int(q * .67):x + int(q * .81)] = 2; m[:, x + int(q * .86):x + int(q * .97)] = 3
    return m
def score(P, pic, lab, mask=None):
    H, W = lab.shape; H8, W8 = H // 8 * 8, W // 8 * 8; z = np.empty((H8, W8), np.float32); T = 40        # in tiles with a margin, to save memory
    for y in range(0, H8, 400):
        for x in range(0, W8, 400):
            y0, x0, y1, x1 = max(0, y - T), max(0, x - T), min(H8, y + 400 + T), min(W8, x + 400 + T); o = forward(P, to_in(pic[y0:y1, x0:x1]).transpose(2, 0, 1)[:, None])[0][0]
            e, f = min(H8, y + 400), min(W8, x + 400); z[y:e, x:f] = o[y - y0:e - y0, x - x0:f - x0]
    l = lab[:H8, :W8]; ok = l < 2
    if mask is not None: ok = ok & mask[:H8, :W8]
    p = z > 0; tp = (p & (l == 1) & ok).sum(); fp = (p & (l == 0) & ok).sum(); fn = (~p & (l == 1) & ok).sum(); n = ok.sum()
    return dict(iou=float(tp / max(tp + fp + fn, 1)), acc=float(1 - (fp + fn) / max(n, 1)), tp=int(tp), wrong=int(fp + fn), n=int(n), water=float((l[ok] == 1).mean()) if n else 0), z

pooled = lambda s: sum(v['tp'] for v in s.values()) / sum(v['tp'] + v['wrong'] for v in s.values())          # intersection over union of all places together
if __name__ == '__main__' and NAME == 'check':
    P = {k: [v.astype(np.float64) for v in P] for k, P in init().items()}; x = rng.standard_normal((3, 1, 16, 16)); g = rng.standard_normal((1, 16, 16)); z, M = forward(P, x, True); R = backward(P, g, M)
    for k in P:
        for i in (0, 1):
            j = tuple(rng.integers(n) for n in P[k][i].shape); e = 1e-3; P[k][i][j] += e; a = (forward(P, x)[0] * g).sum(); P[k][i][j] -= 2 * e; b = (forward(P, x)[0] * g).sum(); P[k][i][j] += e; print(k, i, (a - b) / 2 / e, R[k][i][j])
    sys.exit()
if __name__ == '__main__':
    t0 = time.time(); DATA = data.places(); P = init(); print('weights', sum(P[k][0].size for k in P), 'biases', sum(P[k][1].size for k in P))
    TR = ['taichung', 'yilan', 'keelung', 'feitsui']; SP = {n: split(n, DATA[n][1].shape) for n in TR}
    for n in DATA: print(n, 'land/water/none', [(DATA[n][1] == i).mean().round(3) for i in range(3)])
    C = 96; spots = {}
    for n in TR:                                                       # crops that hold land and water, and crops of one kind
        lab = np.where(SP[n] == 1, DATA[n][1], 2); H, W = lab.shape; g = []
        for y in range(0, H - C + 1, 16):
            for x in range(0, W - C + 1, 16):
                c = lab[y:y + C, x:x + C]; a, b = (c == 0).mean(), (c == 1).mean()
                if a + b > .15: g.append((y, x, a > .04 and b > .04, b > a))
        spots[n] = [[(y, x) for y, x, m, w in g if m], [(y, x) for y, x, m, w in g if not m and not w], [(y, x) for y, x, m, w in g if not m and w]]; print(n, [len(s) for s in spots[n]])
    def crop():
        n = rng.choice(TR, p=[.4, .25, .2, .15]); s = [q for q in spots[n]]; k = rng.choice(3, p=[.55, .35, .1]); k = k if s[k] else 1; y, x = s[k][rng.integers(len(s[k]))]
        y = min(y + rng.integers(16), DATA[n][1].shape[0] - C); x = min(x + rng.integers(16), DATA[n][1].shape[1] - C)
        a = DATA[n][0][y:y + C, x:x + C].astype(np.float32) / 255; l = np.where(SP[n][y:y + C, x:x + C] == 1, DATA[n][1][y:y + C, x:x + C], 2)
        r = rng.integers(4); a = np.rot90(a, r); l = np.rot90(l, r)
        if rng.random() < .5: a, l = a[:, ::-1], l[:, ::-1]
        a = np.clip(a, 1e-3, 1) ** np.exp(rng.normal(0, .12)) * np.exp(rng.normal(0, .08, 3)) * np.exp(rng.normal(0, .08)) + rng.normal(0, .012, 3) + rng.normal(0, .008, a.shape)
        return (np.clip(a, 0, 1).astype(np.float32) - .4) * 4, l
    m = {k: [np.zeros_like(v) for v in P[k]] for k in P}; v2 = {k: [np.zeros_like(v) for v in P[k]] for k in P}; best = (0, None); log = []; ema = {k: [v.copy() for v in P[k]] for k in P}
    for t in range(1, STEPS + 1):
        q = [crop() for _ in range(8)]; x = np.stack([a for a, _ in q]).transpose(3, 0, 1, 2).astype(np.float32); l = np.stack([b for _, b in q]); ok = l < 2
        z, M = forward(P, x, True); p = sig(z); nw, nl = max((l == 1).sum(), 1), max((l == 0).sum(), 1); w = np.where(l == 1, .5 / nw, np.where(l == 0, .5 / nl, 0)); w = .5 * w + .5 * ok / ok.sum()
        loss = -(w * (np.where(l == 1, np.log(p + 1e-7), 0) + np.where(l == 0, np.log(1 - p + 1e-7), 0))).sum(); g = (w * (p - (l == 1))).astype(np.float32); R = backward(P, g, M)
        lr = 3e-3 * min(1, t / 100) * (.02 + .98 * .5 * (1 + np.cos(np.pi * t / STEPS)))
        for k in P:
            for i in (0, 1):
                gr = R[k][i]; m[k][i] = .9 * m[k][i] + .1 * gr; v2[k][i] = .999 * v2[k][i] + .001 * gr * gr
                P[k][i] -= (lr * ((m[k][i] / (1 - .9 ** t)) / (np.sqrt(v2[k][i] / (1 - .999 ** t)) + 1e-8) + (3e-3 * P[k][i] if i == 0 else 0))).astype(np.float32); ema[k][i] += .01 * (P[k][i] - ema[k][i])
        log.append(float(loss))
        if t % 50 == 0 or t == 1: print(t, round(np.mean(log[-50:]), 4), round((time.time() - t0) / t, 3), 's/step', flush=True)
        if t % 250 == 0 or t == STEPS:
            s = {n: score(ema, *DATA[n], SP[n] == 2)[0] for n in TR}; q = pooled(s); print('  validation', {n: (round(s[n]['iou'], 3), round(s[n]['acc'], 4)) for n in TR}, round(q, 4), flush=True)
            if q > best[0]: best = (q, {k: [a.copy() for a in ema[k]] for k in ema}, t); np.savez(D / f'{NAME}.npz', **{f'{k}_{"wb"[i]}': ema[k][i] for k in ema for i in (0, 1)})
    P = best[1]; res = dict(steps=STEPS, kept=best[2], weights=int(sum(P[k][0].size for k in P)), biases=int(sum(P[k][1].size for k in P)))
    res['training'] = {n: score(P, *DATA[n], SP[n] == 1)[0] for n in TR}; res['validation'] = {n: score(P, *DATA[n], SP[n] == 2)[0] for n in TR}; res['test_strips'] = {n: score(P, *DATA[n], SP[n] == 3)[0] for n in TR}; res['never_seen'] = {}
    for k in ('training', 'validation', 'test_strips'): res[k]['all'] = dict(iou=pooled(res[k]), acc=1 - sum(v['wrong'] for v in res[k].values()) / sum(v['n'] for v in res[k].values()))
    from PIL import Image
    for n in ('guandu', 'dadu'):
        s, z = score(P, *DATA[n]); res['never_seen'][n] = s; pic = DATA[n][0]; a = pic.astype(np.float32); a[z > 0] = a[z > 0] * .35 + np.array([90, 190, 255]) * .65; Image.fromarray(np.hstack([pic, a.astype(np.uint8)])).save(D.parents[2] / f'build/figures/quantise/{NAME}_{n}.png')
    json.dump(res, open(D / f'{NAME}.json', 'w'), indent=1); print(json.dumps(res)); print(round(time.time() - t0), 's')
