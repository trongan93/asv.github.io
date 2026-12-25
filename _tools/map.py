"""The three files of the map on the Contact page, from OpenStreetMap (ODbL, credit on the page).

  py _tools/map.py <work folder>      asks the Overpass API once (six small extracts, kept as <work folder>/<name>.json; about a
                                      minute, it waits and tries again when the server is busy), then writes assets/data/map/*.json
  Delete an extract in the work folder to fetch it anew. Needs only Python. Read by assets/js/figures/map.js.

Every layer is one text: lines parted by a space, points as in the "polyline" encoding (differences, base 64 from "?"), longitude first."""
import collections, json, math, os, sys, time, urllib.parse, urllib.request
WORK = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "data", "map"); os.makedirs(WORK, exist_ok=True)

# ---------------------------------------------------------------- questions to the Overpass API
Q = {
 # streets, buildings and stations around the campus
 "campus": """[out:json][timeout:90][bbox:25.0365,121.5265,25.0495,121.5450];
(way[highway][highway!~"^(footway|steps|cycleway|path|corridor|platform|construction|proposed)$"];
 way(around:420,25.0427,121.5365)[highway~"^(footway|steps|path)$"];
 way[building];relation[building];
 way[amenity=university];relation[amenity=university];
 way[leisure~"^(park|garden|pitch|track)$"];relation[leisure=park];
 way[natural=water];
 way[railway~"^(subway|rail)$"];node[railway=station];node[railway=subway_entrance];node[barrier=gate](around:420,25.0427,121.5365);
 node[amenity=university];node[entrance](around:420,25.0427,121.5365););out body geom;""",
 # main roads, rivers, parks and metro of the Taipei basin
 "taipei": """[out:json][timeout:120][bbox:24.955,121.42,25.145,121.66];
(way[highway~"^(motorway|trunk|primary|secondary)$"];
 way[railway~"^(subway|light_rail|rail)$"][service!~"."];
 node[railway=station];
 way[natural=water][water~"^(river|lake|reservoir)$"];relation[natural=water];way[waterway=riverbank];
 way[leisure=park][name];relation[leisure=park][name];way[aeroway=runway];
 node[place~"^(city|town|suburb|city_district|district)$"];node[tourism=attraction][name][wikidata];node[natural=peak][name][wikidata];);out body geom;""",
 # outline: every coast line around the islands
 "taiwan": """[out:json][timeout:170][bbox:21.4,117.3,27.0,123.3];
way[natural=coastline];out geom qt;""",
 "counties": """[out:json][timeout:170][bbox:21.7,119.2,25.5,122.2];
(relation[boundary=administrative][admin_level=4]["ISO3166-2"~"^TW"];);out geom qt;""",
 # motorways, trunk roads, railways and rivers of northern Taiwan
 "north": """[out:json][timeout:120][bbox:24.55,120.85,25.35,122.05];
(way[highway~"^(motorway|trunk)$"];way[railway=rail][usage=main];way[railway=rail][highspeed=yes];way[railway=subway][name~"機場"];
 way[natural=water][water~"^(river|lake|reservoir)$"];relation[natural=water][water~"^(river|lake|reservoir)$"];way[waterway=river];);out body geom;""",
 "spots": """[out:json][timeout:60][bbox:24.9,121.1,25.2,121.7];
(nwr[aeroway=aerodrome][iata];nwr[name~"^(臺北|台北)101$"];nwr[railway=station][train=yes];);out center tags;""",
 "rails": """[out:json][timeout:120][bbox:21.8,120.0,25.4,122.1];
(way[railway=rail][highspeed=yes][service!~"."];node[place=city];);out geom qt;""",
}
for n in Q:
    f = f"{WORK}/{n}.json"; wait = 15
    while not os.path.exists(f):
        try:
            r = urllib.request.Request("https://overpass-api.de/api/interpreter", data=urllib.parse.urlencode({"data": Q[n]}).encode(), headers={"User-Agent": "map-extract/1.0"})
            b = urllib.request.urlopen(r, timeout=180).read(); assert b[:1] == b"{", b[:200]; open(f, "wb").write(b); print(n, len(b), flush=True); time.sleep(6)
        except Exception as e:
            print(n, str(e)[:120], "again in", wait, "s", flush=True); time.sleep(wait); wait *= 2
            if wait > 500: sys.exit("the server is busy, try again later")

