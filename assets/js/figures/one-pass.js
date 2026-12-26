// Figure "one-pass": a satellite passes over Taipei (_includes/figures/one-pass.html).
//
// Geometry: circular orbit, round Earth of 6371 km that turns underneath, sun-synchronous inclination for the chosen altitude, northbound.
// The orbit plane is shifted east or west until the pass reaches the chosen highest elevation; everything else follows from where the satellite is.
// Worked out a second time by other formulas (550 km, 10 degrees and up): overhead 472 s, highest 60 degrees 464 s, highest 30 degrees 414 s;
// slant range 550 km overhead, 993 km at 30 degrees, 1815 km at 10 degrees, 2704 km at the horizon, so 10.4 dB more loss at 10 degrees than overhead.

import { canvas, soon, tokens } from "../parts/figure.js";

const { min, max, abs, hypot, round, floor, ceil, PI, sin, cos, tan, asin, acos, atan2, sqrt, log10, exp } = Math;
const R = 6371, MU = 398600.44, SPIN = 7.292116e-5, D = PI / 180;           // km, km3/s2, rad/s
const LAT = 25.04 * D, LON = 121.54 * D, LOW = 10 * D;                       // Taipei; below 10 degrees the link does not count
const PICTURE = 1e4 * 1e4 * 3 * 8;                                          // bits of one picture: 10,000 x 10,000 pixels, three bands of 8 bits
const clamp = (x, a, b) => min(max(x, a), b), mix = (a, b, t) => a + (b - a) * t;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => times(a, 1 / hypot(...a));
const on = (lat, lon) => [cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)];
const UP = on(LAT, LON), EAST = [-sin(LON), cos(LON), 0], NORTH = cross(UP, EAST), HERE = times(UP, R);

const range = (a, el) => sqrt((R * sin(el)) ** 2 + a * a - R * R) - R * sin(el);
const apart = (a, el) => acos(R / a * cos(el)) - el;                         // angle at the centre of the Earth between Taipei and the satellite

// one pass: height in km, peak in degrees counted from the western horizon over the zenith (60 = 60 degrees in the west, 120 = 60 degrees in the east)
function pass(height, peak) {
  const a = R + height, n = sqrt(MU / a ** 3), tilt = acos(-((a / 12352) ** 3.5)), start = asin(sin(LAT) / sin(tilt)), over = LON - atan2(sin(start) * cos(tilt), cos(start));
  const at = (node) => (t) => { const u = start + n * t, w = node - SPIN * t, x = cos(u), y = sin(u) * cos(tilt); return [a * (x * cos(w) - y * sin(w)), a * (x * sin(w) + y * cos(w)), a * sin(u) * sin(tilt)]; };
  const away = (p) => acos(clamp(dot(p, UP) / a, -1, 1));
  const nearest = (f) => { let lo = -700, hi = 700; while (hi - lo > .02) { const x = lo + (hi - lo) / 3, y = hi - (hi - lo) / 3; if (away(f(x)) < away(f(y))) hi = y; else lo = x; } return (lo + hi) / 2; };
  const el = peak > 90 ? 180 - peak : peak, goal = apart(a, el * D);
  let lo = 0, hi = (peak > 90 ? 60 : -60) * D;
  if (goal > 1e-4) for (let i = 0; i < 34; i++) { const m = (lo + hi) / 2, f = at(over + m); if (away(f(nearest(f))) < goal) lo = m; else hi = m; } else hi = 0;
  const f = at(over + (lo + hi) / 2), top = nearest(f);
  const when = (angle, side) => { let x = top, y = top + side * 1500; for (let i = 0; i < 30; i++) { const m = (x + y) / 2; if (away(f(m)) < angle) x = m; else y = m; } return (x + y) / 2; };
  const zero = apart(a, 0), ten = apart(a, LOW);
  return { a, height, top, f, from: when(zero, -1), to: when(zero, 1), rise: when(ten, -1), set: when(ten, 1) };
}
const look = (p) => { const d = add(p, HERE, -1), r = hypot(...d); return { r, el: asin(dot(d, UP) / r), az: (atan2(dot(d, EAST), dot(d, NORTH)) + 2 * PI) % (2 * PI) }; };

// lines on the globe as flat numbers x y z of unit length; edge = the border of the map, not a coast
const flat = (points) => ({ n: points.length, v: Float32Array.from(points.flat()), edge: Uint8Array.from(points, (p) => +!!p.edge) });
// coast lines: number of points, then steps in hundredths of a degree from 72 E, 22 S; zigzag, 7 bits a byte
function coast(bytes) {
  const rings = [];
  let i = 0;
  const get = () => { let v = 0, s = 0, b; do { b = bytes[i++]; v |= (b & 127) << s; s += 7; } while (b & 128); return v >>> 1 ^ -(v & 1); };
  while (i < bytes.length) {
    const ring = [];
    let x = 0, y = 0;
    for (let n = get(); n--;) {
      const dx = get(), dy = get(), steps = ring.length ? ceil(max(abs(dx), abs(dy)) / 400) : 1;
      for (let k = 1; k <= steps; k++) { const u = x + dx * k / steps, v = y + dy * k / steps, p = on((v / 100 - 22) * D, (72 + u / 100) * D); p.edge = u <= 3 || v <= 3 || u >= 9997 || v >= 8997; ring.push(p); }
      x += dx; y += dy;
    }
    rings.push(flat(ring));
  }
  return rings;
}
const steps = (n, f) => flat(Array.from({ length: n }, (_, i) => f(i)));
const NET = [...Array.from({ length: 20 }, (_, j) => steps(41, (i) => on((-20 + i * 2.2) * D, (75 + j * 5) * D))), ...Array.from({ length: 18 }, (_, j) => steps(49, (i) => on((-20 + j * 5) * D, (74 + i * 2) * D)))];

