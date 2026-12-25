"""Weights for the site: python export.py <name>  (reads <name>.npz of train.py). assets/data/quantise.bin = for every layer the weights [out, in, row, column], then the offsets, 32-bit floats, little endian."""
import os, sys, pathlib, numpy as np
D = pathlib.Path(os.environ.get('ASV_WORK', '.')) / 'build/figures/quantise'; z = np.load(D / f'{sys.argv[1]}.npz')
out = b''.join(z[f'{l}_{p}'].astype('<f4').tobytes() for l in ('e1', 'e2', 'e3', 'e4', 'd2', 'd1', 'out') for p in 'wb')
(pathlib.Path(__file__).resolve().parents[2] / 'assets/data/quantise.bin').write_bytes(out); print(len(out), 'bytes')
