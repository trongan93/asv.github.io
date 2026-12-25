// Figure "through-cloud": a lens over a cloudy optical picture shows the radar picture of the same place (_includes/figures/through-cloud.html).
//
// The layer in the lens is cut out by one circle. The divider is the same circle with an endless radius, so one becomes the other by bending its edge.
// Positions: at = centre of the lens in the picture, 0..1. pan = where the picture lies when it is larger than the stage. Both in one spring.

import { canvas, tokens } from "../parts/figure.js";

const KM = 16, GX = 640, GY = 400;                      // width of a picture in km; grid for the numbers
const { min, max, abs, hypot, round, exp, PI } = Math;
const clamp = (x, a, b) => min(max(x, a), b);
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export async function mount(el, { reduced, state, save }) {
  const $ = (s) => el.querySelector(s), $$ = (s) => [...el.querySelectorAll(s)];
  const stage = $(".fig-stage"), over = $(".cloud-over"), pans = $$(".cloud-pan"), lens = $(".cloud-lens"), grip = $(".cloud-grip"), what = $(".cloud-what"), km = $(".fig-km");
  const ring = $(".cloud-ring"), divide = $(".cloud-divide"), rings = $$(".cloud-ring circle"), axis = Object.fromEntries($$("[data-axis]").map((i) => [i.dataset.axis, i]));
  const buttons = $$("[data-place]"), read = $(".cloud-read"), out = Object.fromEntries($$("[data-out]").map((e) => [e.dataset.out, e]));
  const spot = (button, name) => button.dataset[name].split(",").map((x) => x / 100);
  const first = buttons[0].dataset.place;

  // ---- the address: place_clear_line_55-29, each part only if it differs from the start
  const wish = state.split("_");
  let place = buttons.find((b) => wish.includes(b.dataset.place))?.dataset.place ?? first;
  let inside = wish.includes("clear") ? "clear" : "radar", shape = wish.includes("line") ? "line" : "lens", moved = false;
  const button = () => buttons.find((b) => b.dataset.place === place);
  const told = wish.map((w) => /^(\d+)-(\d+)$/.exec(w)).find(Boolean);
  const tell = () => save([place !== first && place, inside === "clear" && "clear", shape === "line" && "line", moved && `${round(at.x * 100)}-${round(at.y * 100)}`].filter(Boolean).join("_"));

  // ---- pictures
  const images = pans.map((pan) => pan.querySelector("img"));
  images.forEach((img) => (img.loading = "eager"));
  await Promise.all(images.map((img) => img.decode()));
  const type = images[0].currentSrc.match(/avif|webp/)[0], sets = {};
  const load = (name, kind) => ((sets[name] ??= {})[kind] ??= (async () => {
    const img = name === first && kind !== "clear" ? images[kind === "radar" ? 1 : 0] : Object.assign(new Image(), { src: `${el.dataset.path}${name}-${kind}.${type}`, alt: "" });
    await img.decode();
    return img;
  })());
  // what the pixels say: 640 x 400 numbers for each layer
  const grid = {};
  const numbers = async (name, kind) => {
    const img = await load(name, kind), g = (grid[name] ??= {});
    if (g[kind]) return;
    const c = Object.assign(document.createElement("canvas"), { width: GX, height: GY }).getContext("2d", { willReadFrequently: true });
    c.drawImage(img, 0, 0, GX, GY);
    const d = c.getImageData(0, 0, GX, GY).data, n = GX * GY, a = new Float32Array(n), white = kind === "optical" && new Uint8Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const R = d[j], G = d[j + 1], B = d[j + 2];
      // radar: back from the picture (-22 to 8 dB, power 1.15) to intensity. optical: brightness 0..1
      a[i] = kind === "radar" ? 10 ** (((G / 255) ** (1 / 1.15) * 30 - 22) / 10) : (.2126 * R + .7152 * G + .0722 * B) / 255;
      if (white) white[i] = max(R, G, B) - min(R, G, B) < 51;
    }
    g[kind] = a;
    if (white) g.white = white;
  };
  const cloud = (g, i) => g.white[i] && g.optical[i] > .4 && (!g.clear || g.optical[i] - g.clear[i] > .16);

  let order = 0;
  const show = async (name, kind) => {
    const mine = ++order;
    button().setAttribute("aria-busy", "true");
    const [under, top] = await Promise.all([load(name, "optical"), load(name, kind)]);
    buttons.forEach((b) => b.removeAttribute("aria-busy"));
    if (mine !== order) return;
    [under, top].forEach((img, i) => {
      const pan = pans[i], sheet = img.closest("picture") ?? img;
      clearTimeout(sheet.leave);
      if (pan.lastElementChild === sheet) return;
      for (const old of pan.children) { clearTimeout(old.leave); old.leave = setTimeout(() => old.remove(), 600); }
      pan.append(sheet);                                    // on top of what is there, then fades in
      clearTimeout(sheet.leave);
      if (!reduced) sheet.animate({ opacity: [0, 1] }, { duration: 420, easing: "ease-out" });
    });
    trace();
    await Promise.all(["optical", "radar", "clear"].map((k) => numbers(name, k)));
    trace(); words();
  };

  // ---- size of things
  let w = 0, h = 0, P = 1, Q = 1, r0 = 100, size = 1;
  const at = { x: 0, y: 0, vx: 0, vy: 0 }, pan = { x: 0, y: 0, vx: 0, vy: 0 }, goal = { x: 0, y: 0, px: 0, py: 0 };
  let bend = shape === "line" ? 1 : 0, lift = 0, big = 1, pace = 13;
  const radius = () => r0 * big * (1 + .035 * lift);
  const rim = (room) => min(r0 * size * 1.34, room * .36);
  const inPan = (x, y) => [clamp(x, w - P, 0), clamp(y, h - Q, 0)];
  // the picture moves only as far as the lens needs it to stay on the stage
  const follow = () => {
    const mx = rim(w), my = rim(h);
    [goal.px, goal.py] = inPan(clamp(goal.px, mx - goal.x * P, w - mx - goal.x * P), clamp(goal.py, my - goal.y * Q, h - my - goal.y * Q));
  };
  const measure = () => {
    const mid = P > 1 ? [(w / 2 - pan.x) / P, (h / 2 - pan.y) / Q] : [goal.x, .5];
    w = stage.clientWidth; h = stage.clientHeight;
    const k = max(w / 1600, h / 1000);
    P = 1600 * k; Q = 1000 * k;
    r0 = clamp(min(w, h) * .26, 78, 170);
    [goal.px, goal.py] = inPan(w / 2 - mid[0] * P, h / 2 - mid[1] * Q);
    follow();
    pan.x = goal.px; pan.y = goal.py;
    for (const p of pans) { p.style.width = `${P}px`; p.style.height = `${Q}px`; }
    km.style.width = `${2 / KM * P}px`;
    paint();
  };

  // ---- drawing
  const paint = () => {
    const r = radius(), x = at.x * P + pan.x, y = at.y * Q + pan.y, flat = bend > .9995;
    const R = r / max(1 - bend, 5e-4) ** 2, left = x - r * (1 - bend), cx = left + R;
    for (const p of pans) p.style.transform = `translate(${pan.x}px, ${pan.y}px)`;
    over.style.clipPath = flat ? `inset(0 0 0 ${x}px)` : `circle(${R}px at ${cx}px ${y}px)`;
    ring.style.display = flat ? "none" : "";
    rings.forEach((c) => { c.setAttribute("cx", cx); c.setAttribute("cy", y); });
    rings[0].setAttribute("r", R + 1); rings[1].setAttribute("r", R);
    divide.style.opacity = flat ? 1 : 0;
    if (flat) { divide.style.transform = `translateX(${x}px)`; divide.lastElementChild.style.transform = `translateY(${h}px)`; }
    lens.style.transform = `translate(${x}px, ${bend > .5 ? 0 : y}px)`;
    lens.style.setProperty("--r", `${r}px`);
    lens.style.setProperty("--bend", bend);
    // the name hangs on the lower rim; near the foot of the stage it changes to the upper one
    lens.toggleAttribute("data-high", bend < .5 && y + r > h - 22);
    lens.toggleAttribute("data-turned", bend >= .5 && x > w - 150);
    what.toggleAttribute("data-off", bend < .5 && x - r < 170 && y - r < 46);
    trace();
  };

  // the row of pixels through the centre of the lens, straight under the picture
  const mean = (a, i, j, n) => { let s = 0, k = 0; for (let y = max(0, j - n); y <= min(GY - 1, j + n); y++) for (let x = max(0, i - n); x <= min(GX - 1, i + n); x++) { s += a[y * GX + x]; k++; } return s / k; };
  const dB = (v) => 10 * Math.log10(v);
  const trace = canvas($(".cloud-trace canvas"), (c, W, H) => {
    const g = grid[place], ink = tokens(el), r = radius(), x = at.x * P + pan.x, half = H * .42;
    if (!g?.radar || !g.optical) return;
    const j = clamp(round(at.y * GY - .5), 0, GY - 1), step = 2, spots = [];
    for (let X = 0; X <= W; X += step) spots.push(clamp(((X - pan.x) / P * GX) | 0, 0, GX - 1));
    const lanes = [[g.optical, (v) => v, 6, half - 7], [g.radar, (v) => clamp((dB(v) + 21) / 22, 0, 1), half + 3, H - 7]];
    const open = bend > .5 ? [x, W] : [x - r, x + r];
    lanes.forEach(([a, scale, top, foot], lane) => {
      const Y = spots.map((i) => foot - scale(mean(a, i, j, 1)) * (foot - top));
      c.strokeStyle = ink.hl; c.lineWidth = 1;
      c.beginPath(); c.moveTo(0, round(foot) + .5); c.lineTo(W, round(foot) + .5); c.stroke();
      if (!lane) {
        c.fillStyle = ink.hl2; c.globalAlpha = .55; c.beginPath();
        spots.forEach((i, n) => cloud(g, j * GX + i) && c.rect(n * step, Y[n], step, foot - Y[n]));
        c.fill(); c.globalAlpha = 1;
      }
      const curve = (from, to) => { c.save(); c.beginPath(); c.rect(from, 0, to - from, H); c.clip(); c.beginPath(); Y.forEach((v, n) => c.lineTo(n * step, v)); c.stroke(); c.restore(); };
      c.lineJoin = "round";
      c.strokeStyle = ink.low; c.globalAlpha = lane ? .5 : .8; curve(0, open[0]); curve(open[1], W);
      c.globalAlpha = 1; c.lineWidth = 1.25; c.strokeStyle = lane ? ink.ac : ink.mid; curve(...open);
      const here = foot - scale(mean(a, clamp((at.x * GX) | 0, 0, GX - 1), j, 2)) * (foot - top);
      c.fillStyle = lane ? ink.ac : ink.ink; c.beginPath(); c.arc(x, here, 2.75, 0, 2 * PI); c.fill();
    });
    c.strokeStyle = ink.hl2; c.lineWidth = 1; c.beginPath();
    for (const X of bend > .5 ? [x] : open) { c.moveTo(round(X) + .5, 0); c.lineTo(round(X) + .5, H); }
    c.stroke();
    // the numbers stand under the lens
    read.style.transform = `translateX(${round(clamp(x - read.offsetWidth / 2, 0, W - read.offsetWidth))}px)`;
    const i = clamp((at.x * GX) | 0, 0, GX - 1), centre = j * GX + i;
    out.optical.textContent = `${round(mean(g.optical, i, j, 2) * 100)}%`;
    out.radar.textContent = `${dB(mean(g.radar, i, j, 2)).toFixed(0).replace("-", "−")} dB`;
    out.cloud.textContent = cloud(g, centre) ? "雲 Cloud" : "";
    read.dataset.ready = "";
  });

  // for the ear, and for the address: once the lens lies still
  let still;
  const words = () => {
    clearTimeout(still);
    still = setTimeout(() => {
      axis.x.value = at.x * 100; axis.y.value = at.y * 100;
      const values = `${out.cloud.textContent || "無雲 No cloud"}，光學 Optical ${out.optical.textContent}，雷達 Radar ${out.radar.textContent}`;
      axis.x.setAttribute("aria-valuetext", `${(at.x * KM).toFixed(1)} km，${values}`);
      axis.y.setAttribute("aria-valuetext", `${(at.y * KM / 1.6).toFixed(1)} km，${values}`);
      tell();
    }, 260);
  };

  // ---- motion: one loop, running only while something moves
  let loop = 0, last = 0, hold = null, slide = null;
  const wake = () => { if (loop) return; last = performance.now(); loop = requestAnimationFrame(tick); };
  const spring = (o, k, v, to, dt) => { const a = o[k] - to, q = o[v] + pace * a, e = exp(-pace * dt); o[k] = to + (a + q * dt) * e; o[v] = (o[v] - pace * q * dt) * e; return abs(o[k] - to) + abs(o[v]) * .05; };
  const ease = (from, to, dt, time) => (abs(to - from) < .0004 ? to : from + (to - from) * (1 - exp(-dt / time)));
  const tick = (now) => {
    const dt = clamp((now - last) / 1000, .001, .034);
    last = now; loop = 0;
    let busy = false;
    if (hold?.on) {
      // the lens lies exactly under the hand; only the gap left at the first touch closes softly
      hold.gx = ease(hold.gx, hold.tx, dt, .05); hold.gy = ease(hold.gy, hold.ty, dt, .06);
      busy = hold.gx !== hold.tx || hold.gy !== hold.ty;
      const x = clamp(hold.x + hold.gx, 0, w), y = clamp(hold.y + hold.gy, 0, h);
      // near an edge the picture comes along
      const push = (v, all) => { const m = min(r0 * 1.1, all * .24); return v < m ? ((m - v) / m) ** 2 : v > all - m ? -(((v - all + m) / m) ** 2) : 0; };
      const before = [pan.x, pan.y];
      [pan.x, pan.y] = inPan(pan.x + push(x, w) * 760 * dt, bend > .5 ? pan.y : pan.y + push(y, h) * 760 * dt);
      busy ||= before[0] !== pan.x || before[1] !== pan.y;
      at.x = clamp((x - pan.x) / P, 0, 1);
      if (bend < .5) at.y = clamp((y - pan.y) / Q, 0, 1);
      at.vx = at.vy = pan.vx = pan.vy = 0;
      Object.assign(goal, { x: at.x, y: at.y, px: pan.x, py: pan.y });
    } else if (slide) {
      const f = exp(-dt / .13);
      at.x = clamp(at.x + slide.x * dt / P, 0, 1); at.y = clamp(at.y + slide.y * dt / Q, 0, 1);
      slide.x *= f; slide.y *= f;
      Object.assign(goal, { x: at.x, y: at.y }); follow();
      spring(pan, "x", "vx", goal.px, dt); spring(pan, "y", "vy", goal.py, dt);
      if (hypot(slide.x, slide.y) < 6) slide = null;
      busy = true;
    } else {
      const far = spring(at, "x", "vx", goal.x, dt) * P + spring(at, "y", "vy", goal.y, dt) * Q + spring(pan, "x", "vx", goal.px, dt) + spring(pan, "y", "vy", goal.py, dt);
      if (far > .12) busy = true; else { Object.assign(at, { x: goal.x, y: goal.y, vx: 0, vy: 0 }); Object.assign(pan, { x: goal.px, y: goal.py, vx: 0, vy: 0 }); pace = 13; }
    }
    const l = lift, b = bend, s = big;
    lift = ease(lift, hold?.on ? 1 : 0, dt, .07); big = ease(big, size, dt, .05);
    const target = shape === "line" ? 1 : 0;
    bend = abs(target - bend) < .004 ? target : clamp(bend + Math.sign(target - bend) * dt / .46, 0, 1);
    if (reduced) { bend = target; big = size; }
    busy ||= l !== lift || b !== bend || s !== big;
    paint();
    if (busy) loop = requestAnimationFrame(tick); else words();
  };
  const go = (x, y) => {
    slide = null;
    goal.x = clamp(x, 0, 1); goal.y = clamp(y, 0, 1);
    follow();
    if (reduced) { at.x = goal.x; at.y = goal.y; pan.x = goal.px; pan.y = goal.py; }
    wake();
  };
  const used = () => { moved = true; arrive = null; pace = 13; el.dataset.used = el.dataset.armed = ""; clearTimeout(rest); };
  // some seconds after the last touch a finger on the lens scrolls the page again
  let rest;
  const calm = () => { clearTimeout(rest); rest = setTimeout(() => { if (!hold && !pinch) delete el.dataset.armed; }, 4000); };

  // ---- hand
  const point = (e) => { const b = stage.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const where = () => [at.x * P + pan.x, at.y * Q + pan.y];
  const edge = (e) => { if (bend || e.pointerType !== "mouse" || grip.contains(e.target)) return false; const [x, y] = point(e), [cx, cy] = where(); return abs(hypot(x - cx, y - cy) - radius()) < 7; };
  const fingers = new Map();
  let pinch = null;
  const grab = (e) => {
    const [x, y] = point(e), [cx, cy] = where(), on = bend > .5 ? abs(x - cx) < 24 : hypot(x - cx, y - cy) < radius() + 2 || grip.contains(e.target);
    Object.assign(hold, { on: true, x, y, gx: cx - x, gy: cy - y, tx: on ? cx - x : 0, ty: on ? cy - y : 0, seen: [[e.timeStamp, x, y]] });
    // above the finger, not under it
    if (e.pointerType === "touch" && bend < .5) hold.ty = min(hold.ty, -(radius() + 30));
    el.dataset.held = "";
    slide = null;
    used();
    wake();
  };
  stage.addEventListener("pointerdown", (e) => {
    if (e.button || pinch) return;
    fingers.set(e.pointerId, point(e));
    if (fingers.size === 2 && !bend) { const [a, b] = [...fingers.values()]; pinch = { d: hypot(a[0] - b[0], a[1] - b[1]), size }; hold = null; return; }
    hold = { id: e.pointerId, from: point(e), type: e.pointerType };
    if (edge(e)) hold.rim = true;
    if (e.pointerType === "mouse") { stage.setPointerCapture(e.pointerId); if (hold.rim) el.dataset.held = ""; else grab(e); axis.x.focus({ preventScroll: true }); }
  });
  stage.addEventListener("pointermove", (e) => {
    const [x, y] = point(e);
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [x, y]);
    if (pinch) { const [a, b] = [...fingers.values()]; size = clamp(pinch.size * hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, .6, 1.7); return wake(); }
    if (!hold) {
      // over the rim the pointer shows that the lens can be made larger
      const on = edge(e), [cx, cy] = where(), turn = (Math.atan2(y - cy, x - cx) / PI * 4 + 8.5) % 4 | 0;
      stage.style.cursor = lens.style.cursor = on ? ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"][turn] : "";
      return;
    }
    if (hold.id !== e.pointerId) return;
    if (hold.rim) { const [cx, cy] = where(); size = clamp(hypot(x - cx, y - cy) / r0, .6, 1.7); used(); return wake(); }
    if (!hold.on) {
      // a finger: up and down scrolls the page, sideways takes the lens along; once used, the lens goes every way with a finger on it
      const dx = x - hold.from[0], dy = y - hold.from[1];
      if (hypot(dx, dy) < 6 || !(abs(dx) > abs(dy) || ("armed" in el.dataset && lens.contains(e.target)))) return;
      stage.setPointerCapture(e.pointerId);
      grab(e);
    }
    hold.x = x; hold.y = y;
    hold.seen.push([e.timeStamp, x, y]);
    while (hold.seen.length > 2 && e.timeStamp - hold.seen[0][0] > 90) hold.seen.shift();
    wake();
  });
  const drop = (e) => {
    fingers.delete(e.pointerId);
    calm();
    if (pinch) { if (!fingers.size) { pinch = null; used(); } return; }
    if (!hold || hold.id !== e.pointerId) return;
    const was = hold;
    hold = null;
    delete el.dataset.held;
    if (was.on && hypot(was.gx - was.tx, was.gy - was.ty) > 1.5) go((was.x + was.tx - pan.x) / P, bend > .5 ? at.y : (was.y + was.ty - pan.y) / Q);
    else if (was.on && e.type === "pointerup" && !reduced) {
      // let go while moving: it slides a little further
      const [t, x, y] = was.seen[0], [t2, x2, y2] = was.seen.at(-1), dt = (t2 - t) / 1000, fresh = e.timeStamp - t2 < 60;
      const speed = dt > .01 && fresh ? hypot(x2 - x, y2 - y) / dt : 0;
      if (speed > 90) { const k = min(speed, 1500) / speed; slide = { x: (x2 - x) / dt * k, y: bend > .5 ? 0 : (y2 - y) / dt * k }; }
    } else if (!was.on && !was.rim && e.type === "pointerup") {
      const [x, y] = point(e);                              // a tap: the lens comes; on the lens itself it only answers
      used();
      if (lens.contains(e.target)) lift = 1; else go((x - pan.x) / P, bend > .5 ? at.y : (y - pan.y) / Q);
    }
    wake();
  };
  stage.addEventListener("pointerup", drop);
  stage.addEventListener("pointercancel", drop);
  stage.addEventListener("dragstart", (e) => e.preventDefault());

  // ---- keys: on either of the two sliders all four arrows work
  lens.addEventListener("keydown", (e) => {
    const a = ARROWS[e.key], far = e.shiftKey ? 64 : 14;
    if (a) { used(); go(goal.x + a[0] * far / P, goal.y + (bend > .5 ? 0 : a[1] * far / Q)); }
    else if (/^[+=-]$/.test(e.key)) { size = clamp(size * (e.key === "-" ? 1 / 1.12 : 1.12), .6, 1.7); used(); wake(); }
    else if (e.key === "Home") { used(); go(...spot(button(), "at")); }
    else return;
    e.preventDefault();
  });
  lens.addEventListener("input", (e) => { used(); go(axis.x.value / 100, axis.y.value / 100); });

  // ---- controls
  const label = () => {
    buttons.forEach((b) => b.setAttribute("aria-pressed", b.dataset.place === place));
    $$("[data-in]").forEach((s) => (s.hidden = s.dataset.in !== inside));
    $$("[name^=cloud-in]").forEach((i) => (i.checked = i.value === inside));
    $$("[name^=cloud-as]").forEach((i) => (i.checked = i.value === shape));
    for (const lang of ["zh", "en"]) { const s = $(`[data-name=${lang}]`); if (s) s.textContent = button().dataset[lang]; }
    el.dataset.shape = shape;
  };
  const choose = (name) => {
    if (name === place) return go(...spot(button(), "at"));
    place = name; arrive = null; moved = false; pace = 8;
    label();
    go(...spot(button(), "at"));
    show(place, inside);
  };
  buttons.forEach((b) => {
    b.addEventListener("click", () => choose(b.dataset.place));
    for (const type of ["pointerenter", "focus"]) b.addEventListener(type, () => { load(b.dataset.place, "optical"); load(b.dataset.place, inside); }, { once: true });
  });
  el.addEventListener("change", (e) => {
    if (e.target.name.startsWith("cloud-in")) { inside = e.target.value; label(); show(place, inside); }
    if (e.target.name.startsWith("cloud-as")) { shape = e.target.value; label(); wake(); }
  });

  // ---- start
  const [x, y] = told ? [told[1] / 100, told[2] / 100] : spot(button(), "at");
  moved = !!told;
  let arrive = !state && !reduced ? spot(button(), "from") : null;
  Object.assign(goal, { x: arrive?.[0] ?? x, y: arrive?.[1] ?? y });
  Object.assign(at, { x: goal.x, y: goal.y });
  label();
  lens.style.left = lens.style.top = 0;
  new ResizeObserver(measure).observe(stage);
  measure();
  show(place, inside);
  if (arrive) {
    // seen for the first time: the lens slides to where the cloud hides most
    const seen = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; seen.disconnect(); if (arrive) { arrive = null; pace = 3.2; go(x, y); } }, { threshold: .7 });
    seen.observe(stage);
  }

  return {
    theme: trace,
    show(on) { if (!on) delete el.dataset.armed; },
    reset() {
      place = first; inside = "radar"; shape = "lens"; size = 1; moved = false; arrive = null; pace = 8;
      label();
      go(...spot(button(), "at"));
      show(place, inside);
    },
  };
}