# ---------------------------------------------------------------- shapes
L = lambda n: json.load(open(f"{WORK}/{n}.json", encoding="utf-8"))["elements"]
LAB = (121.5381609, 25.0419817)                        # where the Google Maps link of the page leads: the building 億光大樓
KY, KX = 110.8e3, 111.32e3 * math.cos(math.radians(25.04))
far = lambda p, q=LAB: math.hypot((p[0] - q[0]) * KX, (p[1] - q[1]) * KY)
geo = lambda e: [(p["lon"], p["lat"]) for p in e.get("geometry", []) if p]

def simplify(P, tol):                                  # Douglas and Peucker, tol in metres
    if len(P) < 3: return P
    keep = [False] * len(P); keep[0] = keep[-1] = True; todo = [(0, len(P) - 1)]
    if P[0] == P[-1]:
        m = max(range(len(P)), key=lambda i: far(P[i], P[0])); keep[m] = True; todo = [(0, m), (m, len(P) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        (x0, y0), (x1, y1) = P[a], P[b]; dx, dy = (x1 - x0) * KX, (y1 - y0) * KY; n = math.hypot(dx, dy); best, at = -1, a
        for i in range(a + 1, b):
            x, y = (P[i][0] - x0) * KX, (P[i][1] - y0) * KY; t = 0 if n == 0 else max(0, min(1, (x * dx + y * dy) / n / n)); d = math.hypot(x - t * dx, y - t * dy)
            if d > best: best, at = d, i
        if best > tol: keep[at] = True; todo += [(a, at), (at, b)]
    return [p for p, k in zip(P, keep) if k]

def join(lines):                                       # ways that touch become one line
    ends = collections.defaultdict(list); left = [list(l) for l in lines if len(l) > 1]; used = [False] * len(left); out = []
    for i, l in enumerate(left): ends[l[0]].append(i); ends[l[-1]].append(i)
    for i, l in enumerate(left):
        if used[i]: continue
        used[i] = True; cur = l
        for _ in (0, 1):
            while cur[0] != cur[-1]:
                nxt = [j for j in ends[cur[-1]] if not used[j]]
                if not nxt or sum(1 for j in ends[cur[-1]]) > 2: break
                j = nxt[0]; used[j] = True; o = left[j]; cur = cur + (o[1:] if o[0] == cur[-1] else o[-2::-1])
            cur = cur[::-1]
        out.append(cur)
    return out
def rings(e):                                          # outer and inner rings of an area
    if e["type"] == "way": return [geo(e)]
    return [r for r in join([geo(m) for m in e.get("members", []) if m["type"] == "way"]) if r[0] == r[-1]]
def area(r): return abs(sum((a[0] - LAB[0]) * (b[1] - LAB[1]) - (b[0] - LAB[0]) * (a[1] - LAB[1]) for a, b in zip(r, r[1:] + r[:1]))) / 2 * KX * KY
def mid(r): return (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))
def centroid(r):
    A = X = Y = 0; ox, oy = r[0]
    for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1]):
        x0 -= ox; x1 -= ox; y0 -= oy; y1 -= oy; c = x0 * y1 - x1 * y0; A += c; X += (x0 + x1) * c; Y += (y0 + y1) * c
    return (ox + X / 3 / A, oy + Y / 3 / A) if abs(A) > 1e-14 else mid(r)
def inside(p, r):
    x, y = p; c = False; j = len(r) - 1
    for i in range(len(r)):
        (a, b), (d, e) = r[i], r[j]
        if (b > y) != (e > y) and x < (d - a) * (y - b) / (e - b) + a: c = not c
        j = i
    return c

def enc(lines, q):
    out = []
    for l in lines:
        s, px, py, n = "", 0, 0, 0
        for x, y in l:
            x, y = round(x / q), round(y / q)
            if n and x == px and y == py: continue
            for v in (x - px, y - py):
                v = v << 1 if v >= 0 else ~(v << 1)
                while v >= 32: s += chr((32 | v & 31) + 63); v >>= 5
                s += chr(v + 63)
            px, py, n = x, y, n + 1
        if n > 1: out.append(s)
    return " ".join(out)
