// The live scene of a page: Earth, Moon, satellites and a drone behind the text (space.js, craft.js), turned by hand (controls.js).
//
//   import { stage } from "../scene/stage.js";
//   const s = stage(document.querySelector(".opening"), "home");    // the same element gives the same stage; site.js starts every .opening[data-scene]
//   s.go("onboard-ai", { ms: 900 })      a camera move to a named view of scenes.json; it may be called before the scene is there
//   s.go({ optical: { bay: 1 } })        only what is given changes; also { sun: { date } }, { sun: { az, el } }, { cam: { alt } } ...
//   s.scrub([{ at: 0, state: "home" }, { at: 1, state: "contact" }], progress)      a move led by scrolling or by a slider
//   s.project(lat, lon) s.anchor("optical.bay")   -> { x, y, visible } in pixels of the picture, for overlays; ask again on every "frame"
//   s.on("frame" | "part" | "craft" | "ground" | "go" | "live" | "hold" | "wait", fn)      returns a function that ends it
//        part: { name } tapped, craft: { name: "optical" | "sar" } tapped (without a listener its door or antenna moves), ground: { lat, lon }, hold: a hand took it,
//        wait: the maps of "moon" or "earth" are on their way, null: they are here
//   s.place("sar") s.place("f1")   -> where the middle of a satellite, of the drone ("uav") or of one of the fleet is, { x, y, ppm (pixels a metre), on }
//   s.explore("optical")   s.live   s.ready (promise)   s.name   s.state (as it is now)   s.dispose()
//
// All measures of a view are in half heights of its frame, 0,0 = middle. `frame` is the shape (width / height) the view was
// composed for; the stage shows it like object-fit: cover. The still picture is a frame of the same view, rendered with a script that is
// not part of this repository, so the live scene lies exactly on it: a view that changes needs new stills in assets/img/still/. Up to 900 px, and on .stage[data-frame="narrow"], the "narrow" version
// of a view is used; from 901 to 1250 px, where the stage is less wide for its height, its "mid" version, if it has one.
// `fleet` of a view: more of them, [{ id, as: "optical" | "sar" | "cube" | "uav" | "plane" | "balloon", x, y, dist }]. They fly in the attitude that the view gives to `as`; a list replaces the list it inherits.
// The models are in true metres: things at the same `dist` are shown at one scale. The CubeSat, the drone, the aircraft and the balloon are made only on the home page.
// `reach` of a satellite: how far it goes to the right of its middle; it is moved in as far as the window needs it.
// Without WebGL2, with data saver on, or while loading, go() changes the still picture instead.

import { attachControls, composeCam, composeCraft, rebase, still as noHand } from "./controls.js";

const here = (p) => new URL(p, import.meta.url).href, version = new URL(import.meta.url).search;
const NARROW = matchMedia("(max-width: 900px)"), MID = matchMedia("(min-width: 901px) and (max-width: 1250px)"), QUIET = matchMedia("(prefers-reduced-motion: reduce)");
const still = () => QUIET.matches || document.documentElement.dataset.motion === "off";      // the visitor wants no motion of its own accord (_includes/motion-switch.html)
const D = Math.PI / 180, clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t, wrap = (d) => ((d % 360) + 540) % 360 - 180;
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2);
const dip = (alt, r) => Math.acos(r / (r + alt)) / D;
// under 0.4 the engine leaves only the thickest clouds, in full white: on the mountains of Taiwan they look like snow. So they go out below that, and 0.15 is a clear sky
const clear = (c) => (c >= 0.4 ? c : 0.4 * clamp((c - 0.15) / 0.25));

const KEYS = ["optical", "sar", "uav", "cube", "plane", "balloon"], each = (f) => Object.fromEntries(KEYS.map((k) => [k, f(k)])), NOHAND = { y: 0, p: 0, zoom: 0 };
let views;
export const scenes = () => (views ??= fetch(here("./scenes.json") + version).then((r) => r.json()));

