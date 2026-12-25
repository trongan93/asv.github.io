// Course drawing "spacecraft dynamics and control": a satellite to push. A controller turns it back, and its error is drawn over time.
//
// Rigid body with three different moments of inertia (Euler's equations), attitude as a quaternion, both integrated with the
// classical Runge-Kutta method, 240 steps per second. Controller: torque = - Kp * attitude error - Kd * rate, natural frequency
// 2.2 rad/s, damping ratio set by the visitor. Without the controller the body keeps tumbling, as it does in space.

import { sheet, svg, tag, two, opening, clamp, max, min, abs, sin, cos, sqrt, PI, one } from "./course-parts.js";

const J = [1, 2.4, 1.8], FREQ = 2.2, STEP = 1 / 240, SPAN = 10, START = .3;
const W = 400, H = 256, CX = 200, CY = 98, SIZE = 58, BASE = 226, TALL = 42, LEFT = 0, RIGHT = 400;

// ---- vectors and quaternions [w, x, y, z]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
const unit = (q) => { const n = Math.hypot(...q); return q.map((v) => v / n); };
const turn = (axis, angle) => { const s = sin(angle / 2); return [cos(angle / 2), axis[0] * s, axis[1] * s, axis[2] * s]; };
const spin = (q, v) => { const u = [q[1], q[2], q[3]], t = cross(u, v).map((x) => 2 * x), c = cross(u, t); return v.map((x, i) => x + q[0] * t[i] + c[i]); };
const back = (q) => [q[0], -q[1], -q[2], -q[3]];

// ---- the body: x along the wings, z where the telescope looks
const A = .46, B = .46, C = .58, circle = (r, z) => Array.from({ length: 28 }, (_, i) => [r * cos(i / 14 * PI), r * sin(i / 14 * PI), z]);
const FACES = [[0, 1, 1], [0, -1, 1], [1, 1, 1], [1, -1, 1], [2, 1, 1], [2, -1, 1]].map(([axis, sign]) => {
  const h = [A, B, C], u = (axis + 1) % 3, v = (axis + 2) % 3, n = [0, 0, 0]; n[axis] = sign;
  return { n, p: [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => { const q = [0, 0, 0]; q[axis] = sign * h[axis]; q[u] = a * h[u]; q[v] = b * h[v]; return q; }) };
});
const LEAN = .5, wing = (x, v) => [x, v * cos(LEAN), v * sin(LEAN)];
const WINGS = [-1, 1].flatMap((side) => [0, 1, 2].map((k) => { const a = side * (.72 + k * .47), b = side * (.72 + k * .47 + .43); return { p: [wing(a, .42), wing(b, .42), wing(b, -.42), wing(a, -.42)], cells: [[wing(a, .14), wing(b, .14)], [wing(a, -.14), wing(b, -.14)], [wing((a + b) / 2, .42), wing((a + b) / 2, -.42)]] }; }));
const YOKES = [-1, 1].flatMap((side) => [[[side * A, 0, 0], wing(side * .72, .3)], [[side * A, 0, 0], wing(side * .72, -.3)]]);
const RINGS = [circle(.34, C), circle(.34, 1.1), circle(.26, 1.1)];
const CAMERA = mul(turn([1, 0, 0], .42), turn([0, 1, 0], -.72)), UP = spin(back(CAMERA), [0, 1, 0]), SIDEWAYS = spin(back(CAMERA), [1, 0, 0]), LOOK = [0, 0, 1];
const shot = ([x, y, z]) => { const k = SIZE * 9 / (9 - z); return [CX + x * k, CY - y * k]; };
const path = (points, close) => points.map((p, i) => { const [x, y] = shot(p); return `${i ? "L" : "M"}${one(x)} ${one(y)}`; }).join("") + (close ? "z" : "");
const hull = (points) => { // outline of the barrel
  const p = points.map(shot).sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())].map((q, i) => `${i ? "L" : "M"}${one(q[0])} ${one(q[1])}`).join("") + "z";
};

