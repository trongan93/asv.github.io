// Figure "find-ships": the visitor's eye against a threshold (_includes/figures/find-ships.html).
//
// <place>.bin holds, for every water pixel at least 5 dB above the mean of the ring around it (guard window 61 x 61, background 101 x 101 pixels),
// the distance to the last such pixel (7 bits a byte, 128 = goes on) and one byte v: score = 4 + (v - 1) / 8 dB.
// Boxes and curve are computed here: pixels above the threshold that are at most 5 pixels apart belong together.

import { canvas, soon, tokens } from "../parts/figure.js";

const W = 1200, H = 800, LOW = 5, HIGH = 35, FAR = 5;
const { min, max, abs, hypot, round, floor, PI } = Math;
const clamp = (x, a, b) => min(max(x, a), b);
const YOU = "#ffffff", BOX = "#9cc3e6", EDGE = "rgba(5, 6, 8, .75)";     // on the picture; the same in both versions
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const unpack = (bytes) => {
  const at = [], db = new Float32Array(W * H);
  for (let i = 0, p = -1; i < bytes.length;) {
    let gap = 0, shift = 0, b;
    do { b = bytes[i++]; gap |= (b & 127) << shift; shift += 7; } while (b & 128);
    p += gap + 1;
    at.push(p); db[p] = 4 + (bytes[i++] - 1) / 8;
  }
  at.sort((a, b) => db[b] - db[a]);                     // the brightest first
  return { at, db };
};

// groups of neighbouring pixels, grown from the brightest pixel down. Stops at the threshold t; counts holds the number of groups on the way
const groups = ({ at, db }, t, counts) => {
  const parent = new Int32Array(W * H).fill(-1), root = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  let n = 0, k = 0;
  for (; k < at.length && db[at[k]] >= t; k++) {
    const p = at[k], x = p % W, y = floor(p / W);
    parent[p] = p; n++;
    for (let v = max(0, y - FAR); v <= min(H - 1, y + FAR); v++) for (let u = max(0, x - FAR); u <= min(W - 1, x + FAR); u++) {
      const q = v * W + u;
      if (q === p || parent[q] < 0) continue;
      const a = root(q), b = root(p);
      if (a !== b) { n--; if (db[a] > db[b] || (db[a] === db[b] && a < b)) parent[b] = a; else parent[a] = b; }   // the brightest pixel names the group
    }
    if (counts) counts.push([db[p], n]);
  }
  return counts ?? at.slice(0, k).reduce((boxes, p) => {
    const r = root(p), x = p % W, y = floor(p / W), b = boxes.get(r);
    if (b) { b.x0 = min(b.x0, x); b.x1 = max(b.x1, x); b.y0 = min(b.y0, y); b.y1 = max(b.y1, y); } else boxes.set(r, { key: r, x0: x, x1: x, y0: y, y1: y });
    return boxes;
  }, new Map());
};

