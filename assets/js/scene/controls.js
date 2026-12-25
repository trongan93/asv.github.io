// controls.js: turning the Earth, the Moon and the satellites by hand (AeroSat Vision Lab). Used by stage.js and explore.js.
//
// The hand never writes into the camera of the page. It keeps its own small state, `hand`, and compose() lays it over the
// camera the page has chosen. So a camera move of the page and a hand can be at work at the same time.
//   lat, lon, heading, tilt   degrees added to the camera      zoom   ln of the factor on the height
//   sun                       null, or { az, el } set by hand  optical, sar   { y, p, zoom }: turned about the upright, tipped, nearer
//
// With `view` (a function that returns the page's own state) and `onChange` the caller draws. Without them attachControls
// writes to `space` and `craft` itself and runs its own clock, which is enough for a test page.
const D = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const wrap = (d) => ((d % 360) + 540) % 360 - 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
// v turned about the unit axis k by a radians
const spin = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), x = cross(k, v), d = dot(k, v) * (1 - c); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };

export const still = () => ({ lat: 0, lon: 0, heading: 0, tilt: 0, zoom: 0, sun: null, optical: { y: 0, p: 0, zoom: 0 }, sar: { y: 0, p: 0, zoom: 0 } });

/** The page's camera with the hand on it. `out` is filled, nothing is allocated. */
export function composeCam(cam, hand, out = {}) {
  out.lat = clamp(cam.lat + hand.lat, -86, 86);
  out.lon = wrap(cam.lon + hand.lon);
  out.alt = cam.alt * Math.exp(hand.zoom);
  out.heading = (((cam.heading + hand.heading) % 360) + 360) % 360;
  out.tilt = clamp(cam.tilt + hand.tilt, 0, 115);
  out.roll = cam.roll || 0;
  return out;
}

// the axes craft.js measures the attitude of a satellite from: X to the north (or square to the camera), Y up from the ground
function basis(f, ref) {
  const Y = unit(f.zenithV), free = ref === "camera" || !f.northV, along = (v) => { const d = dot(v, Y); return unit([v[0] - Y[0] * d, v[1] - Y[1] * d, v[2] - Y[2] * d]); };
  const X = free ? unit(cross(Y, along([0, 0, 1]))) : along(f.northV);
  return { X, Y, Z: cross(X, Y), sign: free ? 1 : -1 };
}
// yaw, pitch, roll -> the three axes of the satellite in the picture, and back
function axes(item, m) {
  let a = m.X, b = m.Y, c = m.Z; const turn = (k, d) => { const r = d * D; a = spin(a, k, r); b = spin(b, k, r); c = spin(c, k, r); };
  turn(m.Y, m.sign * (item.yaw || 0)); turn(c, item.pitch || 0); turn(a, -(item.roll || 0));
  return [a, b, c];
}
function angles([a, b, c], m, out) {
  out.pitch = Math.asin(clamp(dot(a, m.Y), -1, 1)) / D;
  out.yaw = (m.sign * Math.atan2(-dot(a, m.Z), dot(a, m.X))) / D;
  out.roll = -Math.atan2(-dot(c, m.Y), dot(b, m.Y)) / D;
  return out;
}

/**
 * A satellite with the hand on it: yaw, pitch, roll and dist for craft.set().
 * The hand turns it the way it looks on the screen (sideways about the upright, up and down about the
 * horizontal line of the screen), whatever its own attitude is; then this is written as the three angles of craft.js.
 * `f` is space.frame().
 */
export function composeCraft(item, h, f, out = {}) {
  Object.assign(out, item);
  out.dist = item.dist * Math.exp(h.zoom);
  if (!h.y && !h.p) return out;
  const m = basis(f, item.yawRef), up = m.Y[1] > 0.5 ? m.Y : [0, 1, 0];            // seen from above, the upright of the screen is the better axis
  return angles(axes(item, m).map((v) => spin(spin(v, up, h.y * D), [1, 0, 0], h.p * D)), m, out);
}
/** the same attitude in the picture, measured from other axes (yawRef "camera" or undefined) */
export function rebase(item, ref, f) { return { ...item, ...angles(axes(item, basis(f, item.yawRef)), basis(f, ref), {}), yawRef: ref }; }

