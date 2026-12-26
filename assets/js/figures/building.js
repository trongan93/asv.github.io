// The last stop on the way down to the lab: the Everlight Building in 3D (scene/city.js, the city that ShengWei0528 made for the opening flight).
// It starts as the picture of the map: both cameras look straight down through 28 degrees, so the houses rise out of the lines of the map. Then the camera comes
// down and stands before the building, and one can turn it.
//
//   const house = building(box, { onMove(metres), onHint() })     box: .house in _includes/contact/way.html
//   await house.load()     the city is there; false: this device cannot
//   await house.enter({ lat, lon, alt })   from this view of the map    house.leave()   back up to it    house.on    house.zoom(factor)
import { createCity, LAB } from "../scene/city.js";

const D = Math.PI / 180, KY = 111194.93, KX = KY * Math.cos(LAB.lat * D), root = document.documentElement, quiet = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), mix = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * x * (x * (x * 6 - 15) + 10); };
const still = () => quiet.matches || root.dataset.motion === "off";
// the view it comes to: heading and tilt in degrees, len: metres from the point looked at, up: height of that point, x and y: where it is from the lab. The side with the name of the building
const FRONT = { heading: 84, tilt: 78, len: 185, up: 31, x: -2, y: 1, fov: 38 }, NEAR = 120, FAR = 620, ROOF = 0.066;
const DOWN = 5600, UP = 1500, SWAY = 26, ROUND = 52;            // ms; degrees to each side, seconds there and back

