"""Numbers of the figure "one-pass" worked out a second time, independent of the script: closed formulas for a resting Earth, then a step-by-step orbit over the turning Earth."""
import numpy as np
from math import *
R, MU, SPIN = 6371., 398600.44, 7.292116e-5; LAT, LON = radians(25.04), radians(121.54); LOW = radians(10)
def resting(h, el):
    a = R + h; n = sqrt(MU / a ** 3); g = lambda e: acos(R / a * cos(e)) - e; return 2 * acos(cos(g(LOW)) / cos(g(el))) / n, n
def slant(h, el): return sqrt((R * sin(el)) ** 2 + 2 * R * h + h * h) - R * sin(el)
def turning(h, el, side, inc=None):
    a = R + h; n = sqrt(MU / a ** 3); inc = acos(-(a / 12352) ** 3.5) if inc is None else inc; T = np.arange(-1500, 1500, .05); st = np.array([cos(LAT) * cos(LON), cos(LAT) * sin(LON), sin(LAT)]) * R; up = st / R
    u = asin(sin(LAT) / sin(inc)) + n * T
    def track(node):
        o = np.stack([np.cos(u), np.sin(u) * cos(inc), np.sin(u) * sin(inc)]) * a; w = node - SPIN * T; p = np.stack([o[0] * np.cos(w) - o[1] * np.sin(w), o[0] * np.sin(w) + o[1] * np.cos(w), o[2]]); d = p - st[:, None]; r = np.sqrt((d ** 2).sum(0)); return np.arcsin(up @ d / r), r
    n0 = LON - atan2(sin(asin(sin(LAT) / sin(inc))) * cos(inc), cos(asin(sin(LAT) / sin(inc)))); lo, hi = 0, side * radians(60)
    for _ in range(40):
        m = (lo + hi) / 2; e = track(n0 + m)[0].max()
        if e > el: lo = m
        else: hi = m
    e, r = track(n0 + (lo + hi) / 2); up10 = e > LOW; return up10.sum() * .05, degrees(e.max()), r[up10].min(), r[up10].max(), degrees(inc), (e > 0).sum() * .05
if __name__ == '__main__':
    for h in (400, 550, 800, 1200):
        print(f'h {h}: slant range at 90/60/30/10/0 deg', [round(slant(h, radians(e))) for e in (90, 60, 30, 10, 0)], 'loss over overhead dB', [round(20 * log10(slant(h, radians(e)) / h), 1) for e in (60, 30, 10, 0)])
        for el in (90, 60, 30):
            t, n = resting(h, radians(el)); q = turning(h, radians(el), 1); w = turning(h, radians(el), -1); print(f'   highest {el}: resting {t:.0f} s; turning east {q[0]:.0f} s west {w[0]:.0f} s, incl {q[4]:.2f}, nearest {q[2]:.0f} km, farthest {q[3]:.0f} km, horizon to horizon {q[5]:.0f} s; period {2*pi/n/60:.1f} min')