export async function mount(el, { reduced, state, save }) {
  const $ = (s) => el.querySelector(s), $$ = (s) => [...el.querySelectorAll(s)];
  const stage = $(".fig-stage"), layer = $(".ships-layer"), slider = $("[type=range]"), go = $(".ships-go"), undo = $("[data-undo]");
  const out = Object.fromEntries($$("[data-out]").map((e) => [e.dataset.out, e])), radio = (name) => $$(`[name^=ships-${name}]`);

  // ---- the address: kaohsiung_135_optical_m1a2b3c4d = place, threshold in tenths (detector on), picture, marks (x and y, two digits of base 36 each)
  const wish = state.split("_"), number = wish.find((s) => /^\d{2,3}$/.test(s)), dots = wish.find((s) => /^m([0-9a-z]{4})+$/.test(s));
  let place = wish.includes("kaohsiung") ? "kaohsiung" : "taichung", inside = wish.includes("optical") && place === "taichung" ? "optical" : "radar";
  let on = !!number, t = number ? clamp(number / 10, LOW, HIGH) : 13;
  const kept = { [place]: dots ? dots.slice(1).match(/.{4}/g).map((d) => ({ x: min(parseInt(d.slice(0, 2), 36), W - 1), y: min(parseInt(d.slice(2), 36), H - 1), born: 0 })) : [] };
  const marks = () => (kept[place] ??= []);
  const tell = () => save([place !== "taichung" && place, on && String(round(t * 10)), inside === "optical" && inside, marks().length && `m${marks().slice(0, 60).map((m) => [m.x, m.y].map((v) => round(v).toString(36).padStart(2, "0")).join("")).join("")}`].filter(Boolean).join("_"));

  // ---- pictures and numbers
  const first = layer.querySelector("img");
  first.loading = "eager";
  await first.decode();
  const type = first.currentSrc.match(/avif|webp/)[0], loaded = {}, data = {};
  const load = (name, kind) => (loaded[`${name}-${kind}`] ??= (async () => {
    const img = name === "taichung" && kind === "radar" ? first : Object.assign(new Image(), { src: `${el.dataset.path}${name}-${kind}.${type}`, alt: "" });
    await img.decode();
    return img;
  })());
  const numbers = (name) => (data[name] ??= (async () => {
    const answer = await fetch(`${el.dataset.numbers}${name}.bin`);
    if (!answer.ok) throw new Error(`${name}.bin ${answer.status}`);
    const d = unpack(new Uint8Array(await answer.arrayBuffer())), steps = groups(d, LOW, []);
    d.curve = [];
    for (let v = LOW, k = 0; v <= HIGH; v += .25) d.curve.push([v, 0]);
    for (const c of d.curve) { let lo = 0, hi = steps.length; while (lo < hi) { const m = (lo + hi) >> 1; if (steps[m][0] >= c[0]) lo = m + 1; else hi = m; } c[1] = lo ? steps[lo - 1][1] : 0; }
    d.top = Math.max(...d.curve.map((c) => c[1]));
    return d;
  })());
  let now = null, boxes = new Map(), going = [], picture = first;

  let order = 0;
  const show = async () => {
    const mine = ++order, [img, d] = await Promise.all([load(place, inside), numbers(place)]);
    if (mine !== order) return;
    const sheet = img.closest("picture") ?? img;
    if (layer.lastElementChild !== sheet) {
      for (const old of layer.children) { clearTimeout(old.leave); old.leave = setTimeout(() => old.remove(), 600); }
      layer.append(sheet);
      clearTimeout(sheet.leave);
      if (!reduced) sheet.animate({ opacity: [0, 1] }, { duration: 420, easing: "ease-out" });
    }
    picture = img;
    if (now !== d) { now = d; boxes = new Map(); going = []; aim = strongest(); }
    detect();
  };
  const strongest = () => { const p = now.at[0]; return { x: p % W, y: floor(p / W) }; };

  // ---- the detector
  const detect = () => {
    if (!now) return;
    const found = groups(now, t), time = performance.now();
    if (on) {
      for (const [key, b] of found) b.born = boxes.get(key)?.born ?? (boxes.size ? time : 0);
      for (const [key, b] of boxes) if (!found.has(key)) going.push({ ...b, gone: time });
      boxes = found;
    } else boxes = new Map();
    const hit = (m, b) => m.x >= b.x0 - 8 && m.x <= b.x1 + 8 && m.y >= b.y0 - 8 && m.y <= b.y1 + 8;
    let both = 0;
    const seen = new Set();
    for (const m of marks()) m.met = false;
    for (const b of boxes.values()) { b.met = false; for (const m of marks()) if (hit(m, b)) { b.met = m.met = true; seen.add(b); } }
    both = seen.size;
    const mine = marks().length, step = on ? "both" : mine ? "marks" : "ask";
    $$("[data-when]").forEach((e) => (e.hidden = !({ on, off: !on }[e.dataset.when] ?? e.dataset.when === step)));
    Object.entries({ marks: mine, both, you: marks().filter((m) => !m.met).length, box: boxes.size - both, n: found.size, t: `${t % 1 ? t.toFixed(1) : t} dB` }).forEach(([k, v]) => (out[k].textContent = v));
    const times = 10 ** (t / 10), x = times < 10 ? times.toFixed(1) : times < 100 ? round(times) : round(times / 10) * 10;
    out.times.innerHTML = `周圍海面的 ${x} 倍 <span lang="en">${x} times the sea around it</span>`;
    slider.value = t;
    slider.setAttribute("aria-valuetext", `${t} dB，${found.size} 處 found`);
    go.setAttribute("aria-pressed", on);
    go.classList.toggle("f", !on);
    undo.disabled = !mine;
    el.toggleAttribute("data-on", on);
    draw(); curve(); loupe();
    tell();
  };

  // ---- drawing on the picture
  let aim = { x: 660, y: 497 }, over = null, keys = false;
  const draw = canvas($(".fig-stage canvas"), (c, w) => {
    const k = w / W, time = performance.now(), small = w < 500, R = small ? 10 : 12, least = small ? 6 : 8;
    let busy = false;
    const line = (path, colour, wide = 1.25, alpha = 1) => { c.globalAlpha = alpha; c.strokeStyle = EDGE; c.lineWidth = wide + 1.75; c.stroke(path); c.strokeStyle = colour; c.lineWidth = wide; c.stroke(path); c.globalAlpha = 1; };
    const frame = (b, more = 0) => {
      const x = (b.x0 + b.x1 + 1) / 2 * k, y = (b.y0 + b.y1 + 1) / 2 * k, a = max(least, (b.x1 - b.x0 + 1) * k / 2 + least - 3) + more, d = max(least, (b.y1 - b.y0 + 1) * k / 2 + least - 3) + more, p = new Path2D();
      p.rect(round(x - a) + .5, round(y - d) + .5, round(2 * a), round(2 * d));
      return p;
    };
    going = going.filter((b) => time - b.gone < 220);
    for (const b of going) { busy = true; line(frame(b, (time - b.gone) / 60), BOX, 1, 1 - (time - b.gone) / 220); }
    for (const b of boxes.values()) {
      const age = reduced ? 1 : clamp((time - b.born) / 420, 0, 1);
      if (age < 1) busy = true;
      line(frame(b, (1 - age) ** 2 * 3), age < .5 ? "#e6f1fb" : BOX, age < 1 ? 1.75 : 1.25);
    }
    for (const m of marks()) {
      const age = reduced ? 1 : clamp((time - m.born) / 260, 0, 1), p = new Path2D();
      if (age < 1) busy = true;
      p.arc((m.x + .5) * k, (m.y + .5) * k, R + (1 - age) ** 3 * 14, 0, 2 * PI);
      line(p, YOU, 1.5, .3 + .7 * age);
    }
    // where a click would set the mark
    if (over && !marks().some((m) => near(m, over, k))) { const p = new Path2D(); p.arc((over.x + .5) * k, (over.y + .5) * k, R, 0, 2 * PI); line(p, YOU, 1, .5); }
    if (keys) { const x = (aim.x + .5) * k, y = (aim.y + .5) * k, p = new Path2D(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { p.moveTo(x + a * 17, y + b * 17); p.lineTo(x + a * 27, y + b * 27); } line(p, YOU, 1.5); }
    if (busy) again();
  });
  const again = soon(() => draw());

  // ---- close-up: 23 x 23 pixels around the aim; those above the threshold are outlined
  const loupe = canvas($(".ships-loupe canvas"), (c, w) => {
    if (!now) return;
    const N = 23, s = w / N, x0 = clamp(round(aim.x) - 11, 0, W - N), y0 = clamp(round(aim.y) - 11, 0, H - N), f = picture.naturalWidth / W;
    c.imageSmoothingEnabled = false;
    c.drawImage(picture, x0 * f, y0 * f, N * f, N * f, 0, 0, w, w);
    const inn = (x, y) => x >= 0 && y >= 0 && x < W && y < H && now.db[y * W + x] >= t, p = new Path2D();
    for (let y = y0; y < y0 + N; y++) for (let x = x0; x < x0 + N; x++) {
      if (!inn(x, y)) continue;
      const a = (x - x0) * s, b = (y - y0) * s;
      if (!inn(x - 1, y)) { p.moveTo(a, b); p.lineTo(a, b + s); }
      if (!inn(x + 1, y)) { p.moveTo(a + s, b); p.lineTo(a + s, b + s); }
      if (!inn(x, y - 1)) { p.moveTo(a, b); p.lineTo(a + s, b); }
      if (!inn(x, y + 1)) { p.moveTo(a, b + s); p.lineTo(a + s, b + s); }
    }
    c.strokeStyle = BOX; c.lineWidth = 1.5; c.stroke(p);
    let best = 0;
    for (let y = round(aim.y) - 3; y <= aim.y + 3; y++) for (let x = round(aim.x) - 3; x <= aim.x + 3; x++) if (x >= 0 && y >= 0 && x < W && y < H) best = max(best, now.db[y * W + x]);
    out.here.textContent = best ? `+${best.toFixed(0)} dB` : "< 5 dB";
  });

  // ---- how many boxes at each threshold; the slider lies on it
  const curve = canvas($(".ships-curve canvas"), (c, w, h) => {
    if (!now) return;
    const ink = tokens(el), left = 6, right = w - 6, foot = h - 24, X = (v) => left + (v - LOW) / (HIGH - LOW) * (right - left), top = Math.sqrt(now.top * 1.04), Y = (n) => foot - Math.sqrt(n) / top * (foot - 8);   // a square-root scale
    c.font = `400 13px ${getComputedStyle(el).fontFamily}`; c.lineWidth = 1; c.textAlign = "right";
    for (const n of [25, 100, 225]) { const y = round(Y(n)) + .5; if (y < 14) continue; c.strokeStyle = ink.hl; c.beginPath(); c.moveTo(left, y); c.lineTo(right, y); c.stroke(); c.fillStyle = ink.low; c.fillText(n, right, y - 5); }
    c.strokeStyle = ink.hl2; c.beginPath(); c.moveTo(left, foot + .5); c.lineTo(right, foot + .5);
    for (let v = LOW; v <= HIGH; v++) { c.moveTo(round(X(v)) + .5, foot); c.lineTo(round(X(v)) + .5, foot + (v % 5 ? 3 : 6)); }
    c.stroke();
    c.fillStyle = ink.low;
    for (let v = LOW; v <= HIGH; v += w < 360 ? 10 : 5) { c.textAlign = v === LOW ? "left" : v === HIGH ? "right" : "center"; c.fillText(v === HIGH ? `${v} dB` : v, v === LOW ? left - 1 : v === HIGH ? right + 1 : X(v), h - 3); }
    const path = (from) => { c.beginPath(); now.curve.forEach(([v, n], i) => { if (v < from - .13) return; c.lineTo(X(v), Y(n)); }); };
    // what passes at this threshold
    if (on) { path(t); c.lineTo(right, foot); c.lineTo(X(t), foot); c.fillStyle = ink.ac; c.globalAlpha = .14; c.fill(); c.globalAlpha = 1; }
    c.lineJoin = "round"; c.strokeStyle = on ? ink.mid : ink.low; c.lineWidth = 1.25; path(LOW); c.stroke();
    // the visitor's marks, each at the threshold where it would be lost
    for (const m of marks()) { const v = peak(m); if (!v) continue; const x = X(clamp(v, LOW, HIGH)); c.strokeStyle = v >= t || !on ? ink.ink : ink.low; c.lineWidth = 1.25; c.beginPath(); c.arc(x, foot - 7, 3.5, 0, 2 * PI); c.stroke(); }
    const x = X(t), n = now.curve[clamp(round((t - LOW) * 4), 0, now.curve.length - 1)][1];
    c.strokeStyle = c.fillStyle = on ? ink.ac : ink.mid; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, foot + 6); c.stroke();
    c.beginPath(); c.arc(x, Y(n), 4, 0, 2 * PI); c.fill();
    c.beginPath(); c.moveTo(x - 6, 0); c.lineTo(x + 6, 0); c.lineTo(x, 8); c.fill();
  });
  const peak = (m) => { let v = 0; for (let y = round(m.y) - 4; y <= m.y + 4; y++) for (let x = round(m.x) - 4; x <= m.x + 4; x++) if (x >= 0 && y >= 0 && x < W && y < H) v = max(v, now.db[y * W + x]); return v; };

  // ---- marking: a click close to a bright point takes that point
  const near = (m, p, k) => hypot(m.x - p.x, m.y - p.y) * k < 15;
  const point = (e) => { const b = stage.getBoundingClientRect(), k = b.width / W; return { x: clamp((e.clientX - b.left) / k, 0, W - 1), y: clamp((e.clientY - b.top) / k, 0, H - 1), k }; };
  const snap = (p) => {
    const far = (matchMedia("(pointer: coarse)").matches ? 24 : 15) / p.k;
    let best = null, most = 0;
    if (now) for (const i of now.at) {
      if (now.db[i] < 9) break;
      const x = i % W, y = floor(i / W), d = hypot(x - p.x, y - p.y);
      if (d > far) continue;
      const v = now.db[i] * (1 - .5 * d / far);
      if (v > most) { most = v; best = { x, y }; }
    }
    if (!best) return { x: round(p.x), y: round(p.y) };
    // to the middle of the bright spot, not only to its brightest pixel
    const floor10 = now.db[best.y * W + best.x] - 10;
    let sx = 0, sy = 0, s = 0;
    for (let y = max(0, best.y - 9); y <= min(H - 1, best.y + 9); y++) for (let x = max(0, best.x - 9); x <= min(W - 1, best.x + 9); x++) if (now.db[y * W + x] > floor10) { sx += x; sy += y; s++; }
    return { x: round(sx / s), y: round(sy / s), bright: true };
  };
  const mark = (p, k) => {
    const spot = snap({ ...p, k }), old = marks().findIndex((m) => near(m, p, k) || near(m, spot, k));
    if (old >= 0) marks().splice(old, 1); else marks().push({ ...spot, born: performance.now() });
    aim = spot; over = null;
    detect();
  };
  stage.tabIndex = 0;
  stage.addEventListener("click", (e) => { if (!now) return; keys = false; const p = point(e); mark(p, p.k); });
  stage.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" || !now) return; const p = point(e), s = snap(p); over = s.bright ? s : null; aim = over ?? { x: p.x, y: p.y }; keys = false; draw(); loupe(); });
  stage.addEventListener("pointerleave", () => { over = null; draw(); });
  stage.addEventListener("focus", () => { keys = stage.matches(":focus-visible"); draw(); });
  stage.addEventListener("blur", () => { keys = false; draw(); });
  stage.addEventListener("keydown", (e) => {
    const a = ARROWS[e.key], far = e.shiftKey ? 48 : 8;
    if (!now) return;
    if (a) { keys = true; aim = { x: clamp(aim.x + a[0] * far, 0, W - 1), y: clamp(aim.y + a[1] * far, 0, H - 1) }; draw(); loupe(); }
    else if (e.key === "Enter" || e.key === " ") mark(aim, stage.clientWidth / W);
    else return;
    e.preventDefault();
  });

  // ---- controls
  slider.addEventListener("input", () => { t = +slider.value; on = true; detect(); });
  go.addEventListener("click", () => { on = !on; detect(); });
  undo.addEventListener("click", () => { marks().pop(); detect(); });
  const label = () => {
    radio("place").forEach((i) => { i.checked = i.value === place; if (i.checked) for (const lang of ["zh", "en"]) $(`[data-name=${lang}]`).textContent = i.dataset[lang]; });
    radio("in").forEach((i) => (i.checked = i.value === inside));
    $$("[data-only]").forEach((e) => (e.hidden = e.dataset.only !== place));
    $$("[data-in]").forEach((e) => (e.hidden = e.dataset.in !== inside));
  };
  el.addEventListener("change", (e) => {
    if (e.target.name?.startsWith("ships-place")) { place = e.target.value; inside = "radar"; }
    else if (e.target.name?.startsWith("ships-in")) inside = e.target.value;
    else return;
    label(); show();
  });

  label();
  await show();
  return {
    theme() { curve(); },
    reset() { place = "taichung"; inside = "radar"; on = false; t = 13; for (const k in kept) kept[k] = []; label(); show(); },
  };
}