const LIMITS = {                         // what the hand may add in the page; explore mode is freer
  globe: { lat: 60, lon: Infinity, zoom: [-0.7, 0.35] },
  limb: { heading: 65, tilt: [-4, 3], zoom: [0, 0] },     // more tilt would put the Earth behind the words, or the horizon out of the picture; a view can set its own
  moon: { lat: 60, lon: Infinity, zoom: [-0.7, 0.35] },
};
/**
 * How low one may go at a place, in km: as far down as the maps are sharp.
 * Earth: 300 over Taiwan (its own maps, 119 to 123 E, 21 to 26 N, up to the middle of the strait), 800 in the rest of East Asia (1 km maps), 3,500 elsewhere (5 km a pixel),
 * 4,200 on laptops and phones, which only load 10 km a pixel there (`fine` false).
 * Moon: 80 in the measured landscape around Tycho and Clavius, 600 elsewhere.
 */
export function lowest(body, lat, lon, fine = true) {
  const l = wrap(lon), s = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, m = (a, b, t) => a * (b / a) ** t;
  if (body === "moon") return m(600, 80, s(-7, 1, Math.min(l + 25, 3 - l, lat + 60, -32 - lat)));
  return m(m(fine ? 3500 : 4200, 800, s(-12, 1, Math.min(l - 102, 143 - l, lat - 7, 43 - lat))), 300, s(-1.5, 0.2, Math.min(l - 119, 123 - l, lat - 21, 26 - lat, (l - 120) * 0.66 - (lat - 25) * 0.75)));
}
const TOOLS = "a, button, input, select, textarea, label, summary, dialog, [data-nodrag]", TEXT = "h1, h2, h3, p, li, dt, dd, figcaption";
// true where the pointer is really on the letters of a text, so that these can still be selected; the empty rest of the block turns the scene
function onLetters(block, x, y) { const r = document.createRange(); r.selectNodeContents(block); for (const b of r.getClientRects()) if (x > b.left - 4 && x < b.right + 4 && y > b.top - 2 && y < b.bottom + 2) return true; return false; }

/** A hand has turned something: the hint "Drag to turn" has done its work, for this visit and on every page (head-script.html) */
export function learnt() { if ("turned" in document.documentElement.dataset) return; document.documentElement.dataset.turned = ""; try { sessionStorage.setItem("turned", "1"); } catch {} }