// ---------------------------------------------------------------- a view, complete and in numbers
const EMPTY = {
  body: "earth", cam: { lat: 23.7, lon: 121, alt: 700, heading: 0, tilt: 0, roll: 0 }, fov: 28, sx: 0, sy: 0, sun: { az: 140, el: 45 }, exposure: 1,
  clouds: 1, cloudDrift: 0, lights: 1, stars: 1, starFade: 80, moonlight: 1, glint: 1, airglow: 1, moon: { on: false, az: 0, el: 20, size: 1 }, drape: [],
  optical: { on: false, x: 0, y: 0, dist: 16, yaw: 28, pitch: 4, roll: 0, bay: 0, wings: 1, bayLight: 1, reach: -9 }, sar: { on: false, x: 0, y: 0, dist: 46, yaw: 34, pitch: 6, roll: 0, deploy: 1, reach: -9 },
  uav: { on: false, x: 0, y: 0, dist: 6, yaw: 0, pitch: 0, roll: 0, reach: -9 }, ...Object.fromEntries(["cube", "plane", "balloon"].map((k) => [k, { on: false, x: 0, y: 0, dist: 40, yaw: 30, pitch: 4, roll: 0, reach: -9 }])), fleet: [],
  frame: 2.4, hand: "limb", limits: {}, life: null, overland: false,
};
function merge(a, b) {
  for (const k in b) {
    if (k === "narrow" || k === "mid" || k === "light" || k === "like" || k === "next") continue;
    const v = b[k];
    if (k === "sun") a.sun = v.date !== undefined ? { date: +v.date } : { ...(a.sun?.date === undefined && a.sun), ...v };
    else if (v && typeof v === "object" && !Array.isArray(v)) { a[k] = merge({ ...a[k] }, v); if (k === "cam" && v.tilt !== undefined) delete a[k].low; } else a[k] = v;
  }
  return a;
}
// the Sun over a place at a time (low precision, about a hundredth of a degree)
function sunOver(ms, lat, lon) {
  const n = ms / 864e5 + 2440587.5 - 2451545, g = (357.528 + 0.9856003 * n) * D, L = 280.46 + 0.9856474 * n, l = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D, e = 23.439 * D;
  const dec = Math.asin(Math.sin(e) * Math.sin(l)), h = (280.4606 + 360.98564736629 * n + lon) * D - Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), p = lat * D;
  return { az: (Math.atan2(-Math.cos(dec) * Math.sin(h), Math.sin(dec) * Math.cos(p) - Math.cos(dec) * Math.cos(h) * Math.sin(p)) / D + 360) % 360, el: Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(h)) / D };
}
function resolve(all, list, shape, light) {
  let s = structuredClone(EMPTY);
  const add = (v) => { if (typeof v === "string") { let x = all[v]; if (!x) { console.warn("stage: no view called", v); x = all.research; } if (x.like) add(x.like); v = x; } s = merge(s, v); if (shape && v[shape]) s = merge(s, v[shape]); if (light && v.light) { s = merge(s, v.light); if (shape && v.light[shape]) s = merge(s, v.light[shape]); } };
  for (const v of list) add(v);
  // `low`: how many degrees the horizon lies under the middle of the picture, instead of the tilt
  const c = s.cam; if (c.low !== undefined) { c.tilt = 90 - dip(c.alt, s.body === "moon" ? 1737.4 : 6371) + c.low; delete c.low; }
  if (s.sun.date !== undefined) s.sun = sunOver(s.sun.date, c.lat, c.lon);
  return s;
}
const NUM = ["fov", "sx", "sy", "exposure", "clouds", "cloudDrift", "lights", "stars", "starFade", "moonlight", "glint", "airglow"], CRAFT = ["x", "y", "dist", "yaw", "pitch", "roll", "bay", "wings", "bayLight", "deploy", "reach"];
/** a move from a to b: gives a function of 0..1 that fills `out`; f = space.frame() at its start */
function between(a, b, out, f) {
  const far = Math.hypot(b.cam.lat - a.cam.lat, wrap(b.cam.lon - a.cam.lon)), hop = a.body === b.body ? Math.min(0.9, far / 60) : 0;
  // a satellite that is only in one of the two views comes from above, or leaves that way
  const both = {};
  for (const k of KEYS) { const p = a[k], q = b[k], up = (s) => ({ ...s, on: true, y: s.y + (k === "uav" ? -2 : 2.2), x: s.x * 1.15, dist: s.dist * 1.25 }); both[k] = p.on && q.on ? [f && p.yawRef !== q.yawRef ? rebase(p, q.yawRef, f) : p, q] : q.on ? [up(q), q] : p.on ? [p, up(p)] : null; if (both[k]) out[k].yawRef = both[k][1].yawRef; }
  const high = (s) => ({ ...s, y: s.y + 2.2, x: s.x * 1.15 }), fleet = [...new Set([...a.fleet, ...b.fleet].map((s) => s.id))].map((id) => { const p = a.fleet.find((s) => s.id === id), q = b.fleet.find((s) => s.id === id); return [p || high(q), q || high(p)]; });
  const ids = [...new Set([...a.drape, ...b.drape].map((d) => d.id))].map((id) => [a.drape.find((d) => d.id === id), b.drape.find((d) => d.id === id)]);
  return (t) => {
    if (t >= 1) { Object.assign(out, structuredClone(b)); return out; }
    const c = out.cam, p = a.cam, q = b.cam;
    out.body = a.body; out.frame = b.frame; out.hand = b.hand; out.limits = b.limits; out.life = b.life;
    c.lat = lerp(p.lat, q.lat, t); c.lon = p.lon + wrap(q.lon - p.lon) * t; c.alt = Math.exp(lerp(Math.log(p.alt), Math.log(q.alt), t) + hop * Math.sin(Math.PI * t)); c.heading = p.heading + wrap(q.heading - p.heading) * t; c.tilt = lerp(p.tilt, q.tilt, t); c.roll = lerp(p.roll, q.roll, t);
    for (const k of NUM) out[k] = lerp(a[k], b[k], t);
    out.exposure = Math.exp(lerp(Math.log(a.exposure), Math.log(b.exposure), t));
    out.sun = { az: a.sun.az + wrap(b.sun.az - a.sun.az) * t, el: lerp(a.sun.el, b.sun.el, t) };
    out.moon = a.moon.on && b.moon.on ? { on: true, az: a.moon.az + wrap(b.moon.az - a.moon.az) * t, el: lerp(a.moon.el, b.moon.el, t), size: lerp(a.moon.size, b.moon.size, t) } : t < 0.5 ? a.moon : b.moon;
    for (const k in both) { const w = both[k]; if (!w) { out[k].on = false; const m = a[k], n = b[k]; out[k].yaw = m.yaw + wrap(n.yaw - m.yaw) * t; out[k].pitch = lerp(m.pitch, n.pitch, t); out[k].roll = lerp(m.roll, n.roll, t); continue; } out[k].on = true; for (const n of CRAFT) if (w[0][n] !== undefined) out[k][n] = n === "yaw" ? w[0].yaw + wrap(w[1].yaw - w[0].yaw) * t : n === "dist" ? Math.exp(lerp(Math.log(w[0].dist), Math.log(w[1].dist), t)) : lerp(w[0][n], w[1][n], t); }
    out.fleet = fleet.map(([p, q]) => ({ ...q, x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t), dist: Math.exp(lerp(Math.log(p.dist), Math.log(q.dist), t)), reach: lerp(p.reach ?? -9, q.reach ?? -9, t) }));
    out.drape = ids.map(([m, n]) => ({ ...(n || m), opacity: lerp(m ? m.opacity ?? 1 : 0, n ? n.opacity ?? 1 : 0, clamp(n && !m ? t * 2 - 1 : t * (m && !n ? 2 : 1))), ...(m && n && { from: lerp(m.from ?? 0, n.from ?? 0, t), to: lerp(m.to ?? 1, n.to ?? 1, t) }) }));
    return out;
  };
}

