// The opening flight of the home page: from the Everlight Building up over Taipei to the whole Earth, and round to the two satellites. One take of 16 s.
//
//   import { play } from "../scene/intro.js";     play({ replay: true })      site.js calls it when html[data-intro] was set before the first paint (_includes/head-script.html)
//
// Two renderers show one flight: city.js up to some 300 km, then the engine of the page (stage.js, with intro.js as its pilot). flight() gives the picture of every
// moment as one smooth function of time; between HAND[0] and HAND[1] both draw the same picture and the first one goes out over the second.
// html[data-intro]: "wait" the poster is up, "on" it runs, "text" the words of the page come in, "out" it was ended by a visitor (0.7 s). Without it: the ordinary page.
// Looks: .film in _sass/_film.scss, markup _includes/home/film.html, posters assets/img/still/intro-*.webp (frames of t = 0, made with a script that is not part of this repository).

import { stage, canRender } from "./stage.js";
import { createCity, LAB } from "./city.js";

const D = Math.PI / 180, R = 6371, root = document.documentElement, $ = (q, from = document) => from.querySelector(q);
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t, wrap = (d) => ((d % 360) + 540) % 360 - 180;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PATIENCE = 14000, SWIPE = 14;      // ms the poster may stand; px a finger has to go to mean it
const s5 = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * x * (x * (x * 6 - 15) + 10); };       // from 0 to 1 with no kink in speed or force at either end

// ---------------------------------------------------------------- the flight
/** a smooth line through [time, value] ...: a cubic spline that starts and ends at rest */
function line(k) {
  const n = k.length, x = k.map((p) => p[0]), y = k.map((p) => p[1]), h = [], a = [], l = [1], m = [0], z = [0], c = Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) h[i] = x[i + 1] - x[i];
  a[0] = (3 * (y[1] - y[0])) / h[0]; a[n - 1] = (-3 * (y[n - 1] - y[n - 2])) / h[n - 2];
  for (let i = 1; i < n - 1; i++) a[i] = (3 / h[i]) * (y[i + 1] - y[i]) - (3 / h[i - 1]) * (y[i] - y[i - 1]);
  l[0] = 2 * h[0]; m[0] = 0.5; z[0] = a[0] / l[0];
  for (let i = 1; i < n - 1; i++) { l[i] = 2 * (x[i + 1] - x[i - 1]) - h[i - 1] * m[i - 1]; m[i] = h[i] / l[i]; z[i] = (a[i] - h[i - 1] * z[i - 1]) / l[i]; }
  c[n - 1] = (a[n - 1] - h[n - 2] * z[n - 2]) / (h[n - 2] * (2 - m[n - 2]));
  for (let j = n - 2; j >= 0; j--) c[j] = z[j] - m[j] * c[j + 1];
  return (t) => { t = clamp(t, x[0], x[n - 1]); let i = 0; while (i < n - 2 && t > x[i + 1]) i++; const d = t - x[i], b = (y[i + 1] - y[i]) / h[i] - (h[i] * (c[i + 1] + 2 * c[i])) / 3; return y[i] + d * (b + d * (c[i] + (d * (c[i + 1] - c[i])) / (3 * h[i]))); };
}
const KY = 111194.93, KX = KY * Math.cos(LAB.lat * D), T0 = { x: -2, y: 1 };                                  // metres in a degree; the middle of the building
const TOP = 17000, FROM = 112;                                                                               // km; metres from the building at the first picture
// the arm on which the camera swings around the building: its length grows evenly in its logarithm, with a slow start and a soft end
const GO = [0.9, 4.8], STOP = [8.6, 11.6], speed = (t) => s5(GO[0], GO[1], t) * (1 - s5(STOP[0], STOP[1], t));
const STEP = 0.02, ARM = [0]; for (let t = 0; t < 12; t += STEP) ARM.push(ARM.at(-1) + (speed(t) + 4 * speed(t + STEP / 2) + speed(t + STEP)) * (STEP / 6));
const arm = (t) => { const i = clamp(t / STEP, 0, ARM.length - 1.001), j = Math.floor(i); return Math.log(FROM) + ((lerp(ARM[j], ARM[j + 1], i - j) / ARM.at(-1)) * Math.log((TOP * 1000) / FROM)); };
const tilt = line([[0, 102.5], [1, 94], [2, 77.5], [2.9, 62], [4.2, 33], [5.5, 9], [6.6, 0]]);                // from a little upwards to straight down
const heading = line([[0, 69], [1, 65.5], [2, 59], [2.9, 51], [4.2, 33], [5.5, 10], [6.8, 0], [8.4, -3]]);     // north is up over Taiwan
const aim = line([[0, 38], [1.6, 38], [3.2, 30], [5, 8], [6.4, 0]]);                                          // height of the point in the middle of the picture, m
const lens = line([[0, 38], [2.6, 38], [5.6, 30], [7.6, 29], [10.2, 36]]);
export const HAND = [190, 340], END = 16, WORDS = 14.5;                                                    // km; seconds
const SLANT = 14, TURN = [9.7, 13.6], DOWN = [10.6, END];