export function attachControls(element, o = {}) {
  const { space, craft: craft0, onChange, reducedMotion } = o, area = o.area || element;      // area: the box of the picture, when that is only a part of element
  const view = o.view || (() => own), outside = !!o.view;
  const quiet = () => (typeof reducedMotion === "function" ? reducedMotion() : !!reducedMotion);
  let mode = o.mode || "globe", wide = false, limits = o.limits || {}, craft = craft0;
  const own = outside ? null : { cam: { ...space.state.cam }, sun: { ...space.state.sun }, items: structuredClone(o.items || { optical: { on: false }, sar: { on: false } }) };
  let hand = still(), dead = false;
  const cam = {}, items = { optical: {}, sar: {} };

  // ---- writing
  const apply = () => {
    if (outside) return onChange?.(hand);
    space.set({ cam: composeCam(own.cam, hand, cam), sun: hand.sun || own.sun });
    if (craft) { const f = space.frame(); for (const k in items) composeCraft(own.items[k], hand[k], f, items[k]); craft.set({ ...f, items }); }
    onChange?.(hand);
  };
  const lim = (k, d) => limits[k] ?? LIMITS[mode]?.[k] ?? d;
  const altRange = (lat, lon) => { // in explore mode; the floor depends on the place
    if (!wide) return null; const r = lim("alt", mode === "moon" ? [60, 16000] : [300, 60000]), c = view().cam;
    return [Math.max(r[0], lowest(mode === "moon" ? "moon" : "earth", lat ?? c.lat + hand.lat, lon ?? c.lon + hand.lon, (space.tier || "desktop") === "desktop")), r[1]];
  };
  // past the end of its range a movement gets heavy; let go, and it comes back
  const soft = (v, [a, b], room) => (v < a ? a - room * (1 - Math.exp((v - a) / room)) : v > b ? b + room * (1 - Math.exp((b - v) / room)) : v);
  const span = (x) => (Array.isArray(x) ? x : [-x, x]);

  function zoomBy(dz, x, y) {
    if (mode === "off" || !dz) return;
    if (mode === "optical" || mode === "sar") {
      const it = view().items[mode], r = lim("dist", mode === "sar" ? [14, 110] : [2.6, 60]), h = hand[mode];
      h.zoom = Math.log(clamp(it.dist * Math.exp(h.zoom + dz), r[0], r[1]) / it.dist);
    } else {
      const c = view().cam, r = altRange(), p = x === undefined ? null : space.unproject(x, y);
      if (r) { const now = c.alt * Math.exp(hand.zoom); hand.zoom = Math.log(clamp(c.alt * Math.exp(hand.zoom + dz), Math.min(now, r[0] * 0.86), r[1]) / c.alt); } // a little below the floor is allowed, tick() brings it back softly
      else { const z = lim("zoom", [0, 0]); hand.zoom = clamp(hand.zoom + dz, z[0], z[1]); }
      if (p) { apply(); const w = inner(x, y); if (w > 0) part(w, () => hold(p, x, y)); }   // the place under the pointer stays there; at the edge of the disc that would throw the globe about
    }
    apply();
  }
  // does something to the hand and keeps only the share w of it
  function part(w, f) { const la = hand.lat, lo = hand.lon; f(); hand.lat = la + (hand.lat - la) * w; hand.lon = lo + (hand.lon - lo) * w; }
  // the point of the ground in the middle of the view; null when the camera looks past the globe
  const eye = () => { const s = space.state; return [((1 + s.sx) / 2) * (area.clientWidth || 1), ((1 - s.sy) / 2) * (area.clientHeight || 1)]; };
  // 0 = straight below the camera, 1 = the edge of the disc: how obliquely one looks at the ground there
  function rim(x, y) {
    const q = space.unproject(x, y), s = space.state; if (!q) return 1; const R = s.body === "moon" ? 1737.4 : 6371, ro = R + s.cam.alt;
    const c = Math.sin(q.lat * D) * Math.sin(s.cam.lat * D) + Math.cos(q.lat * D) * Math.cos(s.cam.lat * D) * Math.cos((q.lon - s.cam.lon) * D);
    return Math.min(1, (ro * Math.sqrt(Math.max(0, 1 - c * c))) / Math.sqrt(R * R + ro * ro - 2 * R * ro * c));
  }
  function inner(x, y) { const c = rim(...eye()), r = rim(x, y), t = clamp(((r - c) / Math.max(1 - c, 0.05) - 0.6) / 0.3, 0, 1); return 1 - t * t * (3 - 2 * t); }
  // turns the globe until the ground point p lies under x, y
  function hold(p, x, y) {
    const c = view().cam;
    for (let i = 0; i < 4; i++) {
      const q = space.unproject(x, y); if (!q) return false;
      const la = p.lat - q.lat, lo = wrap(p.lon - q.lon), k = Math.min(1, 40 / (Math.hypot(la, lo) + 1e-9));
      if (Math.abs(la) + Math.abs(lo) < 1e-4) break;
      const top = wide ? 84 : lim("lat", 60);
      hand.lat = wide ? clamp(hand.lat + la * k, -top - c.lat, top - c.lat) : clamp(hand.lat + la * k, -top, top);
      hand.lon += lo * k; const m = lim("lon", Infinity); if (!wide) hand.lon = clamp(hand.lon, -m, m);
      apply();
    }
    return true;
  }
  const degPerPx = () => { const s = space.state, h = area.clientHeight || 1; return s.fov / h; };
  // degrees of ground for one pixel in the middle of the picture
  const groundPerPx = () => { const s = space.state, moon = s.body === "moon", R = moon ? 1737.4 : 6371; return clamp((s.cam.alt * Math.tan((s.fov * D) / 2) * 2) / (area.clientHeight || 1) / R / D, 1e-5, 0.6); };

  /**
   * The globe under a finger that has moved by dx, dy and is now at x, y.
   * Near the ground: the point that was taken stays exactly under the finger. When the whole globe is in view that rule would not do: north stays up, so near the edge of the disc
   * a sideways drag could keep its point only by running to the pole. There the two directions are kept apart: sideways turns only the longitude, up and down only the latitude,
   * each as fast as the ground under the finger, and towards the edge as fast as the middle of the disc.
   */
  function turnGlobe(dx, dy, x, y) {
    const s = space.state, c = s.cam, k = groundPerPx(), H = area.clientHeight || 1, cl = Math.max(0.2, Math.cos(c.lat * D)), near = clamp((26 - (k * H) / cl) / 14, 0, 1);   // 1: the picture shows less than 12 degrees of ground
    if (near === 1 && c.tilt < 30) { const p = held?.g || space.unproject(x - dx, y - dy); if (p) { if (held) held.g = p; if (hold(p, x, y)) return; } }
    if (held) held.g = null;
    // the way of the finger in the directions of the map
    const h = (c.heading - (c.roll || 0)) * D, sh = Math.sin(h), ch = Math.cos(h), e = dx * ch - dy * sh, n = -dx * sh - dy * ch, x0 = x - dx, y0 = y - dy, xe = x0 + e * ch, ye = y0 - e * sh;
    const a = space.unproject(x0, y0), b = a && space.unproject(xe, ye), d = b && space.unproject(x, y), [me, mn] = middle(h);
    const lo = along(e * me, a && b ? wrap(b.lon - a.lon) : NaN), la = along(n * mn, b && d ? d.lat - b.lat : NaN);
    let la1 = la, lo1 = lo;
    if (near > 0 && a && d && c.tilt < 30) { const p = hand.lat, q = hand.lon; if (hold(a, x, y)) { la1 = la + (p - hand.lat - la) * near; lo1 = lo + (q - hand.lon - lo) * near; } hand.lat = p; hand.lon = q; }
    turnBy(la1, lo1); apply();
  }
  // degrees per pixel at the place the camera looks at, to the east and to the north
  function middle(h) {
    const [x, y] = eye(), o = space.unproject(x, y), sh = Math.sin(h), ch = Math.cos(h), u = o && space.unproject(x + 3 * ch, y - 3 * sh), v = o && space.unproject(x - 3 * sh, y - 3 * ch), k = groundPerPx();
    const most = 1 / 0.3; return [u ? clamp(Math.abs(wrap(u.lon - o.lon)) / 3, k * 0.5, k * most) : k, v ? clamp(Math.abs(v.lat - o.lat) / 3, k * 0.5, k * most) : k];
  }
  // plain: the turn at the speed of the middle; exact: the turn that keeps the ground under the finger. The more they differ, the less exact it gets
  function along(plain, exact) { if (!plain) return 0; const u = exact / plain; if (!(u > 0) || u > 2.2) return plain; const t = clamp((u - 1.3) / 0.9, 0, 1); return plain + (exact - plain) * (1 - t * t * (3 - 2 * t)); }
  // the ground moves with the finger by la, lo degrees: the camera goes the other way
  function turnBy(la, lo) {
    const c = view().cam, top = wide ? 84 : lim("lat", 60), m = wide ? Infinity : lim("lon", Infinity);
    hand.lat = wide ? clamp(hand.lat - la, -top - c.lat, top - c.lat) : clamp(hand.lat - la, Math.max(-top, -84 - c.lat), Math.min(top, 84 - c.lat)); hand.lon = clamp(hand.lon - lo, -m, m);
  }

  // ---- one movement of the hand, in pixels
  function move(target, dx, dy, x, y) {
    if (target === "optical" || target === "sar") {
      const h = hand[target], k = 0.32, m = wide ? 80 : 60; h.y += dx * k; h.p = clamp(h.p + dy * k * 0.8, -m, m);
    } else if (target === "sun") { const p = sunAt(); sunTo(p.x + dx / 260, p.y - dy / 260); return; }
    else if (mode === "limb") {
      const k = degPerPx(), H = span(lim("heading", 65)), T = span(lim("tilt", [-4, 3]));
      raw.heading = (raw.heading ?? hand.heading) - dx * k; raw.tilt = (raw.tilt ?? hand.tilt) + dy * k;
      hand.heading = soft(raw.heading, H, 12); hand.tilt = soft(raw.tilt, T, 2);
    } else if (x !== undefined) return turnGlobe(dx, dy, x, y);
    else { const c = space.state.cam, h = (c.heading - (c.roll || 0)) * D, [me, mn] = middle(h); turnBy((-dx * Math.sin(h) - dy * Math.cos(h)) * mn, (dx * Math.cos(h) - dy * Math.sin(h)) * me); }
    apply();
  }
  const raw = {};

  // ---- the Sun, as seen in the picture: 0,0 behind the camera (full light), radius 1 straight ahead (against the light)
  function sunAt() {
    const s = space.frame().sunV, a = Math.acos(clamp(s[2], -1, 1)) / Math.PI, l = Math.hypot(s[0], s[1]) || 1;
    return { x: (s[0] / l) * a, y: (s[1] / l) * a };
  }
  function sunTo(x, y) {
    const r = Math.min(Math.hypot(x, y), 0.98), l = Math.hypot(x, y) || 1, t = r * Math.PI, v = [(Math.sin(t) * x) / l, (Math.sin(t) * y) / l, Math.cos(t)], f = space.frame();
    hand.sun = { az: (Math.atan2(dot(v, f.eastV), dot(v, f.northV)) / D + 360) % 360, el: Math.asin(clamp(dot(v, f.zenithV), -1, 1)) / D };
    apply();
  }

  // ---- pointers
  const speed = { a: 0, b: 0, la: 0, lo: 0, free: false, target: null };      // what goes on after the hand lets go: pixels per ms, for the globe also degrees per ms (`free`)
  let held = null, drift = 0, zoomLeft = 0, zoomX, zoomY, flight = null, moved = false;
  const down = new Map();
  const at = (e) => { const r = area.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  // which thing lies under the pointer: a satellite that is near enough, or the world
  function under(x, y, touch) {
    if (mode === "optical" || mode === "sar") return mode;
    if (!craft) return "world";
    let best = "world", d0 = 1;
    for (const [k, part, size] of [["optical", "optical.bay", 2.1], ["sar", "sar.bus", 4.6]]) {
      if (!view().items?.[k]?.on) continue;
      const p = craft.anchor(part); if (!p.ppm) continue;
      const d = Math.hypot(p.x - x, p.y - y) / clamp(size * p.ppm + (touch ? 24 : 8), touch ? 56 : 36, 340);
      if (d < d0) { d0 = d; best = k; }
    }
    return best;
  }
  const blocked = (e) => {
    const t = e.target.closest?.(TOOLS); if (t && element.contains(t) && t !== element) return true;
    const r = area.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) return true;
    if (e.pointerType === "touch") return false;                    // a finger selects text with a long press, not by dragging
    const p = e.target.closest?.(TEXT); return !!p && element.contains(p) && onLetters(p, e.clientX, e.clientY);
  };

  function onDown(e) {
    if (dead || mode === "off" || blocked(e) || (e.pointerType === "mouse" && e.button !== 0 && !(wide && e.button === 2))) return;
    const [x, y] = at(e), touch = e.pointerType !== "mouse";
    if (e.pointerType === "touch" && !e.isPrimary && !wide) return;
    down.set(e.pointerId, [x, y]); flight = null; zoomLeft = 0; speed.a = speed.b = speed.la = speed.lo = 0; speed.free = false; raw.heading = raw.tilt = undefined;
    if (down.size === 2) { const [p, q] = [...down.values()]; held = { pinch: Math.hypot(p[0] - q[0], p[1] - q[1]), mx: (p[0] + q[0]) / 2, my: (p[1] + q[1]) / 2 }; return; }
    if (down.size > 2) return;
    const target = e.button === 2 ? "sun" : under(x, y, touch);
    // a finger in the page has to move sideways first: up and down belongs to the page
    held = { id: e.pointerId, target, x, y, x0: x, y0: y, t: e.timeStamp, t0: e.timeStamp, wait: touch && !wide, far: 0, touch, g: null };
    if (!held.wait) grab(e);
  }
  function grab(e) {
    held.wait = false; if (held.target === "world" && mode !== "limb") held.g = space.unproject(held.x, held.y);
    if (e.pointerType === "touch" || wide) try { element.setPointerCapture(e.pointerId); } catch {}
  }
  function onMove(e) {
    if (!down.has(e.pointerId)) { if (e.pointerType === "mouse" && !e.buttons) hover(e); return; }
    const [x, y] = at(e); down.set(e.pointerId, [x, y]);
    if (down.size === 2 && held?.pinch) {
      const [p, q] = [...down.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]), mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      const dx = mx - held.mx, dy = my - held.my, z = Math.log(held.pinch / Math.max(d, 20)); held.pinch = Math.max(d, 20); held.mx = mx; held.my = my;
      if (mode === "globe" || mode === "moon") { if (dx || dy) move("world", dx, dy, mx, my); zoomBy(z, mx, my); } else { zoomBy(z); move(mode, dx, dy, mx, my); }
      moved = true; return;
    }
    if (!held || held.id !== e.pointerId) return;
    if (held.wait) { const ax = Math.abs(x - held.x0), ay = Math.abs(y - held.y0); if (ax < 8 || ax < ay) return; held.x = x; held.y = y; held.t = e.timeStamp; grab(e); }
    const dx = x - held.x, dy = y - held.y, dt = Math.max(1, e.timeStamp - held.t); if (!dx && !dy) return;
    held.far = Math.max(held.far, Math.hypot(x - held.x0, y - held.y0));
    if (held.far < 4 && !held.touch) return;                      // a click may tremble a little
    if (!held.on) { held.on = true; element.dataset.holding = ""; if (e.pointerType === "mouse") try { element.setPointerCapture(e.pointerId); } catch {} getSelection()?.removeAllRanges(); learnt(); o.onGrab?.(held.target); }
    const la = hand.lat, lo = hand.lon; move(held.target, dx, dy, x, y); moved = true;
    const k = 1 - Math.exp(-dt / 40); speed.la += ((hand.lat - la) / dt - speed.la) * k; speed.lo += ((hand.lon - lo) / dt - speed.lo) * k; speed.free = held.target === "world" && mode !== "limb"; speed.a += (dx / dt - speed.a) * k; speed.b += (dy / dt - speed.b) * k; speed.target = held.target;
    held.x = x; held.y = y; held.t = e.timeStamp; if (e.cancelable && e.pointerType === "mouse") e.preventDefault();
  }
  function onUp(e) {
    if (!down.delete(e.pointerId)) return;
    delete element.dataset.holding;
    if (held?.pinch) { held = null; if (down.size === 1) { const [id, [x, y]] = [...down][0]; held = { id, target: under(x, y, true), x, y, x0: x, y0: y, t: e.timeStamp, t0: 0, far: 9, on: true, touch: true, g: mode === "limb" ? null : space.unproject(x, y) }; } return; }
    const h = held; held = null; raw.heading = raw.tilt = undefined; if (!h || h.id !== e.pointerId) return;
    if (e.type === "pointercancel") { speed.a = speed.b = 0; return; }
    if (h.far < 6 && e.timeStamp - h.t0 < 450) { speed.a = speed.b = 0; if (!blocked(e)) o.onTap?.(...at(e), h.target, e); return; }
    if (e.timeStamp - h.t > 70 || quiet() || h.target === "sun") speed.a = speed.b = 0;
    speed.x = h.x; const v = Math.max(1, Math.hypot(speed.a, speed.b) / 4, Math.abs(speed.lo) * 330 / 170, Math.abs(speed.la) * 330 / 60); speed.a /= v; speed.b /= v; speed.la = clamp(speed.la / v, -22 / 280, 22 / 280); speed.lo /= v;   // no flick turns the globe by more than half a round, nor by more than 22 degrees towards a pole
  }
  function hover(e) { const t = mode === "off" || blocked(e) || !element.contains(e.target) ? "" : under(...at(e)); if (element.dataset.under !== t) element.dataset.under = t; }
  function onWheel(e) {
    if (mode === "off" || (!wide && !e.ctrlKey) || blocked(e)) return;
    if (!wide && (mode === "limb" || !lim("zoom", null))) return;
    e.preventDefault(); const [x, y] = at(e); flight = null;
    zoomX = x; zoomY = y; zoomLeft = clamp(zoomLeft + e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.01 : 0.0013), -1.2, 1.2); if (quiet()) { zoomBy(zoomLeft, x, y); zoomLeft = 0; } o.onWake?.();
  }
  function onDouble(e) {
    if (mode === "off" || blocked(e)) return;
    if (!wide) { reset(); return void o.onReset?.(); }          // in the page: back to the first view
    if (mode !== "globe" && mode !== "moon") return;
    const g = space.unproject(...at(e)), c = composeCam(view().cam, hand); if (g) flyTo({ lat: g.lat, lon: g.lon, alt: c.alt * 0.45 }, { ms: 900 });
  }
  function onKey(e) {
    if (mode === "off" || e.ctrlKey || e.metaKey || e.altKey || (e.target !== element && !e.target.hasAttribute?.("data-keys"))) return;
    const s = e.shiftKey ? 3 : 1, a = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    // the arrow points to where one wants to look; for a satellite, to where it turns
    if (a) { const world = mode === "globe" || mode === "moon" || mode === "limb", k = (world ? -46 : 46) * s; speed.target = world ? "world" : mode; if (quiet()) move(speed.target, a[0] * k, a[1] * k); else { speed.a = (a[0] * k) / 220; speed.b = (a[1] * k) / 220; speed.x = undefined; speed.free = false; } }
    else if (e.key === "+" || e.key === "=") step(-0.35); else if (e.key === "-" || e.key === "_") step(0.35);
    else if (e.key === "0" || e.key === "Home") reset(); else return;
    e.preventDefault(); e.stopPropagation(); flight = a ? null : flight; if (a) learnt(); o.onGrab?.("key"); o.onWake?.();
  }
  /** nearer (negative) or farther, softly */
  function step(dz) { flight = null; zoomX = undefined; if (quiet()) zoomBy(dz); else zoomLeft = clamp(zoomLeft + dz, -1.4, 1.4); o.onWake?.(); }

  // ---- flights: the hand is led to a place
  function flyTo(to, { ms = 1100, ease } = {}) {
    const c = view().cam, a = structuredClone(hand), b = structuredClone(hand), it = view().items || {}, floor = altRange(to.lat, to.lon);
    if (floor && to.alt !== undefined && (mode === "globe" || mode === "moon")) to = { ...to, alt: Math.max(to.alt, floor[0]) };
    if (to.lat !== undefined) b.lat = to.lat - c.lat; if (to.lon !== undefined) b.lon = a.lon + wrap(to.lon - c.lon - a.lon);
    if (to.alt !== undefined) b.zoom = Math.log(to.alt / c.alt); if (to.tilt !== undefined) b.tilt = to.tilt - c.tilt; if (to.heading !== undefined) b.heading = a.heading + wrap(to.heading - c.heading - a.heading);
    if (to.sun !== undefined) b.sun = to.sun && { ...to.sun };
    for (const k of ["optical", "sar"]) if (to[k]) { const t = to[k], h = b[k]; if (t.y !== undefined) h.y = a[k].y + wrap(t.y - a[k].y); if (t.p !== undefined) h.p = t.p; if (t.dist !== undefined && it[k]) h.zoom = Math.log(t.dist / it[k].dist); if (t.zoom !== undefined) h.zoom = t.zoom; }
    const far = Math.hypot(b.lat - a.lat, (b.lon - a.lon) * Math.cos((c.lat + b.lat) * D)), high = Math.log(c.alt) + Math.max(a.zoom, b.zoom);
    const hop = to.lat === undefined ? 0 : Math.max(0, Math.log(Math.min(22000, far * 260 + 300)) - high) + Math.min(0.25, far / 60);     // a long way goes over the top
    if (to.sun !== undefined) { const s0 = a.sun || view().sun, s1 = b.sun || view().sun; a.sun = { ...s0 }; b.sun = { az: s0.az + wrap(s1.az - s0.az), el: s1.el }; b.free = !to.sun; }
    speed.a = speed.b = zoomLeft = 0; ms = quiet() ? 0 : ms * (1 + Math.min(1, far / 70));
    return new Promise((done) => { flight = { a, b, t: 0, ms, hop, done, ease: ease || ((t) => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2)) }; o.onWake?.(); if (!ms) tick(0); });
  }
  function reset({ ms = 900 } = {}) { const f = still(); return flyTo({ lat: view().cam.lat, lon: view().cam.lon, alt: view().cam.alt, tilt: view().cam.tilt, heading: view().cam.heading, sun: null, optical: f.optical, sar: f.sar }, { ms }); }

  // ---- the clock; true while something is on the move
  function tick(dt) {
    if (dead) return false; let busy = down.size > 0 || moved; moved = false;
    if (flight) {
      const f = flight, t = f.ms ? Math.min(1, (f.t += dt) / f.ms) : 1, e = f.ease(t), m = (x, y) => x + (y - x) * e, a = f.a, b = f.b;
      for (const k of ["lat", "lon", "heading", "tilt"]) hand[k] = m(a[k], b[k]); hand.zoom = m(a.zoom, b.zoom) + f.hop * Math.sin(Math.PI * e) ** 1.2;
      if (a.sun && b.sun) hand.sun = { az: m(a.sun.az, b.sun.az), el: m(a.sun.el, b.sun.el) };
      for (const k of ["optical", "sar"]) for (const j in hand[k]) hand[k][j] = m(a[k][j], b[k][j]);
      if (t >= 1) { if (b.free) hand.sun = null; flight = null; f.done(); }
      apply(); space.hold = true; return true;
    }
    if (zoomLeft) { const d = zoomLeft * (1 - Math.exp(-dt / 90)), z = Math.abs(zoomLeft) < 0.002 ? zoomLeft : d; zoomLeft -= z; zoomBy(z, zoomX, zoomY); busy = true; }
    if (!held && (speed.a || speed.b)) {
      const dx = speed.a * dt, dy = speed.b * dt, k = Math.exp(-dt / (speed.x === undefined ? 200 : speed.target === "world" ? 280 : 240));
      if (speed.free) { turnBy(-speed.la * dt, -speed.lo * dt); speed.la *= k; speed.lo *= k; apply(); }      // the globe goes on turning as it did, whatever lies under the point where the finger left it
      else move(speed.target, dx, dy);
      raw.heading = raw.tilt = undefined;
      speed.a *= k; speed.b *= k; if (Math.hypot(speed.a, speed.b) < 0.004) speed.a = speed.b = 0; busy = true;
    }
    if (wide && (mode === "globe" || mode === "moon")) {           // over soft ground the camera rises by itself, gently
      const c = view().cam, d = Math.log(altRange()[0] / c.alt) - hand.zoom; if (d > 0.0015) { hand.zoom += d * (1 - Math.exp(-dt / (held ? 700 : 320))); apply(); busy = true; }
    }
    if (!held && mode === "limb") {                               // back inside the range
      const H = span(lim("heading", 65)), T = span(lim("tilt", [-4, 3])), h = clamp(hand.heading, ...H), t = clamp(hand.tilt, ...T);
      if (Math.abs(h - hand.heading) + Math.abs(t - hand.tilt) > 0.01) { const k = 1 - Math.exp(-dt / 160); hand.heading += (h - hand.heading) * k; hand.tilt += (t - hand.tilt) * k; speed.a *= 0.8; speed.b *= 0.8; apply(); busy = true; }
    }
    space.hold = busy;                                             // large maps wait with their upload until the hand is still
    return busy;
  }

  const noMenu = (e) => wide && !blocked(e) && e.preventDefault();
  const on = [["pointerdown", onDown], ["pointermove", onMove], ["pointerup", onUp], ["pointercancel", onUp], ["dblclick", onDouble], ["keydown", onKey], ["contextmenu", noMenu]];
  for (const [t, f] of on) element.addEventListener(t, f);
  element.addEventListener("wheel", onWheel, { passive: false });
  const touchAction = () => { element.style.touchAction = mode === "off" ? "" : wide ? "none" : "pan-y pinch-zoom"; };
  touchAction(); if (!outside) apply();      // the first picture of a page that leaves the drawing to us
  let raf = 0, last = 0;
  if (!outside) { const loop = (t) => { raf = requestAnimationFrame(loop); tick(Math.min(50, t - last)); last = t; }; raf = requestAnimationFrame(loop); }

  return {
    mode(m, l) { if (m === undefined) return mode; mode = m; if (l) limits = l; touchAction(); if (element.dataset.under) element.dataset.under = ""; if (!outside) apply(); return this; },
    explore(yes) { if (yes === undefined) return wide; wide = !!yes; touchAction(); return this; },
    limits(l) { limits = l || {}; return this; },
    get state() { return hand; },
    set state(h) { hand = h ? structuredClone(h) : still(); flight = null; speed.a = speed.b = zoomLeft = 0; if (!outside) apply(); },
    get holding() { return down.size > 0; },
    get flying() { return !!flight; },
    set craft(c) { craft = c; if (!outside) apply(); },
    flyTo, reset, step, tick, sunAt, sunTo, turn: move,
    stop() { flight = null; speed.a = speed.b = zoomLeft = 0; },
    dispose() { dead = true; cancelAnimationFrame(raf); for (const [t, f] of on) element.removeEventListener(t, f); element.removeEventListener("wheel", onWheel); element.style.touchAction = ""; delete element.dataset.under; },
  };
}
