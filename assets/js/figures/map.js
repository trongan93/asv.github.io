// The way down to the lab: from the whole Earth to the campus in one continuous movement.
// High up it is the live scene (scene/stage.js); lower down a line map of our own takes over. Both are drawn as seen
// from the same camera, straight above, so every coast lies on itself while one fades into the other.
// Data: assets/data/map/*.json, made by _tools/map.py from OpenStreetMap.
//
//   const map = mount(box, { stage, onMove, onPick, onRest })     box: the .stage; stage: what stage() gave
//                            avoid(): boxes { l, r, t, b } where no name may stand
//   map.fly("campus" | { lat, lon, alt }, { ms })   map.height(alt)  from the slider   map.zoom(factor)   map.view   map.at   map.dispose()

import { canvas, soon, tokens } from "../parts/figure.js";
import { learnt } from "../scene/controls.js";

const R = 6371, D = Math.PI / 180, HALF = Math.tan(14 * D);          // the scene looks through 28 degrees
export const LAB = { lat: 25.0419817, lon: 121.5381609 };             // where the page's link to Google Maps leads
export const STOPS = {
  earth: { lat: 20, lon: 121, alt: 27000 }, taiwan: { lat: 23.7, lon: 120.95, alt: 1080 },
  taipei: { lat: 25.049, lon: 121.532, alt: 27 }, campus: { lat: 25.0425, lon: 121.53555, alt: 2.3 },
};
/** All of Taiwan in the picture, in a low one too (a phone held sideways): the lower it is for its width, the higher one stands. True if that is new */
function whole(w, h) { const alt = h && w / h > 1.35 ? Math.round((840 * w) / h) : 1080, other = alt !== STOPS.taiwan.alt; STOPS.taiwan.alt = alt; return other; }
const ORDER = ["earth", "taiwan", "taipei", "campus"];
export const LOW = 0.7, HIGH = 27000;
const quiet = matchMedia("(prefers-reduced-motion: reduce)");

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), mix = (a, b, t) => a + (b - a) * t;
/** 0 at height a, 1 at height b, evenly in the logarithm: how a layer comes and goes */
const on = (alt, a, b) => { const t = clamp(Math.log(alt / a) / Math.log(b / a)); return t * t * (3 - 2 * t); };
const unit = (lat, lon) => { const c = Math.cos(lat * D); return [c * Math.cos(lon * D), c * Math.sin(lon * D), Math.sin(lat * D)]; };
export const apart = (a, b) => { const p = unit(a.lat, a.lon), q = unit(b.lat, b.lon); return 2 * R * Math.asin(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / 2); };