/** home: the view it ends in, complete. W, H: the window. end: { cx, cy, h }, the frame of that view in the window. day: 0 or 1. -> (t) => { view, place, km, city, words } */
export function flight({ home, W, H, end, day }) {
  // the poster lies in the window like object-fit: cover, and the flight starts on it
  const tall = W <= H, pic = Math.max(H, tall ? W * 2 : (W * 9) / 16), h0 = tall ? pic * 0.55 : pic, begin = { cx: W / 2, cy: H / 2, h: h0 }, aside = tall ? pic * 0.05 : 0;      // on a phone the building stands in the middle at first, with the foot of the crane out of the picture
  const dip = Math.acos(R / (R + home.cam.alt)) / D, low = home.cam.tilt - 90 + dip, kHome = Math.tan((home.fov * D) / 2), foot = -Math.tan(low * D) / kHome, east = LAB.lon + wrap(home.cam.lon - LAB.lon);
  const sunRel = wrap(home.sun.az - home.cam.heading);
  return (t) => {
    const a = tilt(t) * D, g = heading(t) * D, z = aim(t), len = Math.exp(arm(t)), out = s5(...TURN, t), down = s5(...DOWN, t), e = s5(10.4, 15.8, t);
    // over the city: on the arm
    const r = len * Math.sin(a), x = T0.x - r * Math.sin(g), y = T0.y - r * Math.cos(g), up = (z + len * Math.cos(a)) / 1000;
    const alt = Math.exp(lerp(Math.log(up), Math.log(home.cam.alt), down)), cam = { lat: LAB.lat + y / KY, lon: LAB.lon + x / KX, alt, heading: g / D, tilt: a / D, roll: 0 };
    if (t > 7) {
      // the turn: the edge of the Earth goes from around the middle of the picture to `low` degrees under it, whatever the height is
      const m = s5(9.4, 15.8, t), q = s5(7.8, 15.4, t);
      cam.lat = lerp(cam.lat, home.cam.lat, m); cam.lon = lerp(cam.lon, east, m); cam.heading = lerp(cam.heading, wrap(home.cam.heading), q); cam.tilt = out * (Math.asin(R / (R + alt)) / D + low);
      cam.roll = SLANT * s5(9.6, 12, t) * (1 - s5(11.9, 15.8, t));
      if (t >= END) Object.assign(cam, home.cam);
    }
    const fov = lerp(lens(t), home.fov, e), place = { cx: lerp(begin.cx, end.cx, e) + aside * (1 - s5(1.2, 4, t)), cy: lerp(begin.cy, end.cy, e) + 0.7 * aside * (1 - s5(1.2, 4, t)), h: lerp(begin.h, end.h, e) };
    const view = { ...home, cam, fov, sx: 0, sy: 0, day, drape: [], frame: home.frame };
    // the Sun: night over Taiwan, then it comes up in the east while the camera is high. The light version keeps it behind the shoulder
    const sunUp = s5(5.8, 11.8, t); view.sun = day ? { az: cam.heading + sunRel, el: lerp(40, home.sun.el, e) } : { az: lerp(96, home.sun.az, s5(8, 14.2, t)), el: lerp(-40, home.sun.el, sunUp) };
    view.exposure = day ? home.exposure : lerp(1.7, home.exposure, s5(10.9, 14.4, t)) + 0.35 * s5(8, 9.8, t) * (1 - s5(11, 13.4, t)) + 0.8 * s5(7.75, 8.4, t) * (1 - s5(8.7, 9.7, t));      // brighter where only Taiwan is in the picture and the day has not come yet
    const lk = Math.log(alt); view.clouds = t > 10 ? home.clouds : home.clouds * clamp((lk - Math.log(330)) / (Math.log(2600) - Math.log(330)));
    view.starFade = home.starFade * e; view.stars = home.stars * (1 + 1.4 * s5(9.2, 10.4, t) * (1 - s5(12, 14, t))); view.moon = { ...home.moon, on: home.moon.on && t > 9.8 };
    // the satellites hang over the edge of the Earth, where they will be in the end: as the globe goes down out of the picture they come into it from above, and
    // faster than it, because they are near: the optical one whole from above, the SAR satellite after it from the right. The slant of the camera goes through both
    const k = Math.tan((fov * D) / 2), edge = Math.tan((Math.asin(R / (R + alt)) / D - cam.tilt) * D) / k, rest = 1 - s5(10.6, END, t), cr = Math.cos(cam.roll * D), sr = Math.sin(cam.roll * D);
    for (const n of ["optical", "sar"]) {
      const p = home[n], sar = n === "sar", gap = edge - foot, hx = Math.min(p.x, W / end.h - p.reach), y = p.y + gap * (sar ? 2.4 : 1.9) * (tall ? 1.3 : 1), x = hx + gap * (sar ? 0.95 : -0.1);
      view[n] = { ...p, on: p.on && t > 9.8 && y < 3.2, x: x * cr + y * sr, y: y * cr - x * sr, reach: -9, dist: p.dist * (1 + 0.14 * rest), yaw: p.yaw - (sar ? 16 : 36) * rest, roll: (p.roll || 0) - cam.roll };
    }
    view.fleet = t > 9.8 ? home.fleet.map((p, i) => { const gap = edge - foot, y = p.y + gap * (2 + 0.2 * i) * (tall ? 1.3 : 1), x = Math.min(p.x, W / end.h - (p.reach ?? -9)) + gap * 0.5; return { ...p, x: x * cr + y * sr, y: y * cr - x * sr, reach: -9 }; }).filter((p) => p.y < 3.2) : [];
    if (t >= END) { view.optical = { ...home.optical }; view.sar = { ...home.sar }; view.fleet = home.fleet; }
    return { view, place, km: alt, e, city: t > 9.6 ? 0 : 1 - s5(Math.log(HAND[0]), Math.log(HAND[1]), lk), ring: s5(Math.log(1.1), Math.log(2.6), lk) * (1 - s5(Math.log(900), Math.log(1500), lk)) * (t < 10 ? 1 : 0) };
  };
}