export function mount(el, { reduced, state, save }) {
  let zeta = clamp(+state || START, .05, 1.5), control = true;
  let q = [1, 0, 0, 0], w = [0, 0, 0], time = 0, curve = [], held = false, raf = 0, last = 0, rest = true, top = 60, seen = true;
  const s = sheet(el, W, H);

  // ---- physics
  const error = () => 2 * Math.acos(min(1, abs(q[0]))) * 180 / PI;
  const torque = (q, w) => { if (!control) return [0, 0, 0]; const side = q[0] < 0 ? -1 : 1; return J.map((j, i) => j * (-FREQ * FREQ * 2 * side * q[i + 1] - 2 * zeta * FREQ * w[i])); };
  const change = (q, w) => { const t = torque(q, w), g = cross(w, w.map((v, i) => v * J[i])); return [mul(q, [0, ...w]).map((v) => v / 2), J.map((j, i) => (t[i] - g[i]) / j)]; };
  const step = (dt) => {
    const add = ([a, b], k) => [q.map((v, i) => v + a[i] * k), w.map((v, i) => v + b[i] * k)];
    const k1 = change(q, w), k2 = change(...add(k1, dt / 2)), k3 = change(...add(k2, dt / 2)), k4 = change(...add(k3, dt));
    q = unit(q.map((v, i) => v + dt / 6 * (k1[0][i] + 2 * k2[0][i] + 2 * k3[0][i] + k4[0][i])));
    w = w.map((v, i) => v + dt / 6 * (k1[1][i] + 2 * k2[1][i] + 2 * k3[1][i] + k4[1][i]));
  };
  const advance = (dt) => { for (let t = 0; t < dt - 1e-9; t += STEP) { step(STEP); time += STEP; if (round240() % 8 === 0) curve.push([time, error()]); } };
  const round240 = () => Math.round(time / STEP);

  // ---- picture
  const ghost = s.line("", "quiet dash"), aim = s.line("", "quiet dash"), pool = Array.from({ length: 34 }, () => s.line("")), beam = s.line("", "ac"), arc = s.line("", "ac");
  let rule = ""; for (let t = 0; t <= SPAN * 4; t++) rule += `M${LEFT + t / 4 / SPAN * (RIGHT - LEFT)} ${BASE}v${t % 4 ? 3 : 6}`;
  s.line(rule, "quiet"); s.line(`M${LEFT} ${BASE}H${RIGHT}`, "thin");
  const trace = s.line("", "ac"), pen = svg("circle", { r: 2.6, class: "ac-fill" }, s.svg);
  s.word(0, H, "0", "word--low num"); const right = s.word(W, H, `${SPAN} s`, "word--low num word--end");
  const read = s.word(W, BASE - 10, "", "word--low word--end num on-sheet");
  const view = (p) => spin(CAMERA, spin(q, p)), still = (p) => spin(CAMERA, p);
  ghost.setAttribute("d", [...WINGS.flatMap(({ p }) => path(p.map(still), true)), ...FACES.filter((f) => still(f.n)[2] > 0).map((f) => path(f.p.map(still), true))].join(""));
  aim.setAttribute("d", path([[0, 0, 1.1], [0, 0, 2.35]].map(still)));

  function paint() {
    const list = [];
    const depth = (points) => points.reduce((sum, p) => sum + p[2], 0) / points.length;
    for (const f of FACES) { const p = f.p.map(view); if (view(f.n)[2] > .02) list.push([depth(p) + .02, path(p, true), "solid"]); }
    for (const { p, cells } of WINGS) { const v = p.map(view), z = depth(v); list.push([z, path(v, true), "solid"], [z + .001, cells.map((c) => path(c.map(view))).join(""), "thin"]); }
    for (const y of YOKES) { const v = y.map(view); list.push([depth(v), path(v), "quiet"]); }
    const rings = RINGS.map((r) => r.map(view)), front = view(LOOK)[2] > 0, z = depth([...rings[0], ...rings[1]]);
    list.push([z + (front ? .3 : -.3), hull([...rings[0], ...rings[1]]), "solid"]);
    if (front) list.push([z + .31, path(rings[1], true), "solid"], [z + .32, path(rings[2], true), "glass"]);
    list.sort((a, b) => a[0] - b[0]);
    pool.forEach((e, i) => { const it = list[i]; e.setAttribute("d", it ? it[1] : ""); if (it) e.setAttribute("class", it[2]); });
    // ---- where it looks, where it should look, and the angle between
    const now = error(), ray = [[0, 0, 1.1], [0, 0, 2.35]].map(view);
    beam.setAttribute("d", path(ray));
    beam.style.opacity = front || ray[1][2] > -.4 ? 1 : .45;
    const a = spin(q, LOOK), cosine = clamp(a[2], -1, 1), angle = Math.acos(cosine);
    arc.setAttribute("d", angle < .03 || angle > 3.1 ? "" : path(Array.from({ length: 17 }, (_, i) => { const t = i / 16, m = sin((1 - t) * angle) / sin(angle), n = sin(t * angle) / sin(angle); return still([a[0] * m, a[1] * m, a[2] * m + n].map((v) => v * 1.75)); })));
    ghost.style.opacity = aim.style.opacity = clamp((now - .6) / 6, 0, 1);
    // ---- the curve
    const from = max(0, time - SPAN), high = max(45, ...curve.map((c) => c[1])); top += (high - top) * (reduced ? 1 : .2);
    const at = ([t, e]) => [LEFT + (t - from) / SPAN * (RIGHT - LEFT), BASE - e / top * TALL];
    trace.setAttribute("d", curve.filter((c) => c[0] >= from).map((c, i) => { const [x, y] = at(c); return `${i ? "L" : "M"}${one(x)} ${one(y)}`; }).join(""));
    const [x, y] = at([time, now]); pen.setAttribute("cx", one(min(x, RIGHT))); pen.setAttribute("cy", one(y));
    read.innerHTML = `${two("誤差", "Error")} <b>${now < 9.95 ? now.toFixed(1) : now.toFixed(0)}°</b>`;
    right.textContent = `${one(from + SPAN)} s`;
    grip.setAttribute("aria-valuenow", now.toFixed(0)); grip.setAttribute("aria-valuetext", `誤差 error ${now.toFixed(1)}°`);
  }

  // ---- time
  const settled = () => control && error() < .4 && Math.hypot(...w) < .02;
  const frame = (now) => {
    raf = 0;
    const dt = min(.05, (now - last) / 1000 || 1 / 60); last = now;
    if (!held) advance(Math.round(dt / STEP) * STEP);
    if (curve.length > 1200) curve = curve.filter((c) => c[0] > time - SPAN);
    if (!held && settled() && time >= SPAN) rest = true;
    paint();
    if (!rest && seen) raf = requestAnimationFrame(frame);
  };
  const go = () => { rest = false; if (reduced && control) { while (time < SPAN) advance(.05); rest = true; paint(); return; } if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const fresh = () => { time = 0; curve = [[0, error()]]; };
  const push = (rate) => { const kick = spin(back(q), rate); w = w.map((v, i) => v + kick[i]); fresh(); go(); };

  // ---- hands
  let at, when, speed, key;
  const grip = s.grip("衛星：方向鍵推它 Satellite: push it with the arrow keys", [230, 130], {
    axis: "x", from: () => ({ x: 0, y: 0 }), step: 1,
    start: (e) => { key = e.type === "keydown"; at = { x: 0, y: 0 }; when = performance.now(); speed = [0, 0]; },
    to: (x, y) => {
      if (key) return push([0, 1, 2].map((i) => (UP[i] * x + SIDEWAYS[i] * y) * 1.6));
      const now = performance.now(), dx = (x - at.x) / 75, dy = (y - at.y) / 75, dt = max(.004, (now - when) / 1000);
      if (!held) { held = true; w = [0, 0, 0]; go(); }
      at = { x, y }; when = now;
      q = unit(mul(turn(UP, dx), mul(turn(SIDEWAYS, dy), q)));
      speed = speed.map((v, i) => v * .7 + .3 * clamp([dx, dy][i] / dt, -7, 7));
      fresh(); if (!raf) go();
    },
    end: () => { if (!held) return; held = false; if (performance.now() - when > 80) speed = [0, 0]; push([0, 1, 2].map((i) => UP[i] * speed[0] + SIDEWAYS[i] * speed[1])); },
  });
  s.place(grip, CX, CY);

  const line = el.querySelector(".machine-foot");
  line.innerHTML = `<label class="machine-range"><span>${two("阻尼", "Damping")} <b></b></span><input class="range" type="range" min="0.05" max="1.5" step="0.05" style="--n: 10"></label>`;
  const tools = tag("div", "machine-tools", `<button class="machine-act" type="button">${two("推一下", "Push")}</button><button class="machine-act machine-switch" type="button" role="switch"><i></i>${two("控制", "Control")}</button>`, s.box);
  const [pushing, onoff] = tools.querySelectorAll("button"), input = line.querySelector("input"), number = line.querySelector("b");
  const show = () => { input.value = zeta; number.textContent = zeta.toFixed(2); onoff.setAttribute("aria-checked", String(control)); input.disabled = !control; };
  const KICKS = [[2.6, 3.4, -.6], [-1.2, -4, 1.4], [3.4, .8, 2.2], [-2.8, 2.6, 1.8]]; let turnOf = 0;
  pushing.addEventListener("click", () => push(KICKS[turnOf++ % KICKS.length]));
  input.addEventListener("input", () => { zeta = +input.value; show(); save(zeta === START ? "" : String(zeta)); if (error() < 1) push([1.6, 2.6, -.4]); else { fresh(); go(); } });
  onoff.addEventListener("click", () => { control = !control; show(); if (!control && error() < 1) push([.25, .2, 3.2]); else { fresh(); go(); } });
  show(); fresh(); paint();

  if (reduced) push(KICKS[0]); else opening(el, 1, (t) => { if (t === 1) push(KICKS[0]); });
  return { show(on) { seen = on; if (on && !rest && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, reset() { zeta = START; control = true; show(); } };
}