// ---------------------------------------------------------------- the stage
const known = new WeakMap(), all = new Set();
export const first = () => [...all][0];

/** Is a real graphics chip there? Asked once, just before the first scene is made. */
let able;
export function canRender() {
  if (able !== undefined) return able;
  try { if (sessionStorage.getItem("gl")) return (able = true); } catch { /* private window */ }      // the head has asked already (_includes/head-script.html)
  try { const g = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true }); able = !!g; g?.getExtension("WEBGL_lose_context")?.loseContext(); } catch { able = false; }
  if (!able) document.documentElement.dataset.no3d = "";
  return able;
}
const phone = () => matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 900;
const idle = (ms) => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: ms }) : setTimeout(r, 200)));
const pageLoaded = () => (document.readyState === "complete" ? Promise.resolve() : new Promise((r) => addEventListener("load", r, { once: true })));

export function stage(host, name, opts = {}) {
  if (known.has(host)) { const s = known.get(host); if (name && name !== s.name) s.go(name); return s; }
  const box = host.matches(".stage") ? host : host.querySelector(".stage"), live = box?.querySelector(".stage-live") || box?.appendChild(Object.assign(document.createElement("div"), { className: "stage-live" }));
  if (!box) throw new Error("stage: no .stage in here");
  const ear = {}, tell = (t, v) => ear[t]?.forEach((f) => { try { f(v); } catch (e) { console.error("stage", t, e); } });
  const cur = structuredClone(EMPTY), view = { cam: cur.cam, sun: cur.sun, items: each((k) => cur[k]) }, cam = {}, out = each(() => ({}));
  let flock = [], rotor = 0;
  let data = null, list = [name || host.dataset.scene || "home"], target = null, tween = null, day = 0, dayTo = 0;
  let space = null, craft = null, ctl = null, canvases = null, making = null, isLive = false, dead = false, area = box, exploring = null, pilot = null;
  let seen = false, raf = 0, last = 0, idleFrames = 0, W = 0, H = 0, sizes = 0, ratio = 1, level = 0, slow = 0, unsized = true, tinted = "", swaps = 0, veil = null;
  const frame = { cx: 0, cy: 0, h: 1 }, room = { top: 0, to: 0, most: Infinity };      // room: see api.room; top glides to `to`

  // ---- alive: while the scene is in view and no hand is on it, the ground goes by, a globe turns and the satellites sway. These are small offsets that are added
  // when the picture is composed, so the views, the moves and the hand know nothing of them. `life` of a view (scenes.json):
  //   go    degrees of flight along the heading, to and fro      turn   degrees of looking to the side, to and fro      every   seconds for both
  //   spin  degrees a second, a globe that turns to the east     sat    how much the satellites sway, 1 as on Home
  const none = () => ({ yaw: 0, pitch: 0, roll: 0, x: 0, y: 0 }), life = { lat: 0, lon: 0, heading: 0, spin: 0, ...each(none) };
  let age = 0, pace = 0, rest = 0, held = 0, stirred = 0, calm = false, hush = false, odd = false;
  const REST = 240000;                                                      // four minutes without a visitor: it comes to rest, for the battery
  const wave = (seconds) => Math.sin((age / seconds) * 2 * Math.PI), swell = (seconds) => (1 - Math.cos((age / seconds) * 2 * Math.PI)) / 2;      // to both sides of the start; to one side and back
  function breathe(dt) {
    const L = cur.life, c = cur.cam, h = c.heading * D, T = L.every || 70, go = (L.go || 0) * wave(T), k = L.sat ?? 1, o = life.optical, r = life.sar, u = life.uav, q = life.cube;
    life.spin -= (L.spin || 0) * dt; life.lat = Math.cos(h) * go; life.lon = (Math.sin(h) * go) / Math.max(0.2, Math.cos(c.lat * D)) + life.spin; life.heading = (L.turn || 0) * wave(T * 1.37);
    // they turn their wings away from the words, never towards them
    o.yaw = 26 * k * swell(26); o.pitch = 2.5 * k * wave(19); o.x = 0.008 * k * wave(29); o.y = 0.018 * k * wave(13);
    r.yaw = 18 * k * swell(34); r.pitch = 2 * k * wave(21); r.x = 0.014 * k * wave(37); r.y = 0.014 * k * wave(16);
    u.yaw = 7 * wave(31); u.pitch = 1.6 * wave(7); u.x = 0.02 * wave(17); u.y = 0.016 * wave(9); q.yaw = 20 * k * swell(22); q.pitch = 3 * k * wave(15); life.plane.roll = 3 * wave(11); life.plane.yaw = 4 * wave(23); life.balloon.yaw = 9 * wave(40);
  }
  function settle(keep) { // another view: the move begins from what one sees
    if (keep) { cur.cam.lat += life.lat; cur.cam.lon += life.lon; cur.cam.heading += life.heading; for (const n of KEYS) for (const k in life[n]) cur[n][k] += life[n][k]; }
    life.lat = life.lon = life.heading = life.spin = age = pace = 0; Object.assign(life, each(none));
  }
  let readyDone; const ready = new Promise((r) => (readyDone = r));
  const shape = () => (box.dataset.frame ? box.dataset.frame : NARROW.matches ? "narrow" : MID.matches ? "mid" : ""), dark = () => exploring || document.documentElement.dataset.dark === "true";

  // ---- the still picture
  let stills = 0;                                                // only the picture that was asked for last comes: on a slow line several may be on their way
  function showStill() {
    const view = [...list].reverse().find((x) => typeof x === "string"), old = [...box.querySelectorAll(":scope > .still")].at(-1); if (!view || !data[view] || !old) return; const mine = ++stills; if (old.dataset.scene === view) return;
    const next = old.cloneNode(true); next.dataset.scene = view; next.dataset.new = "";
    const swap = (s) => s?.replace(/([^/]+?)-(dark|light)(-[pm])?\.webp/g, (_, a, b, c = "") => `${view}-${b}${c}.webp`);
    next.querySelectorAll("source[data-mid]").forEach((x) => x.remove());
    next.querySelectorAll("img, source").forEach((x) => { if (x.src) x.src = swap(x.getAttribute("src")); if (x.srcset) x.srcset = swap(x.getAttribute("srcset")); });
    next.querySelectorAll(dark() ? ".still-dark" : ".still-light").forEach((x) => { x.loading = "eager"; });      // the other version is not fetched
    if (data[view].mid) next.querySelectorAll("picture").forEach((p) => p.prepend(Object.assign(document.createElement("source"), { media: MID.media, srcset: p.querySelector("img").getAttribute("src").replace(".webp", "-m.webp") })));
    next.querySelectorAll("source").forEach((x) => { if (x.media === MID.media) x.dataset.mid = ""; });
    const pic = [...next.querySelectorAll("img")].find((i) => i.classList.contains(dark() ? "still-dark" : "still-light"));
    const put = () => { if (mine !== stills) return; const before = [...box.querySelectorAll(":scope > .still")]; before.at(-1).after(next); requestAnimationFrame(() => requestAnimationFrame(() => delete next.dataset.new)); setTimeout(() => before.forEach((e) => e.remove()), 900); };
    if (pic?.decode) pic.decode().then(put, () => {}); else put();
  }

  // ---- composition: the view, the hand on it, and the place of its frame on the canvas -> space.js and craft.js
  const DRAPE = here("../../sentinel/");
  let drapes = "", drapeList = [], warming = [], kept = false;
  // the pictures that a view of this page will lay on the ground are fetched beforehand, and drawn once without being seen
  async function warm(names) {
    if (!names || pilot || warm.done || navigator.connection?.saveData) return; warm.done = true; await new Promise((r) => setTimeout(r, 2500)); await idle(3000); if (dead || exploring) return;
    warming = names.flatMap((n) => resolve(data, [n], false, false).drape).map((d) => ({ ...d, opacity: 0.002 })); compose(); wake();
    let left = warming.length + 1; const seen = () => { wake(); if (--left) return; canvases?.[0].removeEventListener("space:changed", seen); if (!kept) { warming = []; compose(); } }; canvases[0].addEventListener("space:changed", seen);
  }
  function compose() {
    if (!space || !W) return;
    composeCam(cur.cam, ctl ? ctl.state : noHand(), cam); cam.lat = clamp(cam.lat + life.lat, -86, 86); cam.lon += life.lon; cam.heading += life.heading;
    const k = frame.h / H, w = frame.h / W, ox = (2 * frame.cx) / W - 1, oy = 1 - (2 * frame.cy) / H, key = cur.drape.length ? JSON.stringify(cur.drape) : "";
    if (key + warming.length !== drapes) { drapes = key + warming.length; drapeList = (cur.drape.length ? cur.drape : warming).map((d) => ({ ...d, url: new URL(d.url, DRAPE).href })); }
    space.set({
      body: cur.body, cam, fov: (2 * Math.atan(Math.tan((cur.fov * D) / 2) / k)) / D, sx: ox + cur.sx * w, sy: oy + cur.sy * k, sun: ctl?.state.sun || cur.sun, day, exposure: cur.exposure, clouds: clear(cur.clouds), cloudDrift: cur.cloudDrift,
      lights: cur.lights, stars: cur.stars, starFade: exploring ? 0 : cur.starFade, moonlight: cur.moonlight, glint: cur.glint, airglow: cur.airglow, moonInSky: cur.moon, drape: drapeList,
    });
    if (!craft) return;
    const any = needsCraft(cur); canvases[1].style.visibility = any ? "" : "hidden"; if (!any) return;
    const f = space.frame(); for (const n of KEYS) { const i = composeCraft(cur[n], ctl?.state[n] || NOHAND, f, out[n]); i.yawRef = cur[n].yawRef || "orbit"; const m = life[n]; i.yaw += m.yaw; i.pitch += m.pitch; if (m.roll) i.roll = (i.roll || 0) + m.roll; i.x = ox + (Math.min(cur[n].x, W / frame.h - cur[n].reach) + m.x) * w; i.y = oy + (cur[n].y + m.y) * k; }
    out.uav.spin = out.plane.spin = rotor;
    // the others of the constellation: each sways a little in its own time, all in the attitude of their kind
    flock = cur.fleet.map((s, i) => ({ ...out[s.as], id: s.id, as: s.as, dist: s.dist, x: ox + (Math.min(s.x, W / frame.h - (s.reach ?? -9)) + (pace > 0 ? 0.01 * wave(33 + 5 * i) : 0)) * w, y: oy + (s.y + (pace > 0 ? 0.012 * wave(17 + 4 * i) : 0)) * k }));
    craft.set({ ...f, exposure: Math.min(f.exposure, 1.45), items: out, fleet: flock });
    if (f.filter !== tinted) canvases[1].style.filter = tinted = f.filter;       // by day their blacks belong to the pale world
  }
  /** where a view of this shape lies in a box of w x h: it fills it like object-fit: cover, in the middle of the room that there is */
  function fit(shape, w = W, h = H) { const high = h - room.top, least = w / shape; return { cx: w / 2, cy: room.top + high / 2, h: clamp(high, least, least * room.most) }; }
  function cover() { Object.assign(frame, fit(cur.frame)); }
  function resize() {
    if (!space) return;
    const w = area.clientWidth, h = area.clientHeight; if (!w || !h) return;
    const most = phone() ? 1.3e6 : exploring ? 3.8e6 : 3e6, dpr = opts.dpr || Math.min(devicePixelRatio, Math.sqrt(most / (w * h))) * [1, 0.82, 0.66][level];
    W = w; H = h; ratio = dpr; space.resize(w, h, dpr); craft?.resize(w, h, dpr); unsized = false;
    if (exploring) exploring.fit(); else if (!pilot) cover();
    compose(); wake();
  }

  // ---- moving
  function setTo(s) { tween = null; Object.assign(cur, structuredClone(s)); view.cam = cur.cam; view.sun = cur.sun; for (const n of KEYS) view.items[n] = cur[n]; }
  const sync = () => { view.cam = cur.cam; view.sun = cur.sun; for (const n of KEYS) view.items[n] = cur[n]; };
  // keep: only a part of the view changes, so what the hand has done stays. same: the same view in another light, or a part of it: it goes on living as it was
  function move(next, ms, ease, keep = false, same = keep) {
    ease ??= tween && keep ? (t) => 1 - (1 - t) ** 3 : inOut;               // one small change after the other, as from a slider: no new start each time
    tween?.done(); tween = null; target = next; const mine = ++swaps;
    if (!exploring) ctl?.mode(next.hand, next.limits);
    if (!ms || !isLive || QUIET.matches) { setTo(next); if (ctl && !keep) ctl.state = null; if (space && !exploring) cover(); compose(); wake(); return Promise.resolve(); }
    if (!same) settle(true);
    if (cur.body !== next.body) return swap(next, mine);
    return new Promise((done) => { tween = { run: between(structuredClone(cur), next, cur, space.frame()), t: 0, ms, ease, done, same, hand: ctl && !keep ? structuredClone(ctl.state) : null, from: frame.h }; wake(); });
  }
  // From the Earth to the Moon and back: two pictures, not a flight. The old one stays, alive, until the maps of the other are here; then it fades away over it
  async function swap(next, mine) {
    tell("wait", next.body);
    const old = () => mine !== swaps || dead;
    try { await space.preload(next.body); if (needsCraft(next)) await craftWanted(); } catch (e) { if (!old()) tell("wait", null); return void console.warn("stage:", e.message); }
    if (old()) return;
    const [a, b] = canvases, c = document.createElement("canvas"), x = c.getContext("2d"); c.width = a.width; c.height = a.height; space.render(true); x.drawImage(a, 0, 0);
    if (craft && needsCraft(cur)) { craft.render(true); x.filter = tinted || "none"; x.drawImage(b, 0, 0, c.width, c.height); }
    veil?.remove(); veil = c; live.append(c);
    setTo(next); if (ctl) ctl.state = null; if (!exploring) cover(); compose(); wake();
    const t0 = performance.now(); while (space.shown !== next.body && performance.now() - t0 < 8000 && !old()) await new Promise((r) => setTimeout(r, 30));
    if (!old()) tell("wait", null);
    c.dataset.off = ""; await new Promise((r) => setTimeout(r, 650)); c.remove(); if (veil === c) veil = null;
  }
  function release(hand, t) { // the hand lets go while the camera moves
    const h = ctl?.state; if (!h) return; const k = 1 - t;
    for (const n of ["lat", "lon", "heading", "tilt", "zoom"]) h[n] = hand[n] * k; for (const c of ["optical", "sar"]) for (const n in h[c]) h[c][n] = hand[c][n] * k;
    h.sun = hand.sun && t < 1 ? { az: hand.sun.az + wrap(cur.sun.az - hand.sun.az) * t, el: lerp(hand.sun.el, cur.sun.el, t) } : null;
  }
  async function go(to, { ms = 900, ease } = {}) {
    list = typeof to === "string" ? [to] : [...list, to]; if (list.length > 24) list = [list[0], list.slice(1).reduce((a, b) => merge(a, b), { sun: {} })];
    if (typeof to === "string") { host.dataset.at = to; tell("go", to); }
    data ??= await scenes(); if (dead) return;
    const next = resolve(data, list, shape(), !dark());
    host.toggleAttribute("data-overland", !!next.overland); if (!isLive) showStill(); if (needsCraft(next)) craftWanted();
    return move(next, ms, ease, typeof to !== "string");
  }
  const refresh = (ms = 0) => { if (data && !dead && !exploring) { const n = resolve(data, list, shape(), !dark()); return move(n, ms, undefined, false, true); } };
  function scrub(steps, p) {
    if (!data) return void scenes().then((d) => { data ??= d; scrub(steps, p); });
    let i = 0; while (i < steps.length - 2 && p > steps[i + 1].at) i++;
    const a = steps[i], b = steps[Math.min(i + 1, steps.length - 1)], st = (x) => resolve(data, [x.state].flat(), shape(), !dark()), t = clamp((p - a.at) / (b.at - a.at || 1));
    const A = st(a), B = st(b); if (needsCraft(A) || needsCraft(B)) craftWanted();
    tween?.done(); tween = null; list = [(t < 0.5 ? a : b).state].flat(); target = t < 0.5 ? A : B;
    between(A, B, cur)(inOut(t)); sync(); ctl?.mode(target.hand, target.limits); if (space) cover(); compose(); wake();
  }

  // ---- a change of the appearance. Dark letters on a sky that is still dark cannot be read, so the whole page waits for the sky: its colours turn
  // in the moment in which the sky does (_stage.scss, [data-turning]), and there is never a light ground beside a dark picture
  const TURN = 800;
  let turned = 0;
  function turn() {
    const root = document.documentElement; clearTimeout(turned);
    if (!isLive || !seen || QUIET.matches) return;
    root.dataset.turning = ""; turned = setTimeout(() => delete root.dataset.turning, TURN);
  }

  // ---- the clock. It stops by itself when nothing moves, off screen and in a hidden tab
  const wake = () => { idleFrames = -1; if (!raf && !dead && space && !pilot) { last = 0; raf = requestAnimationFrame(tick); } };
  function tick(now) {
    raf = -1;                                                               // inside a frame: wake() must not ask for a second one
    if (dead || !space || pilot || document.hidden || (!seen && !exploring)) { raf = 0; return; }
    const dt = last ? Math.min(50, now - last) : 16, gap = last ? now - last : 0; last = now;
    if (unsized) resize();
    let busy = false, alive = false;
    // the view glides after the part of the box that is seen: the page is scrolled a picture ahead of us, and a view tied to it would tremble
    const glides = room.top !== room.to && !exploring; if (glides) { const d = room.to - room.top; room.top = Math.abs(d) < 0.4 ? room.to : room.top + d * (1 - Math.exp(-dt / 170)); cover(); }
    if (tween) {
      const w = tween; busy = true; w.t = Math.min(w.ms, w.t + dt); const e = w.ease(w.t / w.ms); w.run(e); sync(); if (w.hand) release(w.hand, e);
      if (!exploring) { cover(); frame.h = lerp(w.from, frame.h, e); }
      if (w.t >= w.ms) { tween = null; w.done(); }
    }
    if (day !== dayTo) { const d = dt / (QUIET.matches ? 1 : TURN); day = dayTo > day ? Math.min(dayTo, day + d) : Math.max(dayTo, day - d); busy = true; }
    if (ctl?.tick(dt)) busy = true;
    exploring?.tick(dt);
    // alive: thirty pictures a second are enough for so slow a motion. The engine is asked in every frame all the same: it learns the rhythm of the display from that
    if (ctl?.holding || busy) held = now;
    const free = isLive && cur.life && !exploring && opts.auto !== false && !opts.still && !still() && !hush && (!tween || tween.same) && !ctl?.holding && now - held > (tween ? -1 : 900) && now - stirred < REST;
    if (isLive && cur.life && (free || pace > 0.003)) {
      pace += ((free ? 1 : 0) - pace) * (1 - Math.exp(-dt / (free ? 1500 : 260))); rest += dt; odd = !odd;
      if (busy || !odd) { age += (rest / 1000) * pace; breathe((rest / 1000) * pace); rest = 0; space.calm = calm = !busy && !glides; compose(); }
      alive = true;
    } else { calm = false; if (space) space.calm = false; }
    if ((cur.uav.on || cur.fleet.some((x) => x.as === "uav" || x.as === "plane")) && !still() && !opts.still) rotor = (rotor + dt * 0.0031) % 1;      // it is drawn at the next picture; alone it asks for none
    if (busy || glides) compose();
    const drew = space.render(), drewCraft = craft && needsCraft(cur) ? craft.render() : false;
    if (drew || drewCraft) { idleFrames = 0; tell("frame", api); }
    // slow for a while: fewer pixels, less anti-aliasing
    if (gap > 0 && gap < 200 && (drew || drewCraft || calm) && isLive && opts.auto !== false) { slow = gap > 25 ? slow + 1 : Math.max(0, slow - 0.6); if (slow > 45 && level < 2) { level++; slow = 0; craft?.quality(level === 1 ? 2 : 1); resize(); } }
    // the slow life begins only 0.9 s after a move: the clock must not stop in between
    const about = isLive && cur.life && !exploring && opts.auto !== false && !opts.still && !still() && !hush && !ctl?.holding && now - held <= 1000;
    if (busy || glides || alive || about || drew || drewCraft || ++idleFrames < 40 || !isLive) raf = requestAnimationFrame(tick); else raf = 0;
  }

  // ---- making it, late
  const needsCraft = (s) => KEYS.some((k) => s[k].on) || s.fleet.length > 0;
  let craftJob = null;
  function craftWanted() {
    if (craftJob || !space) return craftJob;
    return (craftJob = import(here("../../craft/craft.js") + version).then((m) => m.createCraft(canvases[1], { base: here("../../craft/"), tier: opts.tier || (phone() ? "phone" : "auto"), items: host.closest(".telling") ? KEYS : KEYS.slice(0, 2), preserve: opts.preserve })).then((c) => {
      if (dead) return c.dispose(); craft = c; if (ctl) ctl.craft = c; if (W) c.resize(W, H, ratio); compose(); wake(); return c;
    }).catch((e) => { console.warn("stage: satellites", e.message); }));
  }
  async function make(now) {
    if (making) { if (now) hurry?.(); return making; }
    return (making = (async () => {
      data ??= await scenes(); if (!canRender()) throw new Error("webgl2");
      const { createSpace } = await import("./space.js"); if (dead) return;
      const a = document.createElement("canvas"), b = document.createElement("canvas"); a.setAttribute("aria-hidden", "true"); b.setAttribute("aria-hidden", "true"); live.append(a, b); canvases = [a, b];
      space = await createSpace(a, { base: here("../../space/"), tier: opts.tier || "auto", preserve: opts.preserve, auto: opts.auto, quality: opts.quality });
      space.fine = space.tier !== "phone" || !!exploring;           // on a page a phone shows the world maps so small that the 4k ones (0.85 MB) make no difference; Explore can go near
      if (!target) { target = resolve(data, list, shape(), !dark()); setTo(target); } else setTo(target);
      day = dayTo = dark() ? 0 : 1;
      for (const t of ["space:changed", "space:ready", "space:loaded"]) a.addEventListener(t, wake);
      a.addEventListener("space:lost", () => { isLive = false; delete box.dataset.live; exploring?.close(); }); a.addEventListener("space:restored", () => show());
      b.addEventListener("craft:lost", craftLost);
      hands(); resize(); wake();
      const loaded = new Promise((r) => a.addEventListener("space:loaded", r, { once: true }));
      await space.ready; wake(); while (pilot?.later && !craft && !dead) await new Promise((r) => setTimeout(r, 60)); if (needsCraft(target)) await craftWanted();
      // the still is as sharp as the finest maps, so the change waits for them (a few seconds at most, or a hand)
      await Promise.race([loaded, new Promise((r) => setTimeout(r, now ? 300 : 7000)), new Promise((r) => (hurry = r))]);
      if (cur.body === "moon" || cur.moon.on) await new Promise((r) => { const t0 = performance.now(), look = () => (space.render() || performance.now() - t0 > 6000 ? r() : setTimeout(look, 50)); look(); });
      show();
    })().catch((e) => { if (e.message !== "webgl2") console.warn("stage:", e.message); making = null; document.documentElement.dataset.no3d = ""; readyDone(null); }));
  }
  function craftLost() { // its canvas cannot be used again: a new one, and the still until then
    isLive = false; delete box.dataset.live; exploring?.close(); const c = canvases[1].cloneNode(); canvases[1].replaceWith(c); canvases[1] = c; craft = craftJob = null; if (ctl) ctl.craft = null;
    c.addEventListener("craft:lost", craftLost); setTimeout(() => craftWanted()?.then(show), 1200);
  }
  // a page without a satellite gives the second graphics context back after Explore
  function craftAway() {
    if (dead || exploring || tween || !craft || needsCraft(cur) || needsCraft(target)) return;
    const old = canvases[1], c = old.cloneNode(); craft.dispose(); old.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext(); old.replaceWith(c); canvases[1] = c; craft = craftJob = null; if (ctl) ctl.craft = null; c.addEventListener("craft:lost", craftLost);
  }
  let hurry = null;
  function show() { if (dead) return; compose(); space.render(true); craft?.render(true); isLive = true; box.dataset.live = ""; stirred = performance.now(); readyDone(api); tell("live", api); wake(); warm(data[api.name]?.next); }

  // ---- the hand
  const back = host.querySelector(".stage-reset");
  function hands() {
    ctl?.dispose();
    ctl = attachControls(host, {
      area: box, space, craft, mode: target?.hand || "limb", limits: target?.limits, view: () => view, reducedMotion: () => QUIET.matches, onChange: () => { compose(); wake(); }, onWake: wake,
      onGrab: (t) => { hurry?.(); if (tween) tween.hand = null; host.dataset.touched = ""; tell("hold", t); wake(); },
      onTap: tap, onReset: () => delete host.dataset.touched,
    });
    if (back) back.onclick = () => { const key = back.matches(":focus-visible"); ctl.reset(); delete host.dataset.touched; if (key) host.querySelector(".stage-explore")?.focus({ preventScroll: true }); };
  }
  const PARTS = { optical: ["telescope", "aperture", "wing", "radiator", "startracker", "laser", "antenna", "bay", "bay.fpga", "bay.memory"], sar: ["antenna", "wing", "bus", "radiator", "startracker"] };
  function parts(n) { return PARTS[n].map((p) => ({ name: `${n}.${p}`, ...craft.anchor(`${n}.${p}`) })); }
  function tap(x, y, what) {
    if (what === "optical" || what === "sar") {
      const near = parts(what).filter((p) => p.visible).map((p) => ({ ...p, d: Math.hypot(p.x - x, p.y - y) })).sort((a, b) => a.d - b.d)[0];
      if (near && near.d < 30) tell("part", { name: near.name, x: near.x, y: near.y }); tell("craft", { name: what, x, y });
      // a tap on a satellite works its door or its antenna, unless the page has its own idea
      if (!exploring && !ear.craft?.size) { const k = what === "optical" ? "bay" : "deploy"; go({ [what]: { [k]: target[what][k] > 0.5 ? 0 : 1 } }, { ms: k === "bay" ? 1500 : 3200 }); }
      return;
    }
    const g = space.unproject(x, y); if (g) tell("ground", { ...g, x, y });
  }

  // ---- when
  const look = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { wake(); start(); } }, { rootMargin: "80px" });
  look.observe(box);
  let started = false;
  async function start() {
    if (started || opts.manual) return; started = true;
    if (navigator.connection?.saveData && !opts.now) return;
    await pageLoaded(); if (document.startViewTransition && window.navigation?.activation && performance.now() < 1200) await new Promise((r) => setTimeout(r, 400));
    await idle(1500); while (pilot && !making && !dead) await new Promise((r) => setTimeout(r, 200));      // the opening flight says itself when it is time
    if (!seen) { started = false; return; } make();
  }
  const sized = new ResizeObserver(() => { clearTimeout(sizes); sizes = setTimeout(resize, 60); if (space && !exploring) { unsized = true; wake(); } });
  sized.observe(box);
  const onSky = () => { if (exploring) return; const to = dark() ? 0 : 1; if (to !== dayTo) { turn(); dayTo = to; } refresh(isLive ? TURN : 0); if (!isLive) day = dayTo; wake(); };
  const onShape = () => refresh(0), onShow = () => !document.hidden && wake();
  const onStir = () => { const now = performance.now(), slept = now - stirred > REST; stirred = now; if (slept) wake(); }, STIR = ["pointermove", "pointerdown", "scroll", "keydown"]; for (const t of STIR) addEventListener(t, onStir, { passive: true });
  document.addEventListener("sky", onSky); document.addEventListener("motion", wake); document.addEventListener("visibilitychange", onShow); for (const m of [NARROW, MID]) m.addEventListener("change", onShape);

  const api = {
    host, box, layer: live, go, scrub, parts, ready, make,
    get name() { return [...list].reverse().find((x) => typeof x === "string"); }, get live() { return isLive; }, get state() { return cur; }, get target() { return target; }, get hand() { return ctl; }, get space() { return space; }, get craft() { return craft; },
    project: (lat, lon, km) => (space && W ? space.project(lat, lon, km) : { x: 0, y: 0, visible: false }),
    unproject: (x, y) => (space && W ? space.unproject(x, y) : null),
    place(n) {
      const i = KEYS.includes(n) ? cur[n].on && out[n] : flock.find((s) => s.id === n); if (!i || !craft || !W || i.x === undefined) return { x: 0, y: 0, ppm: 0, on: false };
      return { x: (i.x * 0.5 + 0.5) * W, y: (0.5 - i.y * 0.5) * H, ppm: H / (2 * Math.tan((space.frame().fov * D) / 2) * i.dist), on: true };
    },
    anchor: (n) => (craft && cur[n.split(".")[0]]?.on ? craft.anchor(n) : { x: 0, y: 0, visible: false, facing: false }),
    on(t, f) { (ear[t] ??= new Set()).add(f); if (t === "live" && isLive) f(api); return () => ear[t].delete(f); },
    explore: (what) => openExplore(what, api),
    /** for explore.js: another box for the canvases and another ear for the hand */
    lend(x) { exploring = x; space.fine = space.tier !== "phone" || !!x; if (x) { ctl?.dispose(); area = x.area; ctl = x.controls(space, craft, () => view, () => { compose(); wake(); }, wake); } else { area = box; hands(); setTimeout(craftAway, 6000); } unsized = true; },
    /** for intro.js, the opening flight. pilot({ area, later }): later: the satellites are not made with the Earth, the pilot asks for them. The canvases are on another box, the clock stands, and every picture comes from fly(); pilot(null): the
        canvases are back in the page and the scene lives on from what one sees. fly(view, place, dt, alive): view = as in scenes.json but complete, day too;
        place = { cx, cy, h }, where its frame lies in the box, px; alive: the slow life of the scene has begun */
    pilot(x) {
      if (x) { tween?.done(); tween = null; swaps++; ctl?.stop?.(); if (ctl) ctl.state = null; settle(); pilot = x; area = x.area; unsized = true; return; }
      pilot = null; area = box; data && (target = resolve(data, list, shape(), !dark())); if (!space) return; setTo(target); day = dayTo = dark() ? 0 : 1; held = 0; stirred = performance.now(); space.calm = calm = false; resize(); space.render(true); craft?.render(true); warm(data[api.name]?.next); wake();
    },
    /** for the round of the themes (home.js): the pictures that the next view lays on the ground go on the chip now, unseen, while nothing moves; else the first pictures of the flight to it would wait for them */
    soon(name) { if (!data || !space || pilot || dead) return; kept = true; warming = resolve(data, [name || "home"], false, false).drape.map((d) => ({ ...d, opacity: 0.002 })); compose(); wake(); },
    /** the same for the Earth and the satellites */
    ease() { if (level < 2) { level++; craft?.quality(level === 1 ? 2 : 1); unsized = true; } },
    fly(v, place, dt, alive) {
      Object.assign(cur, v); sync(); Object.assign(frame, place); day = v.day; if (!space) return false; if (unsized) resize();
      if (alive) { pace += (1 - pace) * (1 - Math.exp(-dt / 1500)); age += (dt / 1000) * pace; breathe((dt / 1000) * pace); }
      compose(); const a = space.render(), b = craft && needsCraft(cur) && craft.render(); if (a || b) tell("frame", api); return a;
    },
    /** home.js, on a phone: the uppermost `top` px of the box are out of sight, the view stands in the rest; and it never gets higher than `most` times what its shape asks for in this width: in a high box
        there is more sky and more ground then, instead of satellites that are cut at the sides. now: at once, else it glides there */
    room(top, most = Infinity, now = false) {
      if (room.to === top && room.most === most && (!now || room.top === top)) return; now ||= !isLive || !seen || room.most !== most; room.to = top; room.most = most; if (now) room.top = top;
      if (space && W && !exploring && !pilot) { if (now) { cover(); compose(); } wake(); }
    }, fit,
    /** true: it holds its breath, as long as the page wants it */
    set hush(b) { if (hush !== !!b) { hush = !!b; wake(); } }, get hush() { return hush; },
    frame, view, compose, wake, resize, resolvePage: async () => { data ??= await scenes(); return resolve(data, list, shape(), document.documentElement.dataset.dark !== "true"); }, resolve: async (l) => { data ??= await scenes(); return resolve(data, [l].flat(), false, false); }, move, craftWanted: () => craftWanted(), setDay(d) { dayTo = d; wake(); },
    /** for the script that renders the stills: the view at rest */
    still(d) { host.removeAttribute("data-overland"); settle(); opts.still = true; day = dayTo = d; if (target) setTo(target); ctl.state = null; resize(); space.render(true); craft?.render(true); },
    dispose() { dead = true; cancelAnimationFrame(raf); look.disconnect(); sized.disconnect(); ctl?.dispose(); space?.dispose(); craft?.dispose(); canvases?.forEach((c) => c.remove()); delete box.dataset.live; known.delete(host); all.delete(api); document.removeEventListener("sky", onSky); document.removeEventListener("motion", wake); document.removeEventListener("visibilitychange", onShow); for (const m of [NARROW, MID]) m.removeEventListener("change", onShape); for (const t of STIR) removeEventListener(t, onStir); },
  };
  known.set(host, api); all.add(api);
  scenes().then((d) => { data ??= d; if (!target && !dead) { target = resolve(data, list, shape(), !dark()); setTo(target); const s = box.querySelector(":scope > .still"); if (s) s.dataset.scene ??= api.name; } });
  return api;
}

/** started by site.js for every opening with a scene */
export default (host) => stage(host, host.dataset.scene);

// ---- 「自由把玩 Explore」: any link to ?explore=... on the page, and the address itself
const openExplore = (what, s) => import("./explore.js").then((m) => m.explore(s, what));
document.addEventListener("click", (e) => {
  const a = e.target.closest?.('a[href*="explore="]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
  const u = new URL(a.href, location.href); if (u.pathname !== location.pathname) return;
  e.preventDefault(); openExplore(u.searchParams.get("explore"));
});
const wants = () => new URLSearchParams(location.search).get("explore");
addEventListener("popstate", () => { if (wants() && !document.querySelector("dialog.explore[open]")) openExplore(wants()); });      // Forward leads back into it
const asked = wants();
if (asked) (document.readyState === "complete" ? Promise.resolve() : new Promise((r) => addEventListener("load", r, { once: true }))).then(() => openExplore(asked));
