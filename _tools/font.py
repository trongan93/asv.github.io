"""Makes the Chinese font of the site: Noto Sans TC with only the characters that the site uses (needs Python, nothing else).

    python _tools/font.py                                   reads C:/Windows/Fonts/NotoSansTC-VF.ttf, which Windows 11 brings along
    python _tools/font.py path/to/NotoSansTC-VF.ttf         or the variable font from fonts.google.com/noto (licence: SIL OFL 1.1)

It writes assets/fonts/noto-sans-tc-lab.woff and _data/font.yaml, the list of its characters. A page with a character that is not
in the list takes the rest from Google Fonts by itself (_includes/fonts.html), so running this again is a matter of speed only:
do it when many new texts have come. Devices that have the font (Windows 11) or PingFang (Apple) load neither.
"""
import glob, os, re, struct, sys, zlib

os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
source = sys.argv[1] if len(sys.argv) > 1 else "C:/Windows/Fonts/NotoSansTC-VF.ttf"
SOURCES = ("*.md", "*/index.md", "_posts/*.md", "_projects/*.md", "_members/*.md", "_courses/*.md", "_data/*.yaml", "_includes/**/*.html", "_layouts/*.html", "_plugins/*.rb",
           "assets/js/**/*.js", "assets/data/map/*.json", "finder.json")
SKIP = ("words.js", "font.yaml", "README.md")                # words.js holds a table of simplified characters


def wanted():
    found = set()
    for pattern in SOURCES:
        for f in glob.glob(pattern, recursive=True):
            if not f.endswith(SKIP):
                found |= set(open(f, encoding="utf-8").read())
    # letters of Western languages come from Hanken Grotesk
    return sorted(c for c in found if ord(c) > 0x2E7F or c in "·×÷°±" or 0x2010 <= ord(c) < 0x2E80)


font = open(source, "rb").read()
tables = {}
for i in range(struct.unpack(">H", font[4:6])[0]):
    tag, _, at, size = struct.unpack(">4sIII", font[12 + 16 * i:28 + 16 * i])
    tables[tag.decode()] = font[at:at + size]

glyphs = struct.unpack(">H", tables["maxp"][4:6])[0]
place = struct.unpack(f">{glyphs + 1}I", tables["loca"])

# character -> glyph, from the format 12 table
cmap, known = tables["cmap"], {}
for i in range(struct.unpack(">H", cmap[2:4])[0]):
    at = struct.unpack(">I", cmap[8 + 8 * i:12 + 8 * i])[0]
    if struct.unpack(">H", cmap[at:at + 2])[0] == 12:
        for j in range(struct.unpack(">I", cmap[at + 12:at + 16])[0]):
            first, last, glyph = struct.unpack(">III", cmap[at + 16 + 12 * j:at + 28 + 12 * j])
            known.update((c, glyph + c - first) for c in range(first, last + 1))

characters = [c for c in wanted() if ord(c) in known]
keep, todo = {0}, [known[ord(c)] for c in characters]
while todo:                                                  # a glyph made of other glyphs needs those as well
    g = todo.pop()
    if g in keep:
        continue
    keep.add(g)
    shape, at = tables["glyf"][place[g]:place[g + 1]], 10
    while shape and struct.unpack(">h", shape[:2])[0] < 0:
        flags, part = struct.unpack(">HH", shape[at:at + 4])
        todo.append(part)
        at += 4 + (4 if flags & 1 else 2) + (2 if flags & 8 else 4 if flags & 64 else 8 if flags & 128 else 0)
        if not flags & 32:
            break


def thin(data, offsets):
    """only the parts of the glyphs that are kept; the others stay in the list, empty, so that no number changes"""
    out, new = bytearray(), []
    for g in range(glyphs):
        new.append(len(out))
        if g in keep:
            out += data[offsets[g]:offsets[g + 1]]
            out += b"\0" * (-len(out) % 4)
    new.append(len(out))
    return bytes(out), struct.pack(f">{glyphs + 1}I", *new)


gvar = tables["gvar"]
long, start = struct.unpack(">HI", gvar[14:20])
assert long & 1, "expected long offsets"
moves, moves_at = thin(gvar[start:], struct.unpack(f">{glyphs + 1}I", gvar[20:24 + 4 * glyphs]))
shapes, shapes_at = thin(tables["glyf"], place)

runs = []
for c in map(ord, characters):
    if runs and runs[-1][1] == c - 1 and known[c] == runs[-1][2] + c - runs[-1][0]:
        runs[-1][1] = c
    else:
        runs.append([c, c, known[c]])
table12 = struct.pack(">HHIII", 12, 0, 16 + 12 * len(runs), 0, len(runs)) + b"".join(struct.pack(">III", *r) for r in runs)

# GPOS stays: it closes the gaps between two punctuation marks. GSUB would point at glyphs that are gone
parts = {t: tables[t] for t in ("BASE", "GDEF", "GPOS", "OS/2", "STAT", "avar", "fvar", "gasp", "head", "hhea", "hmtx", "maxp", "name", "post") if t in tables}
parts.update({"cmap": struct.pack(">HHHHI", 0, 1, 3, 10, 12) + table12, "glyf": shapes, "loca": shapes_at, "gvar": gvar[:20] + moves_at + gvar[24 + 4 * glyphs:start] + moves})

# ---- as WOFF
total = lambda data: sum(struct.unpack(f">{(len(data) + 3) // 4}I", data + b"\0" * (-len(data) % 4))) & 0xFFFFFFFF
at, directory, body, plain = 44 + 20 * len(parts), b"", b"", 12 + 16 * len(parts)
for tag, data in sorted(parts.items(), key=lambda p: p[0].encode()):
    small = zlib.compress(data, 9)
    small = small if len(small) < len(data) else data
    directory += struct.pack(">4sIIII", tag.encode().ljust(4), at, len(small), len(data), total(data))
    body += small + b"\0" * (-len(small) % 4)
    at += len(small) + (-len(small) % 4)
    plain += len(data) + (-len(data) % 4)
woff = struct.pack(">4s4sIHHIHHIIIII", b"wOFF", font[:4], at, len(parts), 0, plain, 1, 0, 0, 0, 0, 0, 0) + directory + body

os.makedirs("assets/fonts", exist_ok=True)
open("assets/fonts/noto-sans-tc-lab.woff", "wb").write(woff)
with open("_data/font.yaml", "w", encoding="utf-8", newline="\n") as f:
    f.write("# Written by _tools/font.py: the characters in assets/fonts/noto-sans-tc-lab.woff\n")
    f.write('characters: "%s"\n' % "".join(characters))
print(f"{len(characters)} characters, {len(woff) / 1024:.0f} KB")