export function building(box, { onMove, onHint } = {}) {
  const canvas = box.querySelector("canvas"), tag = box.querySelector(".house-name"), v = { ...FRONT }, want = { ...FRONT };
  let city = null, coming = null, on = false, raf = 0, last = 0, clock = 20, flight = null, idle = 0, seen = true, touched = false, lost = false;

  const day = () => (root.dataset.dark === "true" ? 0 : 1);
  function draw() {
    if (!city) return; const a = v.tilt * D, g = v.heading * D, r = v.len * Math.sin(a), up = v.up + v.len * Math.cos(a), d = day(), high = soft(300, 1500, up);
    city.set({ cam: { lat: LAB.lat + (v.y - r * Math.cos(g)) / KY, lon: LAB.lon + (v.x - r * Math.sin(g)) / KX, alt: up / 1000, heading: v.heading, tilt: v.tilt, roll: 0 }, fov: v.fov, sx: 0, sy: 0, day: d, sun: d ? { az: 214, el: 42 } : { az: 96, el: -40 }, exposure: 1.7, mist: 2.5, clouds: mix(1, 0.25, high), lights: 1 + 0.8 * high, time: clock });
    city.render(true); onMove?.(up);
    const p = city.project(LAB.lat, LAB.lon, ROOF), close = soft(900, 420, up) || 1 - soft(420, 900, up); tag.style.opacity = p.visible ? close.toFixed(2) : 0;
    const w = tag.offsetWidth / 2 + 8; tag.style.transform = `translate(${clamp(p.x, w, box.clientWidth - w).toFixed(1)}px, ${Math.max(p.y, 134).toFixed(1)}px)`;
  }
  const size = () => { if (!city || !box.clientWidth) return; city.resize(box.clientWidth, box.clientHeight, devicePixelRatio); if (!raf) draw(); };
  new ResizeObserver(size).observe(box);

  function frame(now) {
    raf = 0; if (!on || lost) return; const dt = Math.min(60, now - last || 16); last = now; if (!still()) clock += dt / 1000;
    if (flight) {
      const t = clamp((flight.t += dt) / flight.ms); flight.step(t); if (t === 1) { const f = flight; flight = null; idle = 0; f.done(); }
    } else {
      if (!touched && !still()) { idle += dt / 1000; want.heading = FRONT.heading + SWAY * Math.sin((idle / ROUND) * 2 * Math.PI); }
      const k = still() ? 1 : 1 - Math.exp(-dt / 130); for (const n of ["heading", "tilt", "len"]) v[n] = mix(v[n], want[n], k);
    }
    draw(); if (on && seen && !document.hidden && !(still() && !flight && Math.abs(v.heading - want.heading) + Math.abs(v.tilt - want.tilt) < 0.01)) run();
  }
  const run = () => { if (!raf && on) raf = requestAnimationFrame(frame); };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; last = 0; if (seen) run(); }).observe(box); document.addEventListener("visibilitychange", () => { last = 0; run(); });
  document.addEventListener("sky", run); new MutationObserver(run).observe(root, { attributes: true, attributeFilter: ["data-dark", "data-motion"] });

  const move = (ms, step) => new Promise((done) => { flight?.done(); flight = { t: 0, ms, step, done }; last = 0; run(); });
  /** the camera of the map, in our terms */
  const above = (m) => ({ heading: 0, tilt: 0, len: m.alt * 1000, up: 0, x: (m.lon - LAB.lon) * KX, y: (m.lat - LAB.lat) * KY, fov: 28 });
  const between = (a, b, t, late) => { const e = soft(0, 1, t), s = late ? soft(0.16, 1, t) : soft(0, 0.85, t); v.len = Math.exp(mix(Math.log(a.len), Math.log(b.len), e)); for (const n of ["x", "y"]) v[n] = mix(a[n], b[n], late ? soft(0, 0.7, t) : e); v.up = mix(a.up, b.up, e); v.fov = mix(a.fov, b.fov, e); v.tilt = mix(a.tilt, b.tilt, s); v.heading = mix(a.heading, b.heading, s); };

  // ---- the hand: a finger or the mouse turns the city about the building
  const hand = () => { touched = true; if (flight) { const f = flight; flight = null; Object.assign(want, { heading: v.heading, tilt: clamp(v.tilt, 25, 82), len: clamp(v.len, NEAR, FAR) }); v.x = FRONT.x; v.y = FRONT.y; v.up = FRONT.up; v.fov = FRONT.fov; f.done(); } onHint?.(); run(); };
  let from = null;
  box.addEventListener("pointerdown", (e) => { if (e.button > 0 || flight || !on) return; from = { x: e.clientX, y: e.clientY, h: want.heading, t: want.tilt, id: e.pointerId }; box.setPointerCapture(e.pointerId); box.dataset.holding = ""; });
  box.addEventListener("pointermove", (e) => { if (from?.id !== e.pointerId) return; const dx = e.clientX - from.x, dy = e.clientY - from.y; if (!touched && Math.hypot(dx, dy) < 4) return; hand(); want.heading = from.h - dx * 0.32; if (e.pointerType === "mouse") want.tilt = clamp(from.t + dy * 0.16, 25, 82); });
  for (const n of ["pointerup", "pointercancel"]) box.addEventListener(n, () => { from = null; delete box.dataset.holding; });
  const zoom = (k) => { if (flight) return; hand(); want.len = clamp(want.len * k, NEAR, FAR); };
  box.addEventListener("wheel", (e) => { if (!e.ctrlKey) return; e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.006)); }, { passive: false });
  box.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || flight) return; const a = { ArrowLeft: [15, 0], ArrowRight: [-15, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key];
    if (a) { hand(); want.heading += a[0]; want.tilt = clamp(want.tilt + a[1], 25, 82); } else if (e.key === "+" || e.key === "=") zoom(0.75); else if (e.key === "-" || e.key === "_") zoom(1 / 0.75); else return; e.preventDefault();
  });

  return {
    get on() { return on; }, get view() { return v; }, zoom,
    load: () => (coming ??= (async () => {
      try { city = await createCity(canvas, { tier: "auto" }); canvas.addEventListener("city:lost", () => { lost = true; box.dispatchEvent(new CustomEvent("house:lost")); }); size(); await city.ready; if (!city.stats.counts.ever) throw new Error("no model of the building"); return true; } catch (e) { console.warn("building:", e.message); city?.dispose(); city = null; return false; }
    })()),
    async enter(m) {
      box.hidden = false; on = true; touched = false; Object.assign(want, FRONT); size(); const a = above(m);
      if (still()) { Object.assign(v, FRONT); draw(); box.dataset.on = ""; return; }
      Object.assign(v, a); draw(); await new Promise((r) => setTimeout(r, 60)); box.dataset.on = "";
      await move(DOWN, (t) => between(a, FRONT, clamp((t - 0.07) / 0.93), true));
    },
    async leave(m) {
      if (!on) return; const a = { ...v }, b = above(m); a.heading = ((a.heading + 180) % 360 + 360) % 360 - 180;
      if (!still() && !lost) await move(UP, (t) => { between(a, b, t, false); if (t > 0.72) delete box.dataset.on; });
      delete box.dataset.on; await new Promise((r) => setTimeout(r, still() ? 0 : 320)); on = false; box.hidden = true;
    },
  };
}
