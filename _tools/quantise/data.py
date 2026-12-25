"""Pictures and labels for the network of the figure "quantise".

Reads what is in the working folder ASV_WORK (not in this repository): surface reflectances of Sentinel-2 at 10 m for six places in Taiwan (red, green, blue; for Taichung also
near infrared) as <place>.npz, and 160 m overviews with near infrared as s2/MGRS-*.npz. README.md says which scenes they are. python data.py writes the 10 m files; for that it needs make_sentinel.py, the reader of the Sentinel-2 scenes, which is not part of this repository either.
"""
import os, sys, pathlib
import numpy as np
WORK = pathlib.Path(os.environ.get('ASV_WORK', '.')); D = WORK / 'build/figures/quantise'; sys.path.insert(0, str(WORK / 'build/sentinel'))
import make_sentinel as M
from rasterio.warp import transform

LOOK = {'taichung': ((.019, .031, .025), 3.0), 'guandu': ((.017, .026, .017), 2.9), 'dadu': ((.020, .032, .024), 2.8), 'yilan': ((.011, .014, .0125), 2.8), 'keelung': ((.010, .015, .013), 2.8), 'feitsui': ((.009, .014, .012), 2.8)}
def picture(n):
    """the 8-bit colour picture, developed like every other Sentinel-2 picture of the site"""
    dark, E = LOOK[n]; return M.u8(M.tone_optical(np.load(D / f'{n}.npz')['rgb'], dark=dark, E=E, con=1.1, sat=.93)).transpose(1, 2, 0)

BOX = (119, 21, 123, 26); W, H = 2048, 2560
def coarse(area):
    T, (h, w), b = M.win(area); xs = b[0] + 5 + 10 * np.arange(w); ys = b[3] - 5 - 10 * np.arange(h); X, Y = np.meshgrid(xs, ys)
    lo, la = transform(M.U, 'EPSG:4326', X.ravel(), Y.ravel()); c = ((np.array(lo) - BOX[0]) / (BOX[2] - BOX[0]) * W).astype(int); r = ((BOX[3] - np.array(la)) / (BOX[3] - BOX[1]) * H).astype(int)
    out = []
    for p in sorted((WORK / 'dl/s2').glob('MGRS-*.npz')):
        z = np.load(p)
        if z['nir'].ndim < 2: continue
        y0, x0 = z['at']; g = z['rgb'][1].astype(float); n = z['nir'].astype(float); rr, cc = r - y0, c - x0
        ok = (rr >= 0) & (cc >= 0) & (rr < g.shape[0]) & (cc < g.shape[1])
        if ok.mean() < .9: continue
        rr, cc = rr.clip(0, g.shape[0] - 1), cc.clip(0, g.shape[1] - 1); G, N = g[rr, cc], n[rr, cc]; v = ok & (G > 0) & (N > 0)
        if v.mean() < .9: continue
        G = G / 255 * .3558; N = N / 1e4
        nd = np.where(v, (G - N) / np.maximum(G + N, 1e-4), np.nan).reshape(h, w); out.append((p.stem, str(z['date']), nd, N.reshape(h, w)))
    return out

def fine():
    """Taichung: water index at 10 m"""
    z = np.load(D / 'taichung.npz'); o, q = z['rgb'], z['nir']; nd = (o[1] - q) / np.maximum(o[1] + q, 1e-4); lab = (nd > .05).astype(np.uint8)
    lab[(lab == 1) & (o[2] > .16)] = 0            # bright blue roofs also have a high index: water is never that bright
    lab[(np.abs(nd - .05) < .04)] = 2; return lab
def rough(n):
    c = coarse(n); pick = [x for x in c if x[1] == '2026-11-05'] if n != 'dadu' else c[1:]
    lo = np.nanmax([x[2] for x in pick], 0); hi = np.nanmin([x[2] for x in pick], 0); N0 = np.nanmin([x[3] for x in pick], 0); N1 = np.nanmax([x[3] for x in pick], 0)
    lab = np.full(lo.shape, 2, np.uint8); lab[(lo < -.12) | ((lo < .12) & (N0 > .13))] = 0; lab[(hi > .3) & (N1 < .1)] = 1; return lab
def places():
    out = {}
    for n in ('taichung', 'yilan', 'keelung', 'feitsui', 'guandu', 'dadu'): out[n] = (picture(n), fine() if n == 'taichung' else rough(n))
    return out

if __name__ == '__main__':
    for n in LOOK:
        day = M.S2_DAY if n in ('taichung', 'dadu') else M.S2_CLEAR; o, _ = M.opt(n, day); np.savez_compressed(D / f'{n}.npz', rgb=o, **(dict(nir=M.opt(n, day, ('nir',))[0][0]) if n == 'taichung' else {})); print(n)