const RATES = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000], RATIOS = [1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50];
const FIRST = { h: 550, e: 120, t: .5, r: 100, c: 10 };
const VIEWS = { side: [282 * D, 27 * D], above: [0, 90 * D] };

export async function mount(el, { reduced, state, save }) {
  const $ = (s) => el.querySelector(s), out = Object.fromEntries([...el.querySelectorAll("[data-out]")].map((e) => [e.dataset.out, e])), put = (name, text) => { if (out[name].textContent !== text) out[name].textContent = text; };
  const input = Object.fromEntries(["h", "e", "r", "c", "t"].map((k) => [k, $(`[data-set=${k}]`)])), globeBox = $(".pass-globe"), skyBox = $(".pass-sky"), playButton = $("[data-play]"), views = [...el.querySelectorAll("[name^=pass-view]")];
  const answer = await fetch(el.dataset.coast);
  if (!answer.ok) throw new Error(`coast ${answer.status}`);
  const rings = coast(new Uint8Array(await answer.arrayBuffer()));

  // ---- the address: h550_e120_t62_r100_c10_above, each part only if it differs from the start
  const now = { ...FIRST };
  for (const word of state.split("_")) {
    const [, k, v] = /^([hetrc])(\d+(?:\.\d+)?)$/.exec(word) ?? [];
    if (k) now[k] = { h: clamp(round(v / 10) * 10, 400, 1200), e: clamp(round(v), 15, 165), t: clamp(v / 100, 0, 1), r: RATES.includes(+v) ? +v : FIRST.r, c: RATIOS.includes(+v) ? +v : FIRST.c }[k];
  }
  let used = !!state, view = state.split("_").includes("above") ? "above" : "side";
  const tell = () => { if (used) save([...["h", "e", "t", "r", "c"].filter((k) => abs(now[k] - FIRST[k]) > .004).map((k) => k + (k === "t" ? round(now.t * 100) : now[k])), view === "above" && view].filter(Boolean).join("_")); };

  // ---- one pass, and what follows from it
  let way = null, dots = [], shown = { h: now.h, e: now.e };
  const build = () => {
    way = pass(shown.h, shown.e);
    const steps = 160;
    way.line = Array.from({ length: steps + 1 }, (_, i) => { const t = mix(way.from, way.to, i / steps), p = way.f(t); return { t, p, ...look(p) }; });
    dots = [];
    for (let t = ceil((way.rise - way.top) / 30) * 30; t <= way.set - way.top; t += 30) { const p = way.f(way.top + t); dots.push({ t: way.top + t, whole: t % 60 === 0, p, ...look(p) }); }
  };
  const time = () => mix(way.from, way.to, now.t), place = () => { const p = way.f(time()); return { t: time(), p, ...look(p) }; };
  const pictures = () => { const each = PICTURE / now.c / (now.r * 1e6), all = way.set - way.rise; return { each, all: all / each, sent: clamp(time() - way.rise, 0, all) / each }; };

  // ---- the globe. Seen from far away (parallel lines stay parallel): yaw = direction one looks to, pitch = how steeply
  let [yaw, pitch] = VIEWS[view], frame = null;
  const ink = tokens(el), family = getComputedStyle(el).fontFamily;
  const paint = {
    globe: canvas($(".pass-globe canvas"), (c, w, h) => {
      const small = w < 520, ahead = add(times(NORTH, cos(yaw)), EAST, sin(yaw)), right = add(times(EAST, cos(yaw)), NORTH, -sin(yaw)), high = add(times(UP, cos(pitch)), ahead, sin(pitch)), toward = add(times(UP, sin(pitch)), ahead, -cos(pitch));
      const ring = (el, more = 0) => { const g = apart(way.a, el) + more; return Array.from({ length: 121 }, (_, i) => times(add(times(UP, cos(g)), add(times(NORTH, cos(i * 3 * D)), EAST, sin(i * 3 * D)), sin(g)), R)); };
      const inn = way.line.filter((q) => q.t >= way.rise && q.t <= way.set), base = R * dot(UP, high), wide = R * sin(apart(way.a, LOW));
      // the ring of 10 degrees and the orbit above it always fit, and a little of the edge of the Earth
      let over = min(R - base + 100, wide * 1.04), under = 0, half = wide;
      for (const p of [...ring(LOW), ...inn.map((q) => q.p)]) { const y = dot(p, high) - base; over = max(over, y); under = max(under, -y); half = max(half, abs(dot(p, right))); }
      const k = min((w / 2 - 34) / half, (h - 48) / (over + under)), cx = w / 2, cy = (h - (over + under) * k) / 2 + over * k;
      const X = (p) => cx + k * dot(p, right), Y = (p) => cy - k * (dot(p, high) - R * dot(UP, high));
      const front = (p) => dot(p, toward) > 0 || hypot(dot(p, right), dot(p, high)) > R - 1;
      frame = { X, Y, k };
      const line = (points, test = front) => { let open = false; c.beginPath(); for (const p of points) { if (!test(p)) { open = false; continue; } if (open) c.lineTo(X(p), Y(p)); else c.moveTo(X(p), Y(p)); open = true; } };
      const stroke = (colour, wide = 1, alpha = 1, dash = []) => { c.strokeStyle = colour; c.lineWidth = wide; c.globalAlpha = alpha; c.setLineDash(dash); c.stroke(); c.globalAlpha = 1; c.setLineDash([]); };
      // labels keep clear of each other: one that is only nice to have (spare) stays away where there is no room
      const taken = [];
      const words = (text, x, y, colour = ink.mid, align = "center", spare = false) => {
        c.font = `400 13px ${family}`;
        const long = c.measureText(text).width, l = x - (align === "center" ? long / 2 : align === "right" ? long : 0), box = [l - 6, y - 10, l + long + 6, y + 10];
        if (spare && (l < 8 || l + long > w - 8 || y < 12 || y > h - 12 || taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]))) return false;
        taken.push(box);
        c.textAlign = align; c.textBaseline = "middle"; c.lineJoin = "round"; c.lineWidth = 4; c.strokeStyle = ink.p1; c.globalAlpha = .85; c.strokeText(text, x, y); c.globalAlpha = 1; c.fillStyle = colour; c.fillText(text, x, y);
        return true;
      };
      const ex = cx, ey = cy + k * R * dot(UP, high);

      // stars, the air as a glow, the body of the Earth lit from the upper left, land, coast, a net every five degrees
      for (let i = 0; i < 70; i++) { c.fillStyle = "#dfe9f5"; c.globalAlpha = .12 + (i * 37 % 11) / 22; c.fillRect((i * 7919 % 1009) / 1009 * w, (i * 6101 % 997) / 997 * h, i % 9 ? 1 : 1.6, i % 9 ? 1 : 1.6); } c.globalAlpha = 1;
      const air = c.createRadialGradient(ex, ey, R * k, ex, ey, (R + 260) * k); air.addColorStop(0, "rgba(120, 186, 244, .62)"); air.addColorStop(.22, "rgba(84, 150, 220, .28)"); air.addColorStop(1, "rgba(60, 120, 200, 0)");
      c.beginPath(); c.arc(ex, ey, (R + 260) * k, 0, 2 * PI); c.fillStyle = air; c.fill();
      const sea = c.createRadialGradient(cx - w * .16, cy - h * .12, 0, cx, cy + h * .1, max(w, h) * .78); sea.addColorStop(0, "#2a5f8e"); sea.addColorStop(.42, "#17395c"); sea.addColorStop(1, "#081526");
      c.beginPath(); c.arc(ex, ey, R * k, 0, 2 * PI); c.fillStyle = sea; c.fill();
      c.save(); c.clip();
      const Rk = R * k, land = new Path2D(), shore = new Path2D(), net = new Path2D();
      const trace = (list, path, body) => {
        for (const { n, v, edge } of list) {
          let open = false;
          for (let i = 0, j = 0; i < n; i++, j += 3) {
            const a = v[j], b = v[j + 1], d = v[j + 2], x = a * right[0] + b * right[1] + d * right[2], y = a * high[0] + b * high[1] + d * high[2], seen = a * toward[0] + b * toward[1] + d * toward[2] > 0;
            // what lies behind the edge is moved onto the edge, so that the land keeps its shape
            if (body) { const l = seen ? 1 : hypot(x, y) || 1; body[i ? "lineTo" : "moveTo"](ex + x / l * Rk, ey - y / l * Rk); }
            if (!seen || edge[i]) { open = false; continue; }
            path[open ? "lineTo" : "moveTo"](ex + x * Rk, ey - y * Rk);
            open = true;
          }
        }
      };
      trace(rings, shore, land); trace(NET, net);
      c.fillStyle = "#7f9b78"; c.globalAlpha = .62; c.fill(land, "evenodd"); c.globalAlpha = 1;
      c.strokeStyle = ink.hl; c.lineWidth = 1; c.stroke(net);
      c.strokeStyle = "#cfe0dc"; c.globalAlpha = .5; c.lineJoin = "round"; c.stroke(shore); c.globalAlpha = 1;
      c.restore();
      c.beginPath(); c.arc(ex, ey, R * k, 0, 2 * PI); stroke("#bfe0ff", 1.25, .6);

      // from inside these rings the satellite stands higher than 60, 30, 10 degrees over Taipei
      for (const e of [60, 30]) { line(ring(e * D)); stroke(ink.hl2, 1); }
      line(ring(LOW)); c.fillStyle = ink.ac; c.globalAlpha = .045; c.fill(); stroke(ink.ac, 1.25, .75);
      const label = ring(LOW).filter((p) => X(p) < cx - w * .1).reduce((a, b) => (Y(b) > Y(a) ? b : a));
      words("10°", X(label), Y(label), ink.ac);

      // the curtain between the path and its track on the ground
      const here = place(), ground = (p) => times(p, R / way.a);
      const curtain = (list, alpha) => { if (list.length < 2) return; c.beginPath(); list.forEach((q, i) => c[i ? "lineTo" : "moveTo"](X(q.p), Y(q.p))); [...list].reverse().forEach((q) => { const p = ground(q.p); c.lineTo(X(p), Y(p)); }); c.fillStyle = ink.ac; c.globalAlpha = alpha; c.fill(); c.globalAlpha = 1; };
      curtain(inn, .05);
      curtain([...inn.filter((q) => q.t < here.t), ...(here.t > way.rise && here.t < way.set ? [here] : [])], .1);
      for (const q of dots) { const p = ground(q.p); c.beginPath(); c.moveTo(X(q.p), Y(q.p)); c.lineTo(X(p), Y(p)); stroke(ink.ac, 1, q.t <= here.t ? .7 : .28); }
      line(inn.map((q) => ground(q.p))); stroke(ink.mid, 1.25, 1);
      line(way.line.map((q) => q.p)); stroke(ink.ac, 1.25, .45, [2, 5]);
      line(inn.map((q) => q.p)); stroke(ink.ac, 1.75);

      // the line of sight, and the satellite itself, drawn much too large
      const x = X(here.p), y = Y(here.p), hx = X(HERE), hy = Y(HERE), foot = ground(here.p), linked = here.el >= LOW, good = (way.height / here.r) ** 2;
      if (front(foot)) { c.beginPath(); c.moveTo(x, y); c.lineTo(X(foot), Y(foot)); stroke(ink.ink, 1, .75); c.beginPath(); c.arc(X(foot), Y(foot), 3, 0, 2 * PI); c.fillStyle = ink.ink; c.fill(); }
      c.beginPath(); c.moveTo(hx, hy); c.lineTo(x, y); stroke(ink.p1, 4, .6); c.beginPath(); c.moveTo(hx, hy); c.lineTo(x, y);
      if (linked) stroke(ink.ink, .9 + 1.2 * good, .95); else stroke(ink.low, 1, .9, [3, 4]);
      if (linked && beat) { c.fillStyle = ink.ink; for (let i = 0; i < 9; i++) { const s = (i + beat % 1) / 9; c.beginPath(); c.arc(mix(x, hx, s), mix(y, hy, s), 2.1, 0, 2 * PI); c.fill(); } }
      c.beginPath(); c.arc(hx, hy, 4, 0, 2 * PI); c.fillStyle = ink.p1; c.fill(); stroke(ink.ink, 1.5); c.beginPath(); c.arc(hx, hy, 1.25, 0, 2 * PI); c.fillStyle = ink.ink; c.fill();
      const beside = x > hx ? -1 : 1;
      words("臺北 Taipei", hx + beside * 13, hy + 13, ink.ink, beside < 0 ? "right" : "left");
      // what the hand can take
      if (globeBox.hasAttribute("data-near") || held?.what === "craft") { c.beginPath(); c.arc(x, y, 29, 0, 2 * PI); c.fillStyle = ink.ac; c.globalAlpha = .12; c.fill(); stroke(ink.ac, 1.25, .9); }
      craft(c, here, X, Y, (small ? 15 : 21) / k);
      // after the satellite, so that it never hides a letter
      for (const [name, az] of [["N", 0], ["E", 90], ["S", 180], ["W", 270]]) { const g = apart(way.a, LOW) + 1.3 * D * (small ? 1.7 : 1), p = times(add(times(UP, cos(g)), add(times(NORTH, cos(az * D)), EAST, sin(az * D)), sin(g)), R); if (front(p) && X(p) > 10 && X(p) < w - 10 && Y(p) > 10 && Y(p) < h - 10) words(name, X(p), Y(p), ink.ink); }
      const mx = mix(hx, x, .52), my = mix(hy, y, .52), a = atan2(y - hy, x - hx), off = small ? 14 : 16, nx = -sin(a), ny = cos(a), s = (ny > 0 ? -1 : 1);
      const far = `${round(here.r).toLocaleString("en")} km`;
      if (hypot(x - hx, y - hy) > 96) words(far, mx + nx * off * s + (abs(nx) > .5 ? Math.sign(nx * s) * 22 : 0), my + ny * off * s, linked ? ink.ink : ink.mid); else words(far, x + 30, y - 18, ink.ink, "left");
      if (!small && pitch < 70 * D) {
        taken.push([x - 34, y - 34, x + 34, y + 34], [w - 262, h - 66, w, h]);                  // the satellite, the buttons
        for (const [text, on, dy, spots] of [["軌道 Orbit", (p) => p, -15, [.88, .12, .7, .3]], ["地面軌跡 Ground track", ground, 16, [.7, .86, .3, .16]]]) spots.some((q) => { const p = on(way.f(mix(way.rise, way.set, q))); return words(text, X(p), Y(p) + dy, ink.mid, "center", true); });
      }
    }),

    // ---- the sky over Taipei: the middle is overhead, the outer circle the horizon. East is on the right, as on the map
    sky: canvas($(".pass-sky canvas"), (c, w, h) => {
      const S = min(w, h), cx = w / 2, cy = h / 2, rim = S / 2 - 23, at = (q) => { const r = (90 - q.el / D) / 90 * rim; return [cx + r * sin(q.az), cy - r * cos(q.az)]; };
      const circle = (r) => { c.beginPath(); c.arc(cx, cy, r, 0, 2 * PI); };
      const stroke = (colour, wide = 1, alpha = 1, dash = []) => { c.strokeStyle = colour; c.lineWidth = wide; c.globalAlpha = alpha; c.setLineDash(dash); c.stroke(); c.globalAlpha = 1; c.setLineDash([]); };
      const words = (text, x, y, colour, align = "center") => { c.font = `400 13px ${family}`; c.textAlign = align; c.textBaseline = "middle"; c.lineJoin = "round"; c.lineWidth = 4; c.strokeStyle = ink.bg; c.strokeText(text, x, y); c.fillStyle = colour; c.fillText(text, x, y); };
      circle(rim); c.fillStyle = ink.p1; c.fill();
      circle(rim); c.arc(cx, cy, rim * 8 / 9, 0, 2 * PI, true); c.fillStyle = ink.ink; c.globalAlpha = .05; c.fill(); c.globalAlpha = 1;       // too low
      c.beginPath(); c.moveTo(cx - rim, cy); c.lineTo(cx + rim, cy); c.moveTo(cx, cy - rim); c.lineTo(cx, cy + rim); stroke(ink.hl);
      for (const e of [30, 60]) { circle(rim * (90 - e) / 90); stroke(ink.hl2); }
      circle(rim * 8 / 9); stroke(ink.ac, 1.25, .75);
      circle(rim); stroke(ink.mid, 1.25, .75);
      c.beginPath();
      for (let a = 0; a < 360; a += 5) { const l = a % 90 ? a % 30 ? a % 10 ? 3 : 5 : 7 : 0, x = sin(a * D), y = -cos(a * D); c.moveTo(cx + rim * x, cy + rim * y); c.lineTo(cx + (rim + l) * x, cy + (rim + l) * y); }
      stroke(ink.low, 1, .9);
      for (const [name, x, y] of [["N", 0, -1], ["E", 1, 0], ["S", 0, 1], ["W", -1, 0]]) words(name, cx + x * (rim + 12), cy + y * (rim + 12), ink.ink);
      const here = place(), path = (list) => { c.beginPath(); list.forEach((q, i) => c[i ? "lineTo" : "moveTo"](...at(q))); };
      const inn = way.line.filter((q) => q.t >= way.rise && q.t <= way.set), [x, y] = at(here);
      const side = x > cx ? -1 : 1;
      for (const e of [30, 60]) words(`${e}°`, cx + side * rim * (90 - e) / 90 * sin(PI / 4), cy + rim * (90 - e) / 90 * sin(PI / 4), ink.low);
      words("10°", cx + side * rim * 8 / 9 * sin(PI / 4), cy + rim * 8 / 9 * sin(PI / 4), ink.ac);
      // where one has to point: direction on the rim, height along the line
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + rim * sin(here.az), cy - rim * cos(here.az)); stroke(ink.hl2, 1, 1, [2, 3]);
      path(way.line); stroke(ink.ac, 1.25, .45, [2, 5]);
      path(inn); stroke(ink.ac, 1.5, .5);
      path([...inn.filter((q) => q.t < here.t), ...(here.t > way.rise && here.t < way.set ? [here] : [])]); stroke(ink.ac, 2.25);
      for (const q of dots) { const [a, b] = at(q); c.beginPath(); c.arc(a, b, q.whole ? 2.6 : 1.6, 0, 2 * PI); c.fillStyle = q.whole ? ink.p1 : ink.ac; c.fill(); if (q.whole) stroke(ink.ac, 1.25); }
      c.beginPath(); c.arc(x, y, 7.5, 0, 2 * PI); c.fillStyle = ink.p1; c.fill(); stroke(ink.ink, 1.5); c.beginPath(); c.arc(x, y, 2.75, 0, 2 * PI); c.fillStyle = ink.ink; c.fill();
      skyFrame = { cx, cy, rim, at };
    }),

    // ---- the pass as a line in time: how much weaker than overhead, and below it one frame for every picture that fits
    time: canvas($(".pass-time canvas"), (c, w, h) => {
      const small = w < 520, X = (t) => (t - way.from) / (way.to - way.from) * w, top = 12, foot = h - 58, least = 20 * log10(range(way.a, 0) / way.height), Y = (db) => top + db / least * (foot - top), loss = (q) => 20 * log10(q.r / way.height);
      const here = place(), a = X(way.rise), b = X(way.set), x = X(here.t);
      c.font = `400 13px ${family}`; c.textBaseline = "alphabetic"; c.lineWidth = 1;
      const stroke = (colour, wide = 1, alpha = 1, dash = []) => { c.strokeStyle = colour; c.lineWidth = wide; c.globalAlpha = alpha; c.setLineDash(dash); c.stroke(); c.globalAlpha = 1; c.setLineDash([]); };
      for (const db of [0, 6, 12]) { const y = round(Y(db)) + .5; if (db && y > foot - 12) continue; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); stroke(ink.hl); }
      c.beginPath(); c.moveTo(a, foot); for (const q of way.line) if (q.t >= way.rise && q.t <= way.set) c.lineTo(X(q.t), Y(loss(q))); c.lineTo(b, foot); c.fillStyle = ink.ac; c.globalAlpha = .07; c.fill(); c.globalAlpha = 1;
      c.save(); c.beginPath(); c.rect(a, 0, clamp(x, a, b) - a, h); c.clip();
      c.beginPath(); c.moveTo(a, foot); for (const q of way.line) if (q.t >= way.rise && q.t <= way.set) c.lineTo(X(q.t), Y(loss(q))); c.lineTo(b, foot); c.fillStyle = ink.ac; c.globalAlpha = .12; c.fill(); c.globalAlpha = 1; c.restore();
      c.beginPath(); way.line.forEach((q, i) => c[i ? "lineTo" : "moveTo"](X(q.t), Y(loss(q)))); stroke(ink.ac, 1.25, .45, [2, 5]);
      c.beginPath(); way.line.filter((q) => q.t >= way.rise && q.t <= way.set).forEach((q, i) => c[i ? "lineTo" : "moveTo"](X(q.t), Y(loss(q)))); stroke(ink.ac, 1.75);
      // beside the curve, where there is room; on a phone at the right, because the pass begins at the left
      const names = small ? { 0: ["0 dB"], 6: ["−6 dB"], 12: ["−12 dB"] } : { 0: ["0 dB", "頭頂 overhead"], 6: ["−6 dB", "兩倍遠 twice as far"], 12: ["−12 dB", "四倍遠 four times"] };
      for (const db of [0, 6, 12]) { const y = Y(db); if (y > foot - 12) continue; const more = names[db][1], base = db ? y - 6 : y + 16, free = X(way.line.find((q) => Y(loss(q)) <= base + 4)?.t ?? way.top) - 14; c.textAlign = small ? "right" : "left"; c.fillStyle = ink.mid; c.fillText(names[db][0], small ? w : 0, base); if (more && 52 + c.measureText(more).width < free) { c.fillStyle = ink.low; c.fillText(more, 52, base); } }

      // the strip of pictures
      const { all, sent } = pictures(), y0 = foot + 9, tall = 17, group = [1, 10, 100, 1000, 1e4].find((g) => (b - a) / all * g >= (small ? 4 : 5)) ?? 1e4, step = (b - a) / all * group;
      c.beginPath(); c.moveTo(0, foot + .5); c.lineTo(w, foot + .5); stroke(ink.hl2);
      if (all < 1) { c.beginPath(); c.rect(a + .5, y0 + .5, b - a - 1, tall); stroke(ink.hl2, 1, 1, [3, 3]); c.fillStyle = ink.ac; c.globalAlpha = .55; c.fillRect(a, y0, (b - a) * sent / all, tall + 1); c.globalAlpha = 1; }
      else for (let i = 0; i * group < all; i++) {
        const l = a + i * step, wide = min(step, b - l) - 1, done = clamp(sent / group - i, 0, 1), whole = (i + 1) * group <= all + 1e-6;
        c.fillStyle = ink.ac;
        if (done) { c.globalAlpha = .8; c.fillRect(l, y0, wide * done, tall); }
        if (done < 1) { c.globalAlpha = whole || group > 1 ? .22 : .09; c.fillRect(l + wide * done, y0, wide * (1 - done), tall); }
        c.globalAlpha = 1;
      }
      const each = pictures().each, short = (v) => +v.toPrecision(2);
      put("each", each < 90 ? `${short(each)} s` : `${short(each / 60)} min`); put("group", (all < 1 ? 1 : group).toLocaleString("en"));
      // minutes before and after the highest point
      c.beginPath();
      for (let m = ceil((way.from - way.top) / 60); m <= (way.to - way.top) / 60; m++) { const q = round(X(way.top + m * 60)) + .5; c.moveTo(q, h - 23); c.lineTo(q, h - 23 + (m % 2 ? 4 : 7)); }
      stroke(ink.low);
      c.fillStyle = ink.low; c.textAlign = "center";
      for (let m = -12; m <= 12; m += 2) { const q = X(way.top + m * 60); if (q > 26 && q < w - (small ? 30 : 56) && (!small || m % 4 === 0)) c.fillText(m ? `${m < 0 ? "−" : "+"}${abs(m)}` : small ? "0 分 min" : "最高點 highest", q, h - 3); }
      if (!small) { c.textAlign = "right"; c.fillText("分 min", w, h - 3); }
      c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h - 20); stroke(ink.ink, 1.25);
      c.fillStyle = ink.ink; c.beginPath(); c.moveTo(x - 6, 0); c.lineTo(x + 6, 0); c.lineTo(x, 8); c.fill();
      if (here.r) { c.beginPath(); c.arc(x, Y(loss(here)), 4, 0, 2 * PI); c.fillStyle = ink.p1; c.fill(); stroke(ink.ink, 1.5); }
    }),
  };
  let skyFrame = null, beat = 0, held = null;

  // a small satellite: body, two wings, dish towards the Earth. size = km for one length of the body
  function craft(c, here, X, Y, size) {
    const up = unit(here.p), go = unit(add(way.f(here.t + 1), here.p, -1)), side = cross(up, go), p = (a, b, d) => { const q = add(add(add(here.p, go, a * size), side, b * size), up, d * size); return [X(q), Y(q)]; };
    const face = (list, fill, edge = ink.ink) => { c.beginPath(); list.forEach((q, i) => c[i ? "lineTo" : "moveTo"](...p(...q))); c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = edge; c.lineWidth = 1.1; c.stroke(); };
    c.lineJoin = "round";
    for (const s of [-1, 1]) {
      face([[-.32, s * .5, 0], [.32, s * .5, 0], [.32, s * 1.65, 0], [-.32, s * 1.65, 0]], "#1d4a80", ink.ac);
      c.beginPath(); for (const v of [.88, 1.27]) { c.moveTo(...p(-.32, s * v, 0)); c.lineTo(...p(.32, s * v, 0)); } c.strokeStyle = ink.ac; c.lineWidth = .9; c.stroke();
    }
    const a = .34, box = (d) => [[-a, -a, d], [a, -a, d], [a, a, d], [-a, a, d]];
    face(box(-a), "#7d5c24"); for (const [u, v] of [[0, 1], [1, 2], [2, 3], [3, 0]]) { const l = box(-a), m = box(a); face([l[u], l[v], m[v], m[u]], "#b98a3e"); } face(box(a), "#dcb668");
  }

  const read = () => {
    const here = place(), linked = here.el >= LOW, loss = 20 * log10(here.r / way.height), n = pictures(), long = way.set - way.rise, clock = (s) => `${floor(s / 60)} 分 ${floor(s % 60)} 秒`, en = (s) => `${floor(s / 60)} min ${floor(s % 60)} s`;
    put("el", `${max(0, here.el / D).toFixed(0)}°`); put("az", `${round(here.az / D) % 360}° ${["N", "NE", "E", "SE", "S", "SW", "W", "NW"][round(here.az / D / 45) % 8]}`); put("r", `${round(here.r).toLocaleString("en")} km`); put("loss", `${max(0, loss).toFixed(1)} dB`);
    put("long", clock(long)); put("long-en", en(long));
    const many = floor(n.all), so = floor(n.sent + 1e-6);
    put("all", many.toLocaleString("en")); put("one", many === 1 ? "picture" : "pictures"); put("sent", so.toLocaleString("en"));
    el.toggleAttribute("data-low", !linked);
    put("h", `${round(shown.h)} km`); const e = round(shown.e); put("e", `${e > 90 ? 180 - e : e}°${e === 90 ? "" : e > 90 ? " 東 E" : " 西 W"}`); put("rate", `${now.r.toLocaleString("en")} Mbit/s`); put("ratio", now.c === 1 ? "1 : 1" : `${now.c} : 1`);
    input.t.setAttribute("aria-valuetext", `仰角 ${round(here.el / D)} 度，距離 ${round(here.r)} 公里，已傳 ${so} 張 elevation ${round(here.el / D)} degrees, ${round(here.r)} km, ${so} pictures sent`);
    input.h.setAttribute("aria-valuetext", out.h.textContent); input.e.setAttribute("aria-valuetext", out.e.textContent); input.r.setAttribute("aria-valuetext", out.rate.textContent); input.c.setAttribute("aria-valuetext", out.ratio.textContent);
    input.t.value = now.t * 1000;
  };
  const draw = () => { read(); paint.globe(); paint.sky(); paint.time(); };

  // ---- everything that moves: the play button, a new orbit gliding into place, a view that turns
  let playing = false, seen = false, last = 0, run = 0, aim = null, own = false;
  const tick = (stamp) => {
    const dt = clamp((stamp - last) / 1000 || 0, 0, .1); last = stamp; run = 0;
    let busy = false;
    if (playing && seen) {
      now.t = min(1, now.t + dt / 11); beat += dt * 1.4; busy = true;
      if (own && now.t >= rest) { now.t = rest; playing = own = false; } else if (now.t >= 1) playing = false;
      if (!playing) { busy = false; beat = 0; tell(); label(); }
    }
    if (aim) { const s = 1 - exp(-dt * 7); yaw += (aim[0] - yaw) * s; pitch += (aim[1] - pitch) * s; if (abs(aim[0] - yaw) + abs(aim[1] - pitch) < .002) { [yaw, pitch] = aim; aim = null; } else busy = true; }
    if (abs(shown.h - now.h) > .5 || abs(shown.e - now.e) > .05) { const s = reduced ? 1 : 1 - exp(-dt * 16); shown.h = mix(shown.h, now.h, s); shown.e = mix(shown.e, now.e, s); if (abs(shown.h - now.h) <= .5 && abs(shown.e - now.e) <= .05) shown = { h: now.h, e: now.e }; build(); busy = true; }
    draw();
    if (busy) go();
  };
  const go = () => { run ||= requestAnimationFrame(tick); };
  const label = () => { playButton.setAttribute("aria-pressed", playing); };
  const stop = () => { playing = own = false; beat = 0; label(); };
  const hand = () => { used = true; stop(); };
  const rest = FIRST.t;

  playButton.addEventListener("click", () => { used = true; own = false; playing = !playing; if (playing && now.t >= .999) now.t = 0; if (!playing) beat = 0; label(); last = performance.now(); go(); if (!playing) tell(); });
  input.t.addEventListener("input", () => { hand(); now.t = input.t.value / 1000; go(); tell(); });
  for (const [k, list] of [["h"], ["e"], ["r", RATES], ["c", RATIOS]]) input[k].addEventListener("input", () => { used = true; if (own) stop(); now[k] = list ? list[input[k].value] : +input[k].value; go(); tell(); });
  const chosen = (name) => { view = name; views.forEach((v) => (v.checked = v.value === name)); };
  const turn = (name) => { chosen(name); const [y, p] = VIEWS[name]; yaw += round((y - yaw) / (2 * PI)) * 2 * PI; const goal = [y, p]; yaw = ((yaw - y + PI) % (2 * PI) + 2 * PI) % (2 * PI) + y - PI; if (reduced) [yaw, pitch] = goal; else aim = goal; go(); };
  views.forEach((v) => v.addEventListener("change", () => { used = true; turn(v.value); tell(); }));

  // ---- drag: the satellite goes along its pass, everywhere else the globe turns
  const nearest = (x, y, at) => { let best = 1e9, t = 0; for (const q of way.line) { const [a, b] = at(q), d = hypot(a - x, b - y); if (d < best) { best = d; t = (q.t - way.from) / (way.to - way.from); } } return [t, best]; };
  const spot = (box, e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onGlobe = (q) => [frame.X(q.p), frame.Y(q.p)];
  const drag = (box, start, move) => {
    box.addEventListener("pointerdown", (e) => { if (e.button || e.target.closest("label, button")) return; const what = start(...spot(box, e), e); if (!what) return; held = { id: e.pointerId, what, x: e.clientX, y: e.clientY }; box.setPointerCapture(e.pointerId); box.toggleAttribute("data-held", true); el.toggleAttribute("data-used", true); go(); });
    box.addEventListener("pointermove", (e) => { if (held?.id === e.pointerId) { move(held.what, ...spot(box, e), e.clientX - held.x, e.clientY - held.y, e); held.x = e.clientX; held.y = e.clientY; } else if (e.pointerType === "mouse" && !held) { const was = box.hasAttribute("data-near"), is = !!start(...spot(box, e), null); if (was !== is) { box.toggleAttribute("data-near", is); go(); } } });
    box.addEventListener("pointerleave", () => { if (box.hasAttribute("data-near")) { box.toggleAttribute("data-near", false); go(); } });
    for (const end of ["pointerup", "pointercancel"]) box.addEventListener(end, (e) => { if (held?.id !== e.pointerId) return; held = null; box.toggleAttribute("data-held", false); tell(); go(); });
  };
  const near = (x, y, e) => { if (!frame) return false; const [a, b] = onGlobe(place()), far = e?.pointerType === "touch" ? 44 : 30; return hypot(a - x, b - y) < far; };
  drag(globeBox, (x, y, e) => (near(x, y, e) ? "craft" : e ? "globe" : null), (what, x, y, dx, dy, e) => {
    if (what === "craft") { hand(); now.t = nearest(x, y, onGlobe)[0]; }
    else { aim = null; chosen(""); yaw -= dx * .0062; if (e.pointerType !== "touch") pitch = clamp(pitch + dy * .006, 8 * D, PI / 2); }
    go();
  });
  drag(skyBox, (x, y, e) => (skyFrame && (e ? hypot(x - skyFrame.cx, y - skyFrame.cy) < skyFrame.rim + 20 : nearest(x, y, skyFrame.at)[1] < 16) ? "craft" : null), (what, x, y) => { hand(); now.t = nearest(x, y, skyFrame.at)[0]; go(); });
  skyBox.addEventListener("click", (e) => { if (!skyFrame) return; hand(); now.t = nearest(...spot(skyBox, e), skyFrame.at)[0]; go(); tell(); });
  // arrow keys turn the globe
  globeBox.addEventListener("keydown", (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d || e.target !== globeBox) return; e.preventDefault(); const from = aim ?? [yaw, pitch], goal = [from[0] + d[0] * .16, clamp(from[1] + d[1] * .12, 8 * D, PI / 2)]; chosen(""); if (reduced) [yaw, pitch] = goal; else aim = goal; go(); });

  const sync = () => { input.h.value = now.h; input.e.value = now.e; input.r.value = RATES.indexOf(now.r); input.c.value = RATIOS.indexOf(now.c); chosen(view); };
  sync(); build(); label();
  // the first time it is seen the satellite comes up to its highest point by itself
  if (!used && !reduced) { now.t = 0; playing = own = true; }
  draw();
  return {
    theme() { draw(); },
    show(yes) { seen = yes; if (yes && (playing || aim)) { last = performance.now(); go(); } },
    reset() { Object.assign(now, FIRST); used = false; stop(); sync(); turn("side"); go(); },
  };
}