// ---------------------------------------------------------------- the data
function decode(text, q) {                 // see _tools/map.py: each line becomes points on the unit sphere, with a middle and a reach
  if (!text) return [];
  return text.split(" ").map((s) => {
    const p = []; let i = 0, x = 0, y = 0;
    const next = () => { let r = 0, k = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << k; k += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
    while (i < s.length) { x += next(); y += next(); p.push(...unit(y * q, x * q)); }
    const v = new Float64Array(p), m = [0, 0, 0]; for (let j = 0; j < v.length; j++) m[j % 3] += v[j];
    const l = Math.hypot(...m) || 1; m.forEach((_, k) => (m[k] /= l)); let reach = 0;
    for (let j = 0; j < v.length; j += 3) reach = Math.max(reach, Math.hypot(v[j] - m[0], v[j + 1] - m[1], v[j + 2] - m[2]));
    return { v, m, reach };
  });
}

export function mount(box, { stage, base, avoid, onMove, onPick, onRest } = {}) {
  const sheet = Object.assign(document.createElement("canvas"), { className: "map" }); sheet.setAttribute("aria-hidden", "true"); box.append(sheet);
  const fine = document.createElement("canvas"), css = tokens(box);
  const data = {}, asked = {}, low = whole(box.clientWidth, box.clientHeight), v = { ...STOPS.taiwan };
  let W = 0, H = 0, F = 1, moved = false, live = false, no3d = false, plain = 0, plainTo = 0, dead = false;

  const load = (name) => (asked[name] ??= fetch(new URL(`${name}.json`, base)).then((r) => r.json()).then((d) => {
    const layers = {}; for (const k in d.layers) layers[k] = decode(d.layers[k], d.q);
    data[name] = { layers, names: d.names.map((n) => ({ ...n, lon: n.at[0], lat: n.at[1], u: unit(n.at[1], n.at[0]) })) }; places = null; draw();
  }).catch((e) => { asked[name] = null; console.warn("map", name, e.message); }));
  const need = () => { if (v.alt < STOPS.taiwan.alt * 1.4) load("taiwan"); if (v.alt < 170) load("taipei"); if (v.alt < 60) load("campus"); };

  // ---------------------------------------------------------------- the camera: over v, looking straight down, north up
  let E, N, U, A;
  const aim = () => { const a = v.lat * D, o = v.lon * D, s = Math.sin(a), c = Math.cos(a); A = 1 + v.alt / R; U = [c * Math.cos(o), c * Math.sin(o), s]; E = [-Math.sin(o), Math.cos(o), 0]; N = [-s * Math.cos(o), -s * Math.sin(o), c]; };
  const see = (u) => { const up = u[0] * U[0] + u[1] * U[1] + u[2] * U[2], z = F / (A - up); return { x: W / 2 + (u[0] * E[0] + u[1] * E[1]) * z, y: H / 2 - (u[0] * N[0] + u[1] * N[1] + u[2] * N[2]) * z, visible: up > 1 / A }; };
  const project = (lat, lon) => see(unit(lat, lon));
  function ground(px, py) {                // the place under a point of the picture, null beside the globe
    const x = (px - W / 2) / F, y = (H / 2 - py) / F, a = 1 + x * x + y * y, h = v.alt / R, q = A * A - a * (2 * h + h * h); if (q < 0) return null;
    const t = (2 * h + h * h) / (A + Math.sqrt(q)), w = A - t, p = [0, 1, 2].map((i) => x * t * E[i] + y * t * N[i] + w * U[i]);
    return { lat: Math.asin(clamp(p[2], -1, 1)) / D, lon: Math.atan2(p[1], p[0]) / D };
  }
  const perKm = () => F / v.alt;           // pixels for a kilometre in the middle
  // near the ground there is only as much map as one needs to find the way
  const ROOM = [[LOW, 0.8], [2, 0.7], [4, 2.6], [27, 9], [60, 40], [240, 260], [900, 520], [2500, 3500]];
  function keepIn() {
    v.alt = clamp(v.alt, LOW, no3d ? STOPS.taiwan.alt * 1.2 : HIGH); v.lon = ((v.lon + 540) % 360) - 180;
    if (v.alt >= 2500) { v.lat = clamp(v.lat, -70, 75); return; }
    let i = 0; while (i < ROOM.length - 2 && v.alt > ROOM[i + 1][0]) i++;
    const [[a0, r0], [a1, r1]] = [ROOM[i], ROOM[i + 1]], room = Math.exp(mix(Math.log(r0), Math.log(r1), clamp(Math.log(v.alt / a0) / Math.log(a1 / a0))));
    const mid = v.alt > 60 ? { lat: mix(LAB.lat, 23.8, on(v.alt, 60, 240)), lon: mix(LAB.lon, 120.9, on(v.alt, 60, 240)) } : v.alt < 6 ? STOPS.campus : LAB, far = apart(mid, v);
    if (far > room) { const k = room / far; v.lat = mid.lat + (v.lat - mid.lat) * k; v.lon = mid.lon + (v.lon - mid.lon) * k; }
  }

  // ---------------------------------------------------------------- drawing
  let col = {};
  const ink = () => { const rgb = (s) => (s.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map((x, i, all) => (s.startsWith("color(") ? +x * 255 : +x)); const hex = (s) => (s[0] === "#" ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : rgb(s)); for (const k of ["ink", "mid", "ac", "bg", "p1", "p2"]) col[k] = hex(css[k]); col.dark = document.documentElement.dataset.dark === "true"; };
  const c = (k, a = 1) => `rgba(${(Array.isArray(k) ? k : col[k]).map(Math.round)},${a})`, blend = (a, b, t) => [0, 1, 2].map((i) => mix(col[a][i], col[b][i], t));

  // rings come with their first point again at the end; closePath() on some thousand of them takes 50 ms
  function trace(g, lines) {
    const px = F / v.alt * R, x0 = W / 2, y0 = H / 2;
    g.beginPath();
    for (const { v: p, m, reach } of lines) {
      const s = see(m), r = reach * px * 1.1 + 4; if (!s.visible && reach < 0.1) continue; if (s.x + r < 0 || s.x - r > W || s.y + r < 0 || s.y - r > H) continue;
      if (r < 1) continue;
      for (let i = 0; i < p.length; i += 3) {
        const a = p[i], b = p[i + 1], d = p[i + 2], z = F / (A - a * U[0] - b * U[1] - d * U[2]), x = x0 + (a * E[0] + b * E[1]) * z, y = y0 - (a * N[0] + b * N[1] + d * N[2]) * z;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
    }
  }
  const fill = (g, lines, style) => { if (lines?.length) { trace(g, lines); g.fillStyle = style; g.fill("evenodd"); } };
  const line = (g, lines, style, width) => { if (lines?.length) { trace(g, lines); g.strokeStyle = style; g.lineWidth = width; g.stroke(); } };
  // a street is as wide as it is, but never thinner than a hair; the wider, the paler
  const street = (g, lines, metres, thin, alpha) => { if (alpha <= 0.01) return; const w = Math.max(thin, metres * perKm() / 1000); line(g, lines, c("ink", mix(col.dark ? 0.34 : 0.4, col.dark ? 0.085 : 0.09, clamp((w - 1.2) / 5)) * alpha), w); };

  const cover = () => Math.max(live || !moved ? on(v.alt, 560, 230) : 1, plain);
  function paint(g) {
    aim(); ink(); if (!W) return;
    const { alt } = v, G = cover(), tw = data.taiwan?.layers, tp = data.taipei?.layers, ca = data.campus?.layers;
    const sea = col.dark ? blend("bg", "ac", 0.065) : blend("p1", "ac", 0.13), land = col.dark ? blend("p2", "mid", 0.045) : blend("p1", "p2", 0.55), lake = col.dark ? blend("bg", "ac", 0.17) : blend("p1", "ac", 0.24), park = col.dark ? blend("bg", "mid", 0.13) : blend("p1", "mid", 0.1);
    g.lineJoin = g.lineCap = "round";
    if (G > 0.004) {
      g.fillStyle = c(sea, G); g.fillRect(0, 0, W, H);
      if (tw) fill(g, tw.land, c(land, G));
    }
    if (tw) {
      const near = on(alt, 60, 26);
      line(g, tw.land, c("ink", (col.dark ? 0.5 : 0.55) * (live || !moved ? on(alt, 820, 380) : 1)), 1.1);
      g.setLineDash([1, 4]); line(g, tw.county, c("ink", 0.42 * on(alt, 430, 190) * (1 - on(alt, 40, 18))), 1); g.setLineDash([]);
      const n = on(alt, 300, 130) * (1 - near);
      fill(g, tw.water, c(lake, G * on(alt, 420, 200) * (1 - near)));
      if (n > 0.01) { line(g, tw.trunk, c("ink", 0.16 * n), 0.8); line(g, tw.motorway, c("ink", 0.34 * n), 1.1); line(g, tw.rail, c("ink", 0.2 * n), 0.8); }
      rails(g, tw.hsr, on(alt, 620, 300) * (1 - on(alt, 14, 8)), 1.1);
    }
    if (tp && alt < 90) {
      const a = on(alt, 85, 42), b = on(alt, 46, 24);
      fill(g, tp.water, c(lake, a)); fill(g, tp.park, c(park, b));
      street(g, tp.secondary, 9, 0.7, 0.62 * on(alt, 44, 20)); street(g, tp.primary, 10, 0.9, 0.85 * b); street(g, tp.trunk, 11, 0.9, 0.8 * a); street(g, tp.motorway, 12, 1.2, a);
      line(g, tp.runway, c("ink", 0.2 * b), Math.max(2, 60 * perKm() / 1000));
    }
    if (ca && alt < 16) {
      // the quarter round the campus, sharp in the middle and running out into the city
      const a = on(alt, 14, 5.5), t = fine.getContext("2d"), s = sheet.width / W;
      if (fine.width !== sheet.width || fine.height !== sheet.height) { fine.width = sheet.width; fine.height = sheet.height; }
      t.setTransform(s, 0, 0, s, 0, 0); t.globalCompositeOperation = "source-over"; t.clearRect(0, 0, W, H); t.lineJoin = t.lineCap = "round";
      fill(t, ca.park, c(park)); fill(t, ca.water, c(lake));
      fill(t, ca.campus, c("ac", col.dark ? 0.075 : 0.085));
      street(t, ca.service, 3, 0.5, 0.55 * on(alt, 5, 2.6)); street(t, ca.street, 5, 0.6, 0.8); street(t, ca.tertiary, 8, 0.7, 0.9); street(t, ca.foot, 1.6, 0.6, 0.55 * on(alt, 3.6, 1.8));
      fill(t, ca.building, col.dark ? c("ink", 0.065) : c("p2")); line(t, ca.building, c("ink", col.dark ? 0.17 : 0.24), clamp(3.2 / alt, 0.35, 0.9));
      line(t, ca.field, c("ac", 0.4), 0.8);
      fill(t, ca.hall, c("ac", col.dark ? 0.17 : 0.16)); line(t, ca.hall, c("ac", col.dark ? 0.62 : 0.7), 1);
      line(t, ca.campus, c("ac", 0.5), 1);
      fill(t, ca.lab, c("ac", 0.95));
      const o = project(STOPS.campus.lat, STOPS.campus.lon), k = perKm(), fade = t.createRadialGradient(o.x, o.y, 0.5 * k, o.x, o.y, 0.86 * k); fade.addColorStop(0, "#000"); fade.addColorStop(1, "transparent");
      t.globalCompositeOperation = "destination-in"; t.fillStyle = fade; t.fillRect(0, 0, W, H);
      g.save(); g.globalAlpha = a; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(fine, 0, 0); g.restore();
    }
    if (tp && alt < 60) { rails(g, tp.rail, on(alt, 40, 22) * 0.8, 1); metro(g, tp.mrt, on(alt, 58, 26)); }
    names(g);
  }
  // railways: a line with cross-ties of ground; the metro: a clear line on a band of ground
  const rails = (g, lines, a, w) => { if (a < 0.01) return; line(g, lines, c("ink", 0.5 * a), w + 1.4); g.setLineDash([5, 5]); line(g, lines, c("bg", 0.9 * a), w); g.setLineDash([]); };
  const metro = (g, lines, a) => { if (a < 0.01) return; const w = clamp(26 / v.alt, 1.1, 2.2); line(g, lines, c("bg", 0.6 * a), w + 2.4); line(g, lines, c("ink", (col.dark ? 0.62 : 0.66) * a), w); };

  // ---------------------------------------------------------------- names
  // at which heights each kind is written, and its mark
  const KINDS = { lab: [HIGH + 1, 0], campus: [34, 0], city: [1400, 34], air: [330, 9], rail: [120, 1.4], spot: [48, 5], area: [52, 11], mrt: [36, 0], park: [5.2, 0], road: [7.5, 0], hall: [2.9, 0], gate: [4, 0], exit: [3.6, 0] };
  const WORD = { city: ["城市", "City"], air: ["機場", "Airport"], rail: ["車站", "Station"], spot: ["地標", "Landmark"], area: ["行政區", "District"], mrt: ["捷運站", "MRT station"], park: ["公園", "Park"], hall: ["校園建築", "Campus building"], gate: ["校門", "Campus gate"], exit: ["捷運出口", "MRT exit"], campus: ["校園", "Campus"], road: ["道路", "Street"], lab: ["實驗室", "Lab"] };
  let keepClear = [], places = null, shown = [], hover = null, picked = null, fontsAsked = new Set();
  const list = () => (places ??= [{ k: "lab", zh: "AeroSat Vision Lab", en: "", ...LAB, u: unit(LAB.lat, LAB.lon), r: -1 }, ...["campus", "taipei", "taiwan"].flatMap((f) => (data[f]?.names || []).filter((n) => f !== "taipei" || !data.campus || !data.campus.names.some((m) => m.k === "mrt" && m.zh === n.zh)))].sort((a, b) => a.r - b.r));
  const FONT = getComputedStyle(document.documentElement).getPropertyValue("--font"), font = (size, w = 400) => `${w} ${size}px ${FONT}`;
  const word = (g, text, x, y, size, tone, a = 1, w) => { const style = c(tone, a); g.font = font(size, w); [g.lineWidth, g.strokeStyle] = col.dark ? [2.5, c("bg", 0.7 * a * a)] : [3.4, c("bg", 0.82 * a * a)]; g.strokeText(text, x, y); g.fillStyle = style; g.fillText(text, x, y); };
  const free = (taken, q) => !taken.some((t) => q.l < t.r && q.r > t.l && q.t < t.b && q.b > t.t);
  function names(g) {
    const taken = [...keepClear], { alt } = v, small = W < 620; shown = []; let fresh = "";
    g.textBaseline = "middle"; g.lineJoin = "round";
    // the marks first, so that no name covers one
    const all = list().filter((n) => { const [hi, lo] = KINDS[n.k]; if (alt > hi || alt < lo) return false; Object.assign(n, see(n.u)); return n.visible && n.x > -40 && n.x < W + 40 && n.y > -40 && n.y < H + 40; });
    for (const n of all) {
      const [hi, lo] = KINDS[n.k], a = clamp(on(alt, hi, hi * 0.72) * (lo ? 1 - on(alt, lo * 1.3, lo) : 1)); n.a = n.k === "lab" ? 1 : a; if (n.a < 0.02) continue;
      const lit = n === hover || n === picked;
      if (["mrt", "rail", "air", "spot"].includes(n.k)) {
        const s = n.k === "mrt" ? clamp(34 / alt, 1.7, 4) : 3.2; if (n.k === "mrt" && alt > 24 && n.r > 8) { n.a = 0; continue; }
        ring(g, n, s, lit);
        taken.push({ l: n.x - s - 1, r: n.x + s + 1, t: n.y - s - 1, b: n.y + s + 1 }); shown.push({ n, l: n.x - 9, r: n.x + 9, t: n.y - 9, b: n.y + 9, dot: true });
      } else if (n.k === "exit") {
        g.fillStyle = c(lit ? "ac" : "ink", 0.9 * n.a); g.beginPath(); g.roundRect(n.x - 7.5, n.y - 7.5, 15, 15, 2); g.fill(); g.font = font(11, 500); g.textAlign = "center"; g.fillStyle = c("bg", n.a); g.fillText(n.zh, n.x, n.y + 0.5);
        const q = { l: n.x - 8, r: n.x + 8, t: n.y - 8, b: n.y + 8 }; taken.push(q); shown.push({ n, ...q, dot: true });
      } else if (n.k === "gate") {
        g.fillStyle = c("ac", n.a); g.beginPath(); g.moveTo(n.x, n.y - 5); g.lineTo(n.x + 5, n.y); g.lineTo(n.x, n.y + 5); g.lineTo(n.x - 5, n.y); g.fill();
        const q = { l: n.x - 6, r: n.x + 6, t: n.y - 6, b: n.y + 6 }; taken.push(q); shown.push({ n, ...q, dot: true });
      }
    }
    for (const n of all) {
      if (n.a < 0.02) continue; const lit = n === hover || n === picked, k = n.k; g.textAlign = "left";
      if (k === "lab") { pin(g, n, taken, lit); continue; }
      if (k === "exit") continue;
      if (k === "road") {
        const room = n.l * perKm() / 1000, both = n.en ? `${n.zh}  ${n.en}` : n.zh; g.font = font(12.5); let text = both, w = g.measureText(both).width; if (w > room * 0.94 || small) { text = n.zh; w = g.measureText(text).width; } if (w > room * 1.1) continue;
        const r = -n.turn * D, h = 8; const cx = Math.abs(Math.cos(r)) * w / 2 + Math.abs(Math.sin(r)) * h, cy = Math.abs(Math.sin(r)) * w / 2 + Math.abs(Math.cos(r)) * h;
        // the box of a slanting name is mostly empty: test it in short pieces
        const parts = [], m = Math.max(1, Math.round(w / 26)); for (let i = 0; i <= m; i++) { const t = (i / m - 0.5) * w, x = n.x + Math.cos(r) * t, y = n.y + Math.sin(r) * t; parts.push({ l: x - h, r: x + h, t: y - h, b: y + h }); }
        if (parts.some((q) => q.l < 0 || q.r > W || !free(taken, q))) continue;
        taken.push(...parts); shown.push(...parts.map((q) => ({ n, ...q }))); g.save(); g.translate(n.x, n.y); g.rotate(r); g.textAlign = "center"; word(g, text, 0, 0, 12.5, lit ? "ac" : "mid", n.a); g.restore(); fresh += text; continue;
      }
      if (k === "city" && !free(taken, { l: n.x - 5, r: n.x + 5, t: n.y - 5, b: n.y + 5 })) continue;
      const big = k === "campus" || k === "rail" || k === "city" || k === "air", size = k === "campus" ? 14.5 : big ? 13.5 : 13, two = n.en && !(k === "hall" || k === "park" || k === "gate") && !(k === "mrt" && n.r > 1 && alt > 15);
      const tone = k === "area" ? "mid" : k === "hall" || k === "campus" || k === "gate" ? "ac" : "ink";
      g.font = font(size, big ? 500 : 400); const w1 = g.measureText(n.zh).width; g.font = font(size - 1.5); const w2 = two ? g.measureText(n.en).width : 0;
      const mark = !["area", "hall", "park", "campus"].includes(k);
      const spots = mark ? [[n.x + 10, "left", 0], [n.x - 10, "right", 0], [n.x + 8, "left", 26], [n.x - 8, "right", 26], [n.x + 8, "left", -26]] : [[n.x, "center", 0]];
      // too narrow for both languages: the Chinese alone, a little higher or lower
      const tries = spots.map((s) => [...s, two]); if (two && mark) for (const dy of [0, -9, 9]) tries.push([n.x + 10, "left", dy, false], [n.x - 10, "right", dy, false]);
      for (const [x, align, dy, en] of tries) {
        const w = en ? Math.max(w1, w2) : w1, h = en ? 31 : 17, y = n.y + dy;
        const l = align === "left" ? x : align === "right" ? x - w : x - w / 2, q = { l: l - 3, r: l + w + 3, t: y - h / 2 - 1, b: y + h / 2 + 1 };
        if (!free(taken, q) || q.l < 4 || q.r > W - 4) continue;
        if (k === "city") ring(g, n, 3.2, lit);
        taken.push(q); shown.push({ n, ...q }); g.textAlign = align; word(g, n.zh, x, y - (en ? 7.5 : 0), size, lit ? "ac" : tone, n.a * (k === "area" ? 0.9 : 1), big ? 500 : 400); if (en) word(g, n.en, x, y + 8.5, size - 1.5, lit || k === "campus" ? "ac" : col.dark ? blend("bg", "ink", 0.8) : "mid", n.a); fresh += n.zh; break;
      }
    }
    wantFonts(fresh);
  }
  const ring = (g, n, s, lit) => { g.beginPath(); g.arc(n.x, n.y, lit ? s + 1.4 : s, 0, 7); g.fillStyle = c("bg", n.a); g.fill(); g.strokeStyle = c(lit ? "ac" : "ink", 0.95 * n.a); g.lineWidth = 1.3; g.stroke(); };
  // the lab: a needle that stands on its house, with its name beside the head
  function pin(g, n, taken, lit) {
    const up = clamp(46 - 3 * Math.log(v.alt), 26, 46), x = n.x, y = n.y - up, right = x < W - 190; g.lineCap = "butt";
    g.strokeStyle = c("bg", 0.55); g.lineWidth = 3.6; g.beginPath(); g.moveTo(x, n.y); g.lineTo(x, y); g.stroke(); g.strokeStyle = c("ac"); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, n.y); g.lineTo(x, y); g.stroke();
    g.fillStyle = c("bg", 0.7); g.beginPath(); g.arc(x, y, 8.5, 0, 7); g.fill(); g.fillStyle = c("ac"); g.beginPath(); g.arc(x, y, lit ? 6.4 : 5, 0, 7); g.fill(); g.fillStyle = c("bg"); g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill();
    if (v.alt > 3) { g.fillStyle = c("ac"); g.beginPath(); g.arc(x, n.y, 1.8, 0, 7); g.fill(); }
    g.font = font(14.5, 500); const w = g.measureText(n.zh).width, l = right ? x + 14 : x - 14 - w, q = { l: Math.min(l, x - 9) - 2, r: Math.max(l + w, x + 9) + 4, t: y - 12, b: y + 12 };
    taken.push(q, { l: x - 4, r: x + 4, t: y, b: n.y }); shown.push({ n, ...q }); g.textAlign = "left"; word(g, n.zh, l, y, 14.5, lit ? "ac" : "ink", 1, 500);
  }
  // web fonts come in slices: ask for the ones these names need, then draw again
  const wantFonts = (text) => { const missing = [...new Set(text)].filter((x) => !fontsAsked.has(x)).join(""); if (!missing || !document.fonts?.load) return; for (const x of missing) fontsAsked.add(x); document.fonts.load(font(13), missing).then((got) => got.length && !dead && draw()).catch(() => {}); };

  const ask = canvas(sheet, (g, w, h) => paint(g));
  let direct = null;
  const draw = () => ask();
  // the shape of the picture is known only when the views of the scene have been read: measured again then
  const measure = () => { W = box.clientWidth; H = box.clientHeight; const there = same(STOPS.taiwan); if (whole(W, H) && there) v.alt = STOPS.taiwan.alt; F = Math.max(H, W / (stage?.state.frame || 1)) / 2 / HALF; keepClear = avoid?.() ?? []; aim(); onMove?.(v); draw(); }, sized = new ResizeObserver(measure); sized.observe(box);

  // ---------------------------------------------------------------- scene and map together
  let sent = "";
  function scene() {
    if (!live || "exploring" in document.documentElement.dataset) return;
    const hidden = cover() > 0.997; box.toggleAttribute("data-mapped", hidden); if (hidden) return;
    const key = `${v.lat},${v.lon},${v.alt}`; if (key === sent) return; sent = key;
    stage.go({ cam: { lat: v.lat, lon: v.lon, alt: v.alt }, clouds: mix(0.15, 0.6, on(v.alt, 1500, 14000)) }, { ms: 0 });
    stage.space?.render();                  // in this frame, so that the lines of the map never lag behind the picture
  }
  function changed(hand = true) {
    if (hand && !moved) { moved = true; if (!live && !no3d) { plainTo = plain = 1; stage?.make(true); } }
    keepIn(); aim(); need(); scene(); onMove?.(v); draw();
  }

  // ---------------------------------------------------------------- moving
  let flight = null, raf = 0, last = 0; const speed = { x: 0, y: 0, z: 0, px: 0, py: 0 };
  const run = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };
  function tick(now) {
    raf = 0; if (dead) return; const dt = last ? Math.min(50, now - last) : 16; last = now; let busy = false;
    if (flight) {
      const f = flight, t = f.ms ? clamp((f.t += dt) / f.ms) : 1, e = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2; f.go(f.soft ? 1 - (1 - t) ** 3 : e); if (t >= 1) { flight = null; f.done(); } changed(); busy = true;
    } else if (!held && (speed.x || speed.y)) {
      shift(speed.px, speed.py, speed.x * dt, speed.y * dt); const k = Math.exp(-dt / 300); speed.x *= k; speed.y *= k; if (Math.hypot(speed.x, speed.y) < 0.012) speed.x = speed.y = 0; changed(); busy = true;
    }
    if (plain !== plainTo) { plain = plainTo > plain ? Math.min(plainTo, plain + dt / 500) : Math.max(plainTo, plain - dt / 700); scene(); draw(); busy = true; }
    if (busy) { raf = requestAnimationFrame(tick); } else rest();
  }
  let resting; const rest = () => { clearTimeout(resting); resting = setTimeout(() => !dead && !flight && !held && onRest?.(v), 160); };
  const same = (s) => Math.abs(Math.log(v.alt / s.alt)) < 0.02 && apart(v, s) < s.alt * 0.02;

  /** The way with the least rush for the eye (van Wijk and Nuij): out as far as needed, across, in again. */
  function fly(to, { ms, soft } = {}) {
    const b = { ...v, ...(typeof to === "string" ? STOPS[to] : to) }; speed.x = speed.y = 0; flight?.done(); onPick?.(null); picked = null;
    if (no3d) b.alt = Math.min(b.alt, STOPS.taiwan.alt);
    const a = { ...v }, dl = ((b.lon - a.lon + 540) % 360) - 180, u = apart(a, b), w0 = a.alt / 2, w1 = b.alt / 2, r = 1.25;
    let at, S;
    if (u < Math.min(w0, w1) * 0.02) { S = Math.abs(Math.log(w1 / w0)) / r; at = (e) => [e, w0 * (w1 / w0) ** e]; }
    else {
      const bi = (i) => (w1 * w1 - w0 * w0 + (i ? -1 : 1) * r ** 4 * u * u) / (2 * (i ? w1 : w0) * r * r * u), ln = (x) => -Math.asinh(x), r0 = ln(bi(0)), r1 = ln(bi(1)); S = (r1 - r0) / r;
      at = (e) => { const s = e * S; return [(w0 / (r * r) * (Math.cosh(r0) * Math.tanh(r * s + r0) - Math.sinh(r0))) / u, (w0 * Math.cosh(r0)) / Math.cosh(r * s + r0)]; };
    }
    ms ??= clamp(Math.abs(S) * 520, 380, 4400); if (quiet.matches) ms = 0;
    // on the way up one arrives with the place; on the way down the place comes first
    return new Promise((done) => {
      flight = { t: 0, ms, soft, done, go: (e) => { if (e >= 1) return Object.assign(v, b); const [k, w] = at(e); v.lat = mix(a.lat, b.lat, clamp(k)); v.lon = a.lon + dl * clamp(k); v.alt = w * 2; } };
      if (ms) run(); else { flight.go(1); flight = null; changed(); rest(); done(); }
    });
  }
  /** Straight up or down, for the slider: the four stops are the way, and what the hand has added is gone after a while. */
  const track = (alt) => {
    const s = ORDER.map((k) => STOPS[k]); let i = 0; while (i < 2 && alt < s[i + 1].alt) i++;
    const t = clamp((alt - s[i + 1].alt) / (s[i].alt - s[i + 1].alt)); return { lat: mix(s[i + 1].lat, s[i].lat, t), lon: mix(s[i + 1].lon, s[i].lon, t) };
  };
  function height(alt) {
    flight?.done(); flight = null; speed.x = speed.y = 0; const o = track(v.alt), n = track(alt), k = Math.min(1, alt / v.alt) ** 1.6;
    const la = (v.lat - o.lat) * k, lo = (v.lon - o.lon) * k; v.alt = alt; v.lat = n.lat + la; v.lon = n.lon + lo; changed(); rest();
  }
  let aimAt = 0;
  function zoom(k, x, y) {                  // buttons, keys and double click: a short flight, about a point of the picture
    const from = flight && aimAt ? aimAt : v.alt, alt = clamp(from * k, LOW, no3d ? 1300 : HIGH), g = x === undefined ? null : ground(x, y), t = alt / v.alt; aimAt = alt;
    fly({ alt, ...(g && { lat: g.lat + (v.lat - g.lat) * t, lon: g.lon + (v.lon - g.lon) * t }) }, { ms: 420, soft: true }).then(() => { if (!flight) aimAt = 0; });
  }

  // ---------------------------------------------------------------- the hand
  let held = null; const down = new Map();
  function hold(g, x, y) {                  // turns the Earth until the place g lies under x, y
    for (let i = 0; i < 4; i++) { const q = ground(x, y); if (!q) return false; const a = g.lat - q.lat, o = ((g.lon - q.lon + 540) % 360) - 180, k = Math.min(1, 40 / (Math.hypot(a, o) + 1e-9)); v.lat += a * k; v.lon += o * k; aim(); if (Math.hypot(a, o) < 1e-7) break; }
    return true;
  }
  function shift(x, y, dx, dy) { const g = ground(x, y); if (g && hold(g, x + dx, y + dy)) return; const k = (v.alt * HALF * 2) / H / R / D; v.lat += dy * k; v.lon -= (dx * k) / Math.max(0.3, Math.cos(v.lat * D)); }
  const spot = (e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const other = (e) => e.target.closest("a, button, input, [data-nodrag]");
  const pair = () => { const [p, q] = [...down.values()]; return { d: Math.max(20, Math.hypot(p[0] - q[0], p[1] - q[1])), x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2 }; };
  function press(e) {
    if (other(e) || e.button > 0) return; const [x, y] = spot(e), touch = e.pointerType === "touch"; down.set(e.pointerId, [x, y]); flight?.done(); flight = null; speed.x = speed.y = 0;
    if (down.size === 2) { const p = pair(); held = { two: p.d, g: ground(p.x, p.y) }; for (const id of down.keys()) try { box.setPointerCapture(id); } catch {} return; }
    if (down.size > 2) return;
    held = { id: e.pointerId, x, y, x0: x, y0: y, t: e.timeStamp, t0: e.timeStamp, wait: touch, far: 0, g: ground(x, y) };
  }
  function drag(e) {
    const [x, y] = spot(e);
    if (!down.has(e.pointerId)) { if (e.pointerType === "mouse") { const n = other(e) ? null : find(x, y, 4); if (n !== hover) { hover = n; box.toggleAttribute("data-hit", !!n); draw(); } } return; }
    down.set(e.pointerId, [x, y]);
    if (held?.two) { const p = pair(); v.alt = clamp((v.alt * held.two) / p.d, LOW, HIGH); held.two = p.d; aim(); if (held.g) hold(held.g, p.x, p.y); changed(); return; }
    if (!held || held.id !== e.pointerId) return;
    const h = held; h.far = Math.max(h.far, Math.hypot(x - h.x0, y - h.y0));
    // a finger has to move sideways first: up and down belongs to the page
    if (h.wait) { if (Math.abs(x - h.x0) < 8 || Math.abs(x - h.x0) < Math.abs(y - h.y0)) return; h.wait = false; h.x = x; h.y = y; h.g = ground(x, y); }
    if (h.far < 4) return;
    if (!h.on) { h.on = true; box.dataset.holding = ""; box.dataset.touched = ""; learnt(); try { box.setPointerCapture(e.pointerId); } catch {} }
    const dt = Math.max(1, e.timeStamp - h.t), k = 1 - Math.exp(-dt / 40); speed.x += ((x - h.x) / dt - speed.x) * k; speed.y += ((y - h.y) / dt - speed.y) * k;
    if (!(h.g && hold(h.g, x, y))) { shift(h.x, h.y, x - h.x, y - h.y); h.g = null; } h.x = x; h.y = y; h.t = e.timeStamp; changed();
  }
  function lift(e) {
    if (!down.delete(e.pointerId)) return; delete box.dataset.holding; const h = held; held = null;
    if (h?.two) { if (down.size) { const [[id, [x, y]]] = [...down]; held = { id, x, y, x0: x, y0: y, t: e.timeStamp, t0: 0, far: 9, on: true, g: ground(x, y) }; } else rest(); return; }
    if (!h) return; const [x, y] = spot(e);
    if (e.type === "pointercancel") { speed.x = speed.y = 0; return; }
    if (h.far < 7 && e.timeStamp - h.t0 < 500) { speed.x = speed.y = 0; pick(find(x, y, e.pointerType === "mouse" ? 4 : 14)); return; }
    if (e.timeStamp - h.t > 70 || quiet.matches) speed.x = speed.y = 0; speed.px = x; speed.py = y; if (speed.x || speed.y) run(); else rest();
  }
  const find = (x, y, more) => { const near = shown.filter((q) => x > q.l - more && x < q.r + more && y > q.t - more && y < q.b + more).map((q) => ({ q, d: Math.hypot(Math.max(q.l - x, 0, x - q.r), Math.max(q.t - y, 0, y - q.b)) + (q.dot ? 0 : 0.5) })).sort((a, b) => a.d - b.d)[0]; return near?.q.n ?? null; };
  function pick(n) { picked = n; if (n) box.dataset.touched = ""; onPick?.(n && { ...n, word: WORD[n.k], km: apart(LAB, n) }); draw(); }
  const wheel = (e) => { if (!e.ctrlKey || other(e)) return; e.preventDefault(); const [x, y] = spot(e), g = ground(x, y); flight?.done(); flight = null; v.alt = clamp(v.alt * Math.exp(clamp(e.deltaY, -120, 120) * 0.006), LOW, HIGH); aim(); if (g) hold(g, x, y); changed(); rest(); };
  const twice = (e) => { if (!other(e)) zoom(0.45, ...spot(e)); };
  const keys = (e) => {
    if (e.target !== box || e.ctrlKey || e.metaKey || e.altKey) return; const a = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (a) { const g = ground(W / 2 - a[0] * W * 0.18, H / 2 - a[1] * H * 0.18); if (g) fly({ lat: g.lat, lon: g.lon }, { ms: 260, soft: true }); }
    else if (e.key === "+" || e.key === "=") zoom(0.6); else if (e.key === "-" || e.key === "_") zoom(1 / 0.6); else if (e.key === "Escape" && picked) pick(null); else return;
    e.preventDefault();
  };
  const events = [["pointerdown", press], ["pointermove", drag], ["pointerup", lift], ["pointercancel", lift], ["dblclick", twice], ["keydown", keys]]; for (const [t, f] of events) box.addEventListener(t, f);
  box.addEventListener("pointerleave", () => { if (hover) { hover = null; box.removeAttribute("data-hit"); draw(); } }); box.addEventListener("wheel", wheel, { passive: false });

  // the colours change with the site
  let until = 0; const fade = () => { draw(); if (performance.now() < until) requestAnimationFrame(fade); };
  document.addEventListener("sky", () => { const idle = performance.now() > until; until = performance.now() + 620; if (idle) fade(); });

  // ---------------------------------------------------------------- the scene comes, or does not
  stage?.go({ hand: "off" }, { ms: 0 }).then(() => !dead && measure());    // the hand is ours
  stage?.on("live", () => { live = true; sent = ""; measure(); setTimeout(() => { plainTo = 0; run(); }, moved ? 950 : 0); scene(); draw(); });
  stage?.ready.then((s) => { if (!s) { no3d = true; box.dataset.flat = ""; if (moved) changed(); } });
  need(); if (low) changed();                 // not the view of the still picture: our own map stands in until the scene is there

  return {
    fly, height, zoom, pick, project, draw, load, get view() { return v; }, get picked() { return picked; }, perKm, see: (n) => see(n.u ?? unit(n.lat, n.lon)),
    get at() { return ORDER.find((k) => same(STOPS[k])) ?? ""; }, set(to) { Object.assign(v, to); changed(); rest(); },
    dispose() { dead = true; cancelAnimationFrame(raf); sized.disconnect(); for (const [t, f] of events) box.removeEventListener(t, f); sheet.remove(); },
  };
}