// ---------------------------------------------------------------- playing it
let on = null;
export const playing = () => on;

/** ?intro=hold: it stands, window.introFilm.seek(t) shows a moment (for pictures and films of it) */
export async function play({ replay = false, hold = !replay && new URLSearchParams(location.search).get("intro") === "hold" } = {}) {
  if (on) return; const film = $(".film"), ui = $(".film-ui"), opening = $(".opening"); if (!film || !opening) return;
  const s = stage(opening), day = root.dataset.dark === "true" ? 0 : 1, me = (on = { t: 0, s, hold }), off = [], listen = (el, type, f, o) => { el.addEventListener(type, f, o); off.push(() => el.removeEventListener(type, f, o)); };
  const poster = [...film.querySelectorAll("img")].find((i) => i.classList.contains(day ? "still-light" : "still-dark")), alt = $("[data-km]", ui), ring = $(".film-ring", film), earthGround = $(".film-ground", film), title = $(".film-name", ui);
  let city = null, canvas = null, standing = false, at = null, earth = false, craft = false, W = 0, H = 0, raf = 0, last = 0, rate = 1, state = "wait", shown = "", ground = "", shape = "", waited = 0, count = 0, mean = 16, eased = 0, home = null, late = 0;
  me.state = () => state;

  // ---- the way out
  function clean(landed) {
    // at a natural end the still picture stays away: the live scene lies on it, and a picture that appears now would count as the moment at which the page was there
    if (landed) { s.box.dataset.flown = ""; for (const [el, type] of [[window, "pointerdown"], [window, "keydown"], [document, "sky"], [s.layer.firstElementChild, "space:lost"]]) el?.addEventListener(type, () => delete s.box.dataset.flown, { once: true, capture: true }); }
    ui.style.removeProperty("--load"); for (const f of off) f(); cancelAnimationFrame(raf); film.querySelectorAll("canvas").forEach((c) => c.remove()); film.removeAttribute("style"); ui.removeAttribute("data-off"); s.box.style.opacity = earthGround.style.opacity = ""; title.removeAttribute("data-off");
    delete root.dataset.intro; if (on === me) on = null; const c = city; city = null; setTimeout(() => c?.dispose(), 400);
  }
  /** the canvases go back into the page; what one sees stays the same */
  function giveBack() { s.box.append(s.layer); s.pilot(null); }
  async function end(now) { // a visitor has seen enough. now === true: also when it is nearly there
    if (state === "out" || state === "over") return;
    if (now !== true && (state === "text" || (state === "on" && me.t > 13.8))) { rate = Math.max(1, (END - me.t) / 0.7); words(true); return; }      // it is nearly there: it arrives now
    const was = state; state = "out"; cancelAnimationFrame(raf);
    if ((was === "on" || was === "text") && earth && at(me.t).city < 0.5) { // the last picture stays below while the page comes in over it
      const c = document.createElement("canvas"), x = c.getContext("2d"), [a, b] = s.layer.querySelectorAll("canvas"); c.width = a.width; c.height = a.height; s.space.render(true); x.drawImage(a, 0, 0);
      if (s.craft && b && b.style.visibility !== "hidden") { s.craft.render(true); x.filter = b.style.filter || "none"; x.drawImage(b, 0, 0, c.width, c.height); } film.append(c); if (canvas) canvas.style.visibility = "hidden";
    }
    ring.style.opacity = 0; giveBack();
    if (!s.live) { const i = [...s.box.querySelectorAll(".still img")].find((x) => getComputedStyle(x).display !== "none"); if (i) { i.loading = "eager"; await Promise.race([i.decode().catch(() => {}), new Promise((r) => setTimeout(r, 1200))]); } }
    void s.box.offsetWidth; root.dataset.intro = "out"; s.box.style.opacity = earthGround.style.opacity = 1; setTimeout(clean, 760);
  }
  me.end = end;
  const words = (now) => { if (state !== "on") return; state = "text"; root.dataset.intro = "text"; root.toggleAttribute("data-intro-now", !!now); setTimeout(() => root.removeAttribute("data-intro-now"), 1500); };

  // ---- anything a visitor does ends it: Skip, a click or tap, a key, the wheel, a swipe. While it is still loading a touch of the screen is no wish to leave: then only Skip, a key and a real swipe. What cannot be
  // seen yet cannot be pressed
  let swallow = 0, touch = null, begun = 0;
  const early = (e) => state === "wait" || (state === "on" && e.timeStamp < begun + 400);      // it was meant for the poster, the page was only too busy to hear it
  const hidden = () => state === "wait" || state === "on";
  listen(window, "pointerdown", (e) => { if (e.button > 0) return; if (hidden()) { swallow = performance.now(); e.stopPropagation(); } if (!early(e) || e.target.closest?.(".film-skip")) end(); }, true);
  listen(window, "click", (e) => { if (hidden() || performance.now() - swallow < 700) { e.preventDefault(); e.stopPropagation(); } if (hidden() && (!early(e) || e.target.closest?.(".film-skip"))) end(); }, true);
  listen(window, "keydown", (e) => { if (["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key)) return; if (hidden() && (e.key === "Enter" || e.key === " ")) e.preventDefault(); end(); }, true);
  listen(window, "wheel", end, { passive: true, capture: true });
  listen(window, "touchstart", (e) => { touch = e.touches[0]; }, { passive: true, capture: true }); listen(window, "touchmove", (e) => { const m = e.touches[0]; touch ??= m; if (Math.hypot(m.clientX - touch.clientX, m.clientY - touch.clientY) > SWIPE) end(); }, { passive: true, capture: true });
  // a browser puts a page that is loaded again back to where it was; the flight begins at the top
  const again = !replay && performance.getEntriesByType("navigation")[0]?.type === "reload", up = () => scrollTo({ top: 0, behavior: "instant" }); if (again && scrollY) up();
  listen(window, "scroll", () => { if (scrollY > SWIPE) again && state === "wait" ? up() : end(); }, { passive: true }); listen(window, "hashchange", end); listen(window, "beforeprint", end); listen(window, "pagehide", () => { if (state !== "over") { giveBack(); state = "over"; clean(); } });
  listen(document, "intro:late", (e) => e.preventDefault());      // the clock of waiting() counts from now on, not that of the head
  listen(document, "sky", () => { if ((root.dataset.dark === "true" ? 0 : 1) !== day) end(); });

  // ---- measures
  function measure() {
    W = film.clientWidth; H = film.clientHeight; const f = film.getBoundingClientRect(), b = s.box.getBoundingClientRect(), h = b.height, q = s.fit(home.frame, b.width, h);
    at = flight({ home, W, H, day, end: { cx: b.left - f.left + q.cx, cy: b.top - f.top + q.cy, h: q.h } }); me.at = at;
    film.style.setProperty("--top", `${Math.round(b.top - f.top)}px`); film.style.setProperty("--foot", `${Math.round(b.top - f.top + h)}px`);
    city?.resize(W, H, devicePixelRatio); s.resize();
    if (H < 480 && W > H) end();      // a phone on its side: the frame of the page's picture lies under the fold
  }
  /** another shape of the page (a tablet that is turned): another end view. Late in the flight it would be a jump, so the page fades in instead */
  async function resized() {
    const v = await s.resolvePage(), k = JSON.stringify(v); if (state === "out" || state === "over") return; const other = k !== shape;
    if (other && me.t > 9 && state !== "wait") return end(true); home = v; shape = k; measure();
  }

  // ---- one picture
  const km = (v) => (v < 0.9995 ? `${Math.round(v * 1000)} m` : v < 9.95 ? `${v.toFixed(1)} km` : `${(v < 1000 ? Math.round(v) : v < 10000 ? Math.round(v / 10) * 10 : Math.round(v / 100) * 100).toLocaleString("en-US")} km`);
  function draw(t, dt) {
    const p = at(t), q = p.place, c = p.view, toCity = p.city > 0;
    if (toCity && city) {
      // by day one rises through thin cloud and morning haze, where the satellite picture is coarser than the screen. By night the streets are the picture: a little cloud, less moonlight and
      // more lamps, fine lines of light on black ground
      const k = q.h / H, lk = Math.log(p.km), over = s5(Math.log(0.25), Math.log(1.6), lk) * (1 - s5(Math.log(14), Math.log(120), lk)), small = city.stats.tier === "phone", layer = s5(Math.log(small ? 0.35 : 0.7), Math.log(small ? 1.2 : 2), lk) * (1 - s5(Math.log(9), Math.log(26), lk));
      city.set({ lights: (1 + 1.2 * over) * (1 - 0.35 * s5(Math.log(40), Math.log(90), lk) * (1 - s5(Math.log(150), Math.log(240), lk))), moonlight: 1 - 0.6 * over, clouds: day ? 1 + 0.45 * layer : 1 - 0.1 * over - 0.45 * s5(Math.log(7), Math.log(20), lk), mist: 2.5, cam: c.cam, fov: (2 * Math.atan(Math.tan((c.fov * D) / 2) / k)) / D, sx: (2 * q.cx) / W - 1, sy: 1 - (2 * q.cy) / H, day, exposure: 1.7, time: t + 30, ...window.introTune?.(p.km) }); city.render(hold);
    }
    if (canvas) { canvas.style.opacity = p.city; canvas.style.visibility = toCity && standing ? "" : "hidden"; }
    if (earth && p.km > HAND[0] * 0.97 && t > 5) s.fly(c, q, dt, t > 13.6);
    if (p.ring > 0) { const n = toCity && city ? city.project(LAB.lat, LAB.lon) : s.project(LAB.lat - 0.0027 * s5(20, 140, p.km), LAB.lon); ring.style.transform = `translate(${n.x.toFixed(1)}px, ${n.y.toFixed(1)}px)`; } ring.style.opacity = p.ring.toFixed(3);
    { const o = clamp(s5(14.2, END, t), 0.002, 0.996).toFixed(3); if (o !== ground) { ground = o; s.box.style.opacity = earthGround.style.opacity = o; } }      // only on these two: a value on the root would cost the style of the whole page in every picture. Not quite 1: at 1 the browser builds its layers anew, in the middle of the movement
    const text = km(p.km); if (text !== shown) alt.firstChild.data = shown = text;       // the letters, not the node: a new node costs the style of the whole page
    for (const [el, off] of [[title, t > 3.9], [ui, t > 14]]) if (off !== el.hasAttribute("data-off")) el.toggleAttribute("data-off", off); if (t > WORDS && state === "on") words();
  }
  /** The engine is shown, unseen, what it will have to draw, so that all its maps are on the chip in time */
  let full = false;
  async function rehearse() {
    for (const t of [7.8, 9, 10.4, END]) {
      const go = () => state !== "out" && state !== "over" && (hold || me.t < 6.6); if (!go()) return; const p = at(t); s.fly(p.view, p.place, 0);
      for (let i = 0, n = 0; n < 4 && i < 200 && go(); i++) { await sleep(50); n = s.space.busy ? 0 : n + 1; if (go()) s.space.render(); }
    }
    full = true;
  }
  if (hold) window.introFilm = { at: (t) => at(t), full: () => full && craft, seek(t) { const dt = Math.max(0, t - me.t) * 1000; me.t = t; draw(t, dt); } };
  function frame(now) {
    raf = requestAnimationFrame(frame); const gap = last ? now - last : 16, dt = Math.min(100, gap); last = now;
    // a device that cannot keep up (under 27 pictures a second) gets fewer pixels, step by step. Only when it stays under nine a second for a while the page comes
    if (gap < 1000) {
      count++; mean += (Math.min(gap, 300) - mean) * 0.1;
      if (mean > 37 && count - eased > 15) { eased = count; (me.t < 7.6 ? city : s)?.ease(); }
      late = mean > 110 ? late + 1 : 0; if (late > 25) return end();
    }
    // the Earth or the satellites are not there yet: the flight slows down before it needs them
    const stop = !earth ? [5.6, 7.2] : !craft ? [10.5, 11.5] : null, k = stop ? clamp((stop[1] - me.t) / (stop[1] - stop[0])) : 1; if (k < 0.12) { waited += dt; if (waited > 6000) return end(); }
    me.t = Math.min(END, me.t + (dt / 1000) * rate * k); draw(me.t, dt);
    if (me.t >= END) { state = "over"; giveBack(); clean(true); }
  }
  /** the poster is up: a line fills with what has arrived. One has come for the flight, so it gets the time it needs. Only when it would take longer than PATIENCE the page comes, and that is known after six seconds */
  async function waiting() {
    const limit = replay || new URLSearchParams(location.search).has("intro") ? 2 * PATIENCE : PATIENCE, first = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? performance.now(), from = performance.now(); let up = replay ? 0 : from - first, then = from, there = 0;
    while (state === "wait") {
      await sleep(100); const now = performance.now(), got = city?.stats.got ?? 0; if (!document.hidden) up += now - then; then = now; if (got === 1) there ||= now;
      ui.style.setProperty("--load", (0.1 + 0.6 * got + (there ? 0.3 * (1 - Math.exp((there - now) / 700)) : 0)).toFixed(3));
      if (!hold && state === "wait" && (up > limit || (up > 6000 && city && got < 1 && ((1 - got) / Math.max(got, 0.02)) * (now - first) > limit - up))) return end();
    }
  }

  // ---- getting ready
  let fast = hold || replay, files = null;
  const coarse = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 900;
  /** the satellites, only into the cache of the browser: 0.8 MB */
  const craftFiles = () => (files ??= Promise.all((coarse ? ["craft.js", "optical-1.bin", "sar-1.bin", "foil-m.webp"] : ["craft.js", "optical-0.bin", "sar-0.bin", "foil.webp"]).map((f) => fetch(new URL("../../craft/" + f + (f.endsWith(".js") ? new URL(import.meta.url).search : ""), import.meta.url)).then((r) => r.blob()).catch(() => {}))));
  /** a fast line: city.bin (188 KB, asked for by _includes/scripts.html) was here within 1.2 s. Then the satellites are fetched at once */
  const quick = () => { const r = performance.getEntriesByType("resource").find((x) => x.name.includes("/city.bin")); fast ||= r?.responseEnd > 0 && r.responseEnd - r.startTime < 1200; if (fast && home.optical.on) craftFiles(); };
  try {
    if (!canRender()) throw new Error("no");
    if (replay) { poster.loading = "eager"; await poster.decode().catch(() => {}); }
    film.append(s.layer); s.pilot({ area: film, later: true });
    canvas = document.createElement("canvas"); canvas.setAttribute("aria-hidden", "true"); canvas.className = "film-city"; canvas.style.visibility = "hidden"; film.append(canvas); root.dataset.intro = hold ? "on" : "wait"; waiting();
    home = await s.resolvePage(); shape = JSON.stringify(home); if (state !== "wait") return; measure(); if (state !== "wait") return;
    canvas.addEventListener("city:lost", end); const sized = new ResizeObserver(() => state !== "out" && state !== "over" && resized()); sized.observe(film); off.push(() => sized.disconnect());
    await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 300); });      // the poster is painted first: to open a graphics context holds the page for a moment
    quick(); city = await createCity(canvas, { tier: "auto", preserve: hold, auto: !hold }); if (state !== "wait") return void city?.dispose(); me.city = city; measure();
    draw(0, 0);
    // the city is needed first, then the Earth (at 7 s), then the satellites (at 11 s). On a fast line everything is made before it starts, so that nothing stutters. On a slow one it starts
    // without the satellites: their files come during the flight, and they are made at its highest point, where the picture hardly moves
    const gone = () => state === "out" || state === "over", heavy = home.optical.on;
    const earthly = (async () => {
      while (state === "wait" && city.stats.got < 1) await sleep(20); if (gone()) return; quick(); s.make(true); s.ready.then((x) => { if (!x) end(); });
      while (!s.space && !gone()) await sleep(20); if (gone()) return; s.layer.firstElementChild?.addEventListener("space:lost", end, { once: true }); if (fast && heavy) s.craftWanted(); await s.space.ready; if (!gone()) { earth = true; rehearse(); }
    })();
    const both = earthly.then(async () => {
      if (gone()) return; if (!heavy) return void (craft = true);
      if (!fast) { await craftFiles(); while (me.t < 9.8 && !gone()) await sleep(40); if (gone()) return; }
      await s.craftWanted(); craft = true;
    }); both.catch(() => end());
    await city.ready; if (state !== "wait") return; standing = true; draw(0, 0);      // until now the poster: an empty canvas would be black
    await Promise.race([fast ? both : earthly, sleep(fast ? 2600 : 900)]); await sleep(40); if (state !== "wait") return;      // what makes the picture stand still for a moment is over before it moves
    while (document.hidden) await sleep(200); if (scrollY > SWIPE) return end();
    state = "on"; root.dataset.intro = "on"; begun = performance.now(); try { sessionStorage.setItem("flown", "yes"); } catch { /* private window */ }
    if (!hold) raf = requestAnimationFrame(frame);
  } catch (e) { if (e.message !== "no") console.warn("intro:", e.message); if (state === "wait") end(); }
}
