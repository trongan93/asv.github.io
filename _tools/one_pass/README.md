# The figure "one-pass"

`coast.py` traces the coast lines in `assets/data/one-pass-coast.bin` from the water mask of the site's own globe (`assets/space`, MODIS water mask, NASA GIBS).

`check.py` works the numbers of the figure out a second time, without its script: closed formulas for an Earth that stands still, then a step-by-step orbit over the turning Earth.
Round Earth of 6371 km, circular orbit, sun-synchronous inclination (97.6 degrees at 550 km), Taipei at 25.04 N, 121.54 E, link from 10 degrees up.

| Altitude | Highest elevation | By hand, resting Earth | Turning Earth (check.py) | Figure |
|---|---|---|---|---|
| 550 km | 90 | 476 s | 472 s | 7 min 51 s |
| 550 km | 60 east | 469 s | 464 s | 7 min 43 s |
| 400 km | 30 east | 333 s | 329 s | 5 min 29 s |
| 800 km | 90 | 637 s | 629 s | 10 min 28 s |
| 1200 km | 60 west | 856 s | 845 s | 14 min 5 s |

Slant range at 550 km: 550 km overhead, 627 km at 60 degrees, 993 km at 30, 1815 km at 10, 2704 km at the horizon. Free-space loss over overhead = 20 log10(range / altitude): 1.1, 5.1, 10.4 and 13.8 dB.
Pictures: 10,000 x 10,000 x 3 x 8 bit = 2.4 Gbit; at 10 : 1 and 100 Mbit/s one takes 2.4 s, and 464 s hold 193.
Data rate, compression and picture size are assumptions, not the data of a satellite.
