# The small network of the figure "quantise"

A teaching network made for the Research page. It is not a model of the lab and none of its numbers is a result of the lab; the caption of the figure says so and has to keep saying so.

**Task.** For every pixel of a Sentinel-2 colour picture: water or not. **Input:** the picture as the visitor sees it (8 bit, bands 4-3-2), scaled by `(value/255 - 0.4) * 4`.
**Teacher:** the water index NDWI = (green - near infrared) / (green + near infrared). The network never gets the infrared band.

**Shape** (layer: kernel, channels, side of the output for a picture of 512 pixels). Edges are repeated, ReLU after every layer but the last, "^" = doubled, bilinear.

| Layer | From | Kernel | In -> out | Side | Weights |
|---|---|---|---|---|---|
| 1 | picture | 3x3 | 3 -> 8 | 512 | 216 |
| 2 | 1 | 3x3, step 2 | 8 -> 12 | 256 | 864 |
| 3 | 2 | 3x3, step 2 | 12 -> 16 | 128 | 1728 |
| 4 | 3 | 3x3, spread 2 | 16 -> 16 | 128 | 2304 |
| 5 | ^4 and 2 | 1x1 | 28 -> 12 | 256 | 336 |
| 6 | ^5 and 1 | 3x3 | 20 -> 8 | 512 | 1440 |
| 7 | 6 | 1x1 | 8 -> 1 | 512 | 8 |

6,896 weights and 73 offsets, 27,876 bytes as 32-bit floats (`assets/data/quantise.bin`).

**Pictures.** Taichung harbour, 11 October 2026, with NDWI at 10 m (water above 0.05). Yilan, Keelung harbour and Feitsui reservoir, 5 November 2026, with NDWI on 160 m overviews of the same day: there only cells
that are clearly water (index above 0.3 and dark in the infrared) or clearly land count, everything in between has no label. Of each place, strips were set aside for validation and for the test, with gaps between them.
Guandu, the picture of the figure, and the lower Dadu river took no part in training or in any choice. "Contains modified Copernicus Sentinel data [2026]".

**Training.** numpy only, 5,000 steps of Adam with 8 crops of 96x96 pixels, turned, mirrored and changed in colour; the weights are a running mean. Kept: step 1,750, the best on the validation strips. No quantisation during training.

**Scores against the teacher** (share of labelled pixels that agree; intersection over union for water):

| Part | Agree | IoU |
|---|---|---|
| Training strips | 99.2 % | 0.974 |
| Validation strips | 99.4 % | 0.985 |
| Test strips (all four places) | 99.3 % | 0.987 |
| Test strip Taichung, 10 m labels | 99.2 % | 0.991 |
| Never seen: Guandu | 95.5 % | 0.727 |
| Never seen: lower Dadu river | 97.1 % | 0.554 |

For the two unseen places the only teacher is the 160 m index, which cannot resolve the Keelung river, the banks and small ponds; it also comes from other days for the Dadu river. Read the IoU there with care. The network does miss
parts of the narrow Keelung river and takes some dark ground for water: the caption says that it makes mistakes.

**Fewer bits** (Guandu, share of pixels whose answer differs from 32 bits; the numbers in the browser are the same to the last digit shown):

| Bits | 16 | 8 | 6 | 5 | 4 | 3 | 2 | 3, layer 2 at 32 |
|---|---|---|---|---|---|---|---|---|
| Changed | 0.00 % | 0.15 % | 0.59 % | 0.59 % | 1.81 % | 20.5 % | 27.9 % | 6.56 % |

One run in the browser (WebGL2, reading the answer back included): 3 to 6 ms on an NVIDIA RTX 3060, 28 to 56 ms with the software renderer of Windows, no graphics card at all.

**Files.** `data.py` pictures and labels, `train.py <steps> <name>`, `export.py <name>`. The pictures themselves are not in this repository; the scripts read them from the folder in `ASV_WORK`.
`python train.py 1 check` compares the gradients with finite differences.