def write(name, q, layers, names):
    d = {"q": q, "layers": {k: enc(v, q) for k, v in layers.items()}, "names": names}
    s = json.dumps(d, ensure_ascii=False, separators=(",", ":")); open(f"{OUT}/{name}.json", "w", encoding="utf-8", newline="\n").write(s)
    print(name, len(s.encode()) // 1024, "KB", {k: (len(v), sum(map(len, v))) for k, v in layers.items()}, len(names), "names")
r5 = lambda p: [round(p[0], 5), round(p[1], 5)]
def name(kind, zh, en, p, rank, **k): return {"k": kind, "zh": zh, "en": en or "", "at": r5(p), "r": rank, **k}

# ---------------------------------------------------------------- Taiwan
def taiwan():
    chains = join([geo(e) for e in L("taiwan")]); land = []
    for c in chains:
        if c[0] != c[-1]:                              # the mainland, cut by the frame: closed round its corner
            if len(c) < 200: continue
            a, b = c[0], c[-1]; print("  open", len(c), a, b)
            w, n = (b, a) if a[1] > b[1] else (a, b)
            c = (c if c[-1] == n else c[::-1]) + [(n[0], 28.5), (116.5, 28.5), (116.5, w[1]), w]
        if area(c) < 1.5e5: continue
        near = min(far(p) for p in c[:: max(1, len(c) // 40)])
        main = 1.2e10 < area(c) < 6e10
        if main:                                       # finer in the north, where the map comes near
            s = []; part = []; fine = None
            for p in c:
                f = p[1] > 24.75
                if fine is not None and f != fine: s += simplify(part + [p], 22 if fine else 110)[:-1]; part = []
                part.append(p); fine = f
            c = s + simplify(part, 22 if fine else 110)
        else: c = simplify(c, 60 if near < 1.2e5 else 160)
        if len(c) > 3: land.append(c)
    land.sort(key=area, reverse=True); island = next(l for l in land if 1.2e10 < area(l) < 6e10)
    seen, county = set(), []
    for e in L("counties"):
        for m in e["members"]:
            if m["type"] != "way" or m["ref"] in seen: continue
            seen.add(m["ref"]); g = geo(m)
            if len(g) > 1: county.append(g)
    cut = []
    for g in join(county):                             # only what runs over land
        run = []
        for p in simplify(g, 60):
            if inside(p, island): run.append(p)
            else:
                if len(run) > 1: cut.append(run)
                run = []
        if len(run) > 1: cut.append(run)
    # borders of the coast ways themselves hug the coast: drop the short ones
    cut = [c for c in cut if sum(far(a, b) for a, b in zip(c, c[1:])) > 2500]
    N = L("north"); way = lambda f: [geo(e) for e in N if e["type"] == "way" and f(e.get("tags", {}))]
    road = [simplify(l, 30) for l in join(way(lambda t: t.get("highway") == "motorway"))]; trunk = [simplify(l, 30) for l in join(way(lambda t: t.get("highway") == "trunk"))]
    rail = [simplify(l, 40) for l in join(way(lambda t: t.get("railway") == "rail" and t.get("usage") == "main" and t.get("highspeed") != "yes"))]
    hsr = [simplify(l, 60) for l in join([geo(e) for e in L("rails") if e["type"] == "way"])]
    water = [simplify(r, 30) for e in N if e.get("tags", {}).get("natural") == "water" for r in rings(e) if len(r) > 3 and area(r) > 4e5]
    long = lambda ls, m: [l for l in ls if len(l) > 1 and sum(far(a, b) for a, b in zip(l, l[1:])) > m]
    names = [name("city", e["tags"]["name"], e["tags"].get("name:en"), (e["lon"], e["lat"]), 2) for e in L("rails") if e["type"] == "node" and e["tags"].get("name") not in ("臺北市", "新北市")]
    write("taiwan", 1e-4 / 2, {"land": land, "county": cut, "water": water, "motorway": long(road, 400), "trunk": long(trunk, 400), "rail": long(rail, 600), "hsr": long(hsr, 800)}, names)

# ---------------------------------------------------------------- Taipei
W, S, E_, N_ = 121.42, 24.955, 121.66, 25.145
def clip(l):                                           # parts of a line in the frame
    out, run = [], []
    for p in l:
        if W <= p[0] <= E_ and S <= p[1] <= N_: run.append(p)
        else:
            if len(run) > 1: out.append(run)
            run = []
    if len(run) > 1: out.append(run)
    return out
def taipei():
    T = L("taipei")
    def ways(f, near, tol):
        ls = join([geo(e) for e in T if e["type"] == "way" and f(e.get("tags", {}))]); out = []
        for l in ls:
            for c in clip(l):
                d = min(far(p) for p in c); s = simplify(c, near if d < 1500 else tol)
                if d < 1500 or sum(far(a, b) for a, b in zip(s, s[1:])) > 120: out.append(s)
        return out
    hw = lambda k: lambda t: t.get("highway") == k
    water = [simplify(r, 10) for e in T if e.get("tags", {}).get("natural") == "water" and e["tags"].get("water") in ("river", "lake", "reservoir", None) for r in rings(e) if len(r) > 3 and area(r) > 1.2e4]
    parks = [simplify(r, 10) for e in T if e.get("tags", {}).get("leisure") == "park" for r in rings(e) if len(r) > 3 and area(r) > 2.5e4]
    names, st = [], collections.defaultdict(list)
    for e in T:
        t = e.get("tags", {})
        if e["type"] == "node" and t.get("railway") == "station" and t.get("station") in ("subway", "light_rail") and t.get("name"): st[t["name"]].append(e)
    lines = {"R": "紅", "BL": "藍"}
    for n, es in st.items():
        p = (sum(e["lon"] for e in es) / len(es), sum(e["lat"] for e in es) / len(es)); t = es[0]["tags"]; ref = "; ".join(dict.fromkeys(x for e in es for x in e["tags"].get("ref", "").replace(";", "; ").split("; ") if x))
        if n == "台北車站": continue
        names.append(name("mrt", n, t.get("name:en"), p, 5 + min(9, round(far(p) / 700)), ref=ref))
    main = next(e for e in L("spots") if e["type"] == "node" and e["tags"].get("ref") == "1000")
    names.append(name("rail", "臺北車站", "Taipei Main Station", (main["lon"], main["lat"]), 2, ref="R10; BL12"))
    for e in L("spots"):
        t = e["tags"]
        if t.get("iata"): c = e.get("center", e); names.append(name("air", t["name"], t.get("name:en"), (c["lon"], c["lat"]), 2, ref=t["iata"]))
    c = next(e for e in L("spots") if e["type"] == "relation" and e["tags"].get("name") == "台北101")["center"]; names.append(name("spot", "台北101", "Taipei 101", (c["lon"], c["lat"]), 3))
    for e in T:
        t = e.get("tags", {})
        if t.get("place") == "suburb" and t.get("name", "").endswith("區") and not t["name"].endswith("社區") and t.get("name:en"): names.append(name("area", t["name"], t["name:en"].replace(" District", ""), (e["lon"], e["lat"]), 4))
    big = lambda ls: [l for l in ls if len(l) > 1]
    write("taipei", 1e-5, {"water": water, "park": parks, "motorway": big(ways(hw("motorway"), 2, 9)), "trunk": big(ways(hw("trunk"), 2, 9)), "primary": big(ways(hw("primary"), 2, 9)), "secondary": big(ways(hw("secondary"), 2, 12)),
        "mrt": big(ways(lambda t: t.get("railway") in ("subway", "light_rail"), 3, 14)), "rail": big(ways(lambda t: t.get("railway") == "rail", 4, 16)), "runway": big(ways(lambda t: t.get("aeroway") == "runway", 5, 10))}, names)

# ---------------------------------------------------------------- the campus
def campus():
    C = L("campus"); q = 5e-6; tag = lambda e: e.get("tags", {})
    uni = next(e for e in C if e["id"] == 4790876); ring = max(rings(uni), key=len); outer = sorted(rings(uni), key=area, reverse=True); print("  campus rings", [round(area(r)) for r in outer])
    own = lambda p: any(inside(p, r) for r in outer)
    build, mine, lab, names = [], [], [], []
    for e in C:
        if "building" not in tag(e): continue
        for r in rings(e):
            if len(r) < 4: continue
            c = centroid(r); s = simplify(r, .9); t = tag(e)
            if e["id"] and t.get("name") == "億光大樓" and far(c) < 60: lab.append(s); print("  lab", e["id"], round(far(c))); continue
            if own(c) and area(r) > 60:
                mine.append(s)
                if t.get("name") and area(r) > 200: names.append(name("hall", t["name"], t.get("name:en"), c, 12 - min(5, round(area(r) / 700))))
            elif area(r) > 45: build.append(s)
    hw = lambda ks: [simplify(l, 1.2) for l in join([geo(e) for e in C if e["type"] == "way" and tag(e).get("highway") in ks])]
    foot = [simplify(geo(e), 1.2) for e in C if e["type"] == "way" and tag(e).get("highway") in ("footway", "path", "steps", "pedestrian") and geo(e) and own(mid(geo(e)))]
    park = [simplify(r, 1.5) for e in C if tag(e).get("leisure") in ("park", "garden") for r in rings(e) if len(r) > 3 and area(r) > 250]
    field = [simplify(r, 1) for e in C if tag(e).get("leisure") in ("pitch", "track") for r in rings(e) if len(r) > 3 and own(mid(r)) and area(r) > 300]
    water = [simplify(r, 1) for e in C if tag(e).get("natural") == "water" for r in rings(e) if len(r) > 3]
    # street names, along a straight piece of the street
    piece = collections.defaultdict(list)
    for e in C:
        t = tag(e)
        if e["type"] == "way" and t.get("name") and t.get("highway") in ("primary", "secondary", "trunk", "tertiary", "residential") and not t.get("bridge") : piece[t["name"]].append(e)
    rank = {"primary": 6, "trunk": 8, "secondary": 7, "tertiary": 9, "residential": 11}
    for n, es in piece.items():
        t = tag(es[0]); ls = join([geo(e) for e in es]); spots = []
        for l in ls:
            s = simplify(l, 6)
            for a, b in zip(s, s[1:]):
                d = far(a, b)
                if d < (70 if t["highway"] in ("residential", "tertiary") else 100): continue
                for i in range(max(1, int(d // 330))):
                    k = (i + .5) / max(1, int(d // 330)); p = (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k); g = math.degrees(math.atan2((b[1] - a[1]) * KY, (b[0] - a[0]) * KX)); g = (g + 90) % 180 - 90
                    spots.append((d / max(1, int(d // 330)), p, g))
        spots.sort(key=lambda s: -s[0]); done = []
        for d, p, g in spots:
            if any(far(p, o) < 260 for o in done) or not (121.5275 < p[0] < 121.544 and 25.0372 < p[1] < 25.0488): continue
            if t["highway"] == "residential" and (len(done) or "巷" in n or "弄" in n): continue
            done.append(p); names.append(name("road", n, t.get("name:en"), p, rank[t["highway"]], turn=round(g, 1), l=round(d)))
    exits = {}
    for e in C:
        t = tag(e)
        if e["type"] != "node": continue
        p = (e["lon"], e["lat"])
        if t.get("railway") == "station": names.append(name("mrt", t["name"], t["name:en"], p, 1, ref=t.get("ref", "").replace(";", "; ")))
        if t.get("railway") == "subway_entrance" and t.get("ref"):
            of = "忠孝新生" if p[0] < 121.538 else "忠孝復興"; names.append(name("exit", t["ref"], "", p, 9, of=[of, "Zhongxiao Xinsheng" if of == "忠孝新生" else "Zhongxiao Fuxing"]))
        if t.get("barrier") == "gate" and "臺北科技大學" in t.get("name", ""): names.append(name("gate", t["name"].replace("國立臺北科技大學", ""), "", p, 8))
    for e in C:
        t = tag(e)
        if t.get("leisure") == "park" and t.get("name:en"):
            r = max(rings(e), key=area, default=None)
            if r and area(r) > 1500: names.append(name("park", t["name"], t["name:en"], centroid(r), 10))
    # around the middle only: 1.6 x 1.4 km
    ok = lambda p: 121.5268 < p[0] < 121.5448 and 25.0366 < p[1] < 25.0494
    keep = lambda ls: [l for l in ls if len(l) > 1 and ok(mid(l))]
    names.append(name("campus", uni["tags"]["name"], uni["tags"]["name:en"], centroid(outer[0]), 0))
    write("campus", q, {"park": keep(park), "campus": [simplify(r, 1) for r in outer], "field": field, "water": keep(water), "tertiary": hw(("tertiary", "tertiary_link")), "street": hw(("residential", "unclassified", "pedestrian")), "service": keep(hw(("service",))), "foot": foot,
        "building": keep(build), "hall": mine, "lab": lab}, names)
    return names
for f in (taiwan, taipei, campus): f()
