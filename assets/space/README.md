# Textures and data of the space engine

Made from the sources listed below, with scripts that are not part of this repository. `manifest.json` is the index: read it, do not hard-code sizes.
All maps are equirectangular: first row = north, first column = west edge, pixel centres at (i+0.5)/n. World maps wrap in x. `bbox` = [west, south, east, north].

## Files
| Files | What | Decode |
|---|---|---|
| `day_8k/4k/2k`, `ea_day_4k/2k`, `tw_day_2k/1k` | ground colour without light, air or cloud | sRGB |
| `clouds_*`, `ea_clouds_*`, `tw_clouds_*` | cloud code 0..1 | `t = max(0, v - cloudFloor) / (1 - cloudFloor)`, v = value/255, `cloudFloor` = 0.045. Up to `cloudSolid` = 0.70: thickness; above it the cloud is solid and the value tells how bright (high) its top is |
| `lights_*`, `ea_lights_*`, `tw_lights_*` | city lights | brightness = v*v. In the regions brightness = (radiance / 45 nW cm-2 sr-1)^0.75; the source stops at 38, large city centres are continued smoothly. Local contrast is raised: each value is multiplied by its ratio to the mean of its surroundings (3 to 9 km), so that towns and roads stand out |
| `water_4k/2k`, `ea_water_*`, `tw_water_*` | share of open water (sea, lakes, rivers); sea ice counts as not water | v |
| `moon_color_8k/4k/2k`, `moon_patch_color` | albedo colour, no baked shadows | sRGB |
| `moon_h_lo.webp` + `moon_h_hi_4k/2k.avif`, `moon_patch_h_lo/hi` | height in metres above the 1737.4 km sphere | below |
| `stars.bin` | 9,096 stars | below |

Region `ea` = 100-145 E, 5-45 N (about 1.1 km per pixel), `tw` = 119-123 E, 21-26 N (about 0.2 km per pixel). Fade them in over `feather` degrees inside the box
(order: world, then `ea`, then `tw`). They come from the same colour recipe and the same choice of satellite as the world maps, so cloud shapes and colours continue across the edge.

**Moon height.** `lo` is lossless: `h16 = R*256 + G`, `metres = min + h16/65535*(max-min)`. Turn it into floats first (texelFetch or CPU), then filter linearly with pixel centres (wrap in x; the patch does not wrap).
`hi` is an 8-bit residual that may be filtered directly: `d = hi/127.5 - 1`, `metres += sign(d)*d*d*residual`. `hi` in every size belongs to the same `lo`.
Coding error of the world map: 61 m rms at 2.7 km per pixel (the steps are finer where the ground is flat); patch: 14 m rms at 474 m per pixel.
Patch = Tycho (43.3 S, 11.4 W) and Clavius (58.4 S, 14.4 W), box 27 W - 5 E, 62 - 30 S; same datum and same colour as the world map.

**stars.bin.** Little endian, 12 bytes per star, bright to faint: `int16 x, y, z` (/32767, J2000: x to RA 0h, y to RA 6h, z to the north pole), `uint16 mag` (V = mag/1000 - 2),
`uint8 r, g, b` (linear light, strongest channel = 255, from B-V through black-body temperature), `uint8 bv` (B-V = bv/100 - 0.5). 14 catalogue rows without position or magnitude are left out.

**In the browser** use `createImageBitmap(blob, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'})`. Checked in Edge: a sampled patch of each file reads back identical to the decoder used here.
AVIF needs Safari 16.4, Chrome 85, Firefox 93, Edge 121 or later; older browsers get the still picture of the page. AVIF and not webp because the cloud maps are 2 to 3 times smaller
(webp 4.7 MB with artefacts against avif 1.6 to 2.0 MB); only the 16-bit `lo` maps are webp, lossless.

## How the pictures were made
- **Day**: Blue Marble October. The sea-floor ramp is pressed to a deep green-blue, colours off the ramp (coral shallows, river mud) stay. Sea ice of 5 October 2025: position and share are measured, the grain of the floes is drawn (noise, made on a map seen from above the pole).
  Taiwan: Sentinel-2 at 160 m, darkest consistent looks of 5-7 clear scenes per tile, matched to the Blue Marble tone; the coast line comes from the near-infrared band. Blue Marble again towards the border of the box.
- **Clouds**: brightness above the clear ground, measured per satellite and separately for land and sea; this takes out haze and sun glint. For each place the satellite of three that has no glint and no orbit border there is used.
  Over desert, snow, ice and glint only pixels confirmed by the cloud optical thickness product count. Thickness inside thick cloud follows the optical thickness; the relief of solid tops comes from the last 50 grey levels of the picture.
  **Drawn, not measured**: fine fibres along the flow on solid cloud (East Asia map), and the depth of the eye of the typhoon at 20.8 N, 110.9 E (its outline is measured, it was half filled with low cloud).
  The daily mosaics jump by a day at 180 degrees: 6 October is used west of the date line, joined along a path of least difference at 160-179 E.
  North of 74.6 N and south of 78 S there is no optical thickness in October: that part is **not measured**. It is the weather around 57 N 28 W and 54 S 60 E of the same day, turned onto the pole and thinned out, so that no row is stretched.
- **Lights**: Taiwan and East Asia = median radiance of three nights, cleaned with Black Marble 2016; world = Black Marble 2016, brought to the same scale with a curve fitted in East Asia.

## Sources, dates, licences (for the credits)
| Data | Date | Source | Licence / credit line |
|---|---|---|---|
| Blue Marble Next Generation with topography and bathymetry | October 2004 | NASA Earth Observatory / Visible Earth | NASA imagery, free to use with credit: "NASA Earth Observatory, Blue Marble Next Generation (Reto Stockli)" |
| Corrected reflectance, true colour: VIIRS on NOAA-20, Suomi NPP, NOAA-21 | 5 October 2025 (6 October near the date line) | NASA GIBS / Worldview | NASA open data: "We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS)" |
| Cloud optical thickness: VIIRS on NOAA-20, Suomi NPP | same days | NASA GIBS | as above |
| Black Marble 2016 (VIIRS) | 2016 | NASA GIBS / NASA Goddard | as above; "NASA Black Marble" |
| Gap-filled, BRDF-corrected night radiance (VNP46A2 family), NOAA-20 | 20 Oct, 14 Nov, 18 Dec 2025 | NASA GIBS | as above |
| MODIS water mask 250 m | static | NASA GIBS | as above |
| GHRSST MUR sea ice share | 5 Oct 2025, gaps from 30 Sep, 3 and 7 Oct | NASA GIBS / JPL PO.DAAC | as above |
| Sentinel-2 L2A over Taiwan | 2024-2026, 5 to 7 clear scenes per tile | Copernicus, through Earth Search (Element 84) on AWS Open Data | "Contains modified Copernicus Sentinel data 2024-2026" |
| CGI Moon Kit: LRO camera colour, LOLA height | 2019 release | NASA Scientific Visualization Studio, svs.gsfc.nasa.gov/4720 | NASA, public domain: "NASA's Scientific Visualization Studio" (LROC / LOLA teams) |
| Yale Bright Star Catalogue, 5th edition (Hoffleit, Warren) | 1991, HEASARC copy | NASA HEASARC | public catalogue: "Bright Star Catalogue, 5th ed., via NASA HEASARC" |
