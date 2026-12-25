"""Makes the small copies of the site's pictures (needs Python with Pillow).

    python _tools/pictures.py                     every picture used by a post, project, member page or course
    python _tools/pictures.py images/blogs/a.jpg  only these

For images/blogs/a.jpg it writes assets/img/w/blogs/a-640.webp and a-1320.webp. Larger screens get the picture itself; a copy
in full size (a-1800.webp) is written only where it saves much, as it does for most .png files.
_includes/pic.html picks the copies up by itself; a picture without copies is simply shown as it is, so running this is a matter
of speed only. A run without names also removes copies that no page needs any more.
"""
import glob, io, os, re, sys, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps

WIDTHS = (640, 1320)                 # 1320: the full width of the largest phones (440 px at three times)
QUALITY = 78
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(root)


def used():
    found = set()
    for f in glob.glob("_posts/*.md") + glob.glob("_projects/*.md") + glob.glob("_members/*.md") + glob.glob("_courses/*.md") + glob.glob("*.md") + glob.glob("*/index.md") + glob.glob("_data/*.yaml") + glob.glob("_includes/**/*.html", recursive=True):
        if os.path.basename(f) == "pictures.yaml":
            continue
        text = open(f, encoding="utf-8").read()
        found.update(urllib.parse.unquote(p) for p in re.findall(r"/?(images/[^\s\"')>{}]+\.(?:jpe?g|png|webp|gif))", text, re.I))
    # a moving .gif is shown as it is: a copy would stand still
    return sorted(p for p in found if os.path.isfile(p) and not (p.lower().endswith(".gif") and Image.open(p).is_animated))


def copies(path):
    out = os.path.join("assets/img/w", os.path.splitext(os.path.relpath(path, "images"))[0]).replace("\\", "/")
    im = ImageOps.exif_transpose(Image.open(path))
    im = im.convert("RGBA" if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info) else "RGB")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    done, size = [], os.path.getsize(path)
    for w in WIDTHS:
        if w <= im.width * 0.85 or (w < im.width and size > 200_000):          # a little narrower, but a fraction of the bytes
            im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(f"{out}-{w}.webp", quality=QUALITY, method=6)
            done.append(w)
    if size > 100_000:
        full = io.BytesIO()
        im.save(full, "WEBP", quality=82, method=6)
        if len(full.getvalue()) < size * 0.55:
            open(f"{out}-{im.width}.webp", "wb").write(full.getvalue())
            done.append(im.width)
    return im.width, im.height, done


if __name__ == "__main__":
    lines = {}
    table = "_data/pictures.yaml"
    if sys.argv[1:] and os.path.isfile(table):
        for l in open(table, encoding="utf-8"):
            m = re.match(r'"(.+?)": (.+)', l)
            if m:
                lines[m.group(1)] = m.group(2).strip()
    todo = [a.replace("\\", "/") for a in sys.argv[1:]] or used()
    with ThreadPoolExecutor(4) as pool:
        results = list(pool.map(copies, todo))
    for p, (w, h, ws) in zip(todo, results):
        lines["/" + p] = "{ w: %d, h: %d, sizes: [%s] }" % (w, h, ", ".join(map(str, ws)))
    with open(table, "w", encoding="utf-8", newline="\n") as f:
        f.write("# Written by _tools/pictures.py: size of each picture and the widths of its small copies in assets/img/w/\n")
        f.writelines(f'"{k}": {v}\n' for k, v in sorted(lines.items()))
    keep = {f"assets/img/w/{os.path.splitext(k[len('/images/'):])[0]}-{w}.webp" for k, v in lines.items() for w in re.findall(r"\d+", v.split("sizes:")[1])}
    gone = [f for f in glob.glob("assets/img/w/**/*.webp", recursive=True) if f.replace("\\", "/") not in keep] if not sys.argv[1:] else []
    for f in gone:
        os.remove(f)
    total = sum(os.path.getsize(f) for f in keep if os.path.isfile(f))
    print(f"{len(todo)} pictures, {len(keep)} copies, {total / 1e6:.1f} MB, {len(gone)} old copies removed")
