// Course drawing "deep learning": a window on a satellite picture, its 5 x 5 colours, and a network that says what the window holds.
// The network is real: 75 inputs, 10 and 6 nodes, 4 answers, 854 weights of 8 bits, trained for this page on Sentinel-2 pictures
// (targets from the cloud-free day and the radar picture of the same place). Every line shows what passes through it now;
// the accent shows where the chosen node has its value from (shares of w * x, passed back layer by layer).

import { sheet, svg, tag, two, foot, opening, wide, soon, clamp, round, abs, max, min, sqrt, one } from "./course-parts.js";

const PICTURE = new URL("../../img/courses/keelung.webp", import.meta.url).href, SIZE = 480, CELL = 13, N = 5, WIN = CELL * N;
const DIMS = [75, 10, 6, 4], SCALE = [.00902, .0123, .011261];
const NAMES = [["水面", "Water"], ["植生", "Vegetation"], ["建物", "Built-up"], ["雲", "Cloud"]];
const DATA = "/OsqCAP/yi4L8RcN3TgXJcjtyiu6GynBHQB/4QjVB/woD+fk4iYC/g4n2yACKN/13SvAAx/vLv5T4yLQ/gAj9PjY7iIDBhoi4ScgI/YD3ynECyH6NgU04CHF+e0v/OTW9i/xB/sc5SsgR/bo8iDlBwn0NAgj5ifFz/hOJvfT/B/kFQsg7hcuLQnx1yHhCAXfEhAc9hu0AfoXKOn62y8O6Bnt1yX+DeTj4ifCCym5GfhR6gb5F/wGEuH28zYG8h/50hf5FPfo/AzE4CreLuYa3AUECPoM7fnf8kABBSXu0gkKIf3c9Bm+6TQkIQEb3QrY8O8f1fvX5Cn2EBT/0iP4PAP/6RTg1hsv/hUd0h2/2vA6GwTcDCn9FAgO3hYDQeT30hjuDAkS9hQb3CClEAkZGQEJzT0E4CH01SsLBtfU4SO+Dye0JNxl6g78EPkDDOX+6TIR8DblwQUQBPvt/R3F3SzlN9Ub3//8BfsQ6ggF6Cno8Rni0RACGP3t9g7JvDIe/dYi5RQBBOoe6ALu8SbyDBf10A/sKOzu3RbZ1hkwxt0h5yXT0glBFgTxAyPxHREk3zUGK/4J2xDvKxEYteIU2yOhBwEWC9j1xSoQ3hP9xzwPG+ji1Q3PCjO/FN1d8BETFfwdBvYP7yYG5yroviv8Be/u4wDO1h/mHrMj7BwZBfwM9wsQ6jj8/CPjyxnoFPjn5wniyh8D2rEZ3SEO7+Ee+hQW6y3k9iEB1hrbFfX15w3w4AIDrcgX1zD71ghKJxUFCSPq+xczzxjmFPH67CcBM/DmrdsI4i3D+AE1DPXh1Sr23yEhvDsMIb3zxjHFAy2o+O585jQS9P4xBPcA4SHw7ysgxjoVC+j83xrYCxbKAcxA5DgD6QI6EQX/AS/yBRktyg8EFPDm4iHr+A7Z78Ua7C305u84Ghb1AzT1Axs30goMEOD14Rv0GQXr4c0l2THmvwBfMxj2AiHuCA040xv7Ev/v0C/1FADF1+oc9yPWt/xVZ/P9bD88T89GNggUH+f5JSzw3WTn8ckpG+0PUE/yq9jrKD3szv0WPyST8SJ/16/6Y1/kfNbp7zf9t8AKK9P+Y1oi0VD1PQkDHrrM/1lWNJzp4g9kreIQjn2lG8Badrll+MXYH38=";
const START = { x: 256, y: 168 }, LEVELS = 7;

// weights and biases, layer by layer
const net = (() => {
  const raw = Uint8Array.from(atob(DATA), (c) => c.charCodeAt(0)), b = new Int8Array(raw.buffer), layers = [];
  for (let l = 0, at = 0; l < 3; l++) {
    const n = DIMS[l], m = DIMS[l + 1];
    layers.push({ w: Float32Array.from(b.subarray(at, at + n * m), (v) => v * SCALE[l]), b: Float32Array.from(b.subarray(at + n * m, at + n * m + m), (v) => v * SCALE[l]) });
    at += n * m + m;
  }
  return layers;
})();
const value = DIMS.map((n) => new Float32Array(n)), share = new Float32Array(4);
function run() {
  net.forEach(({ w, b }, l) => {
    const from = value[l], to = value[l + 1], m = to.length;
    for (let j = 0; j < m; j++) { let z = b[j]; for (let i = 0; i < from.length; i++) z += from[i] * w[i * m + j]; to[j] = l < 2 ? max(z, 0) : z; }
  });
  const top = max(...value[3]); let sum = 0;
  for (let k = 0; k < 4; k++) sum += share[k] = Math.exp(value[3][k] - top);
  for (let k = 0; k < 4; k++) share[k] /= sum;
}

// what one line carries; the three colours of a cell go through one line
const ENDS = [25, 10, 6, 4];
const flow = (l, i, j, sign) => {
  const { w } = net[l], m = DIMS[l + 1], f = (n) => { const v = value[l][n] * w[n * m + j]; return sign ? max(v, 0) : abs(v); };
  return l ? f(i) : f(i * 3) + f(i * 3 + 1) + f(i * 3 + 2);
};

const WIDE = { w: 788, h: 304, pic: [2, 2, 300, 300, 0], grid: [366, 100, 18, 3], x: [530, 602, 664], gap: [29, 44, 72], mid: 152, r: 6.5, bar: 66 };
const TALL = { w: 340, h: 424, pic: [2, 2, 336, 210, 90], grid: [2, 276, 14, 2], x: [140, 187, 232], gap: [19, 30, 48], mid: 326, r: 5.5, bar: 60 };

export async function mount(el, { reduced, state, save }) {
  const img = Object.assign(new Image(), { src: PICTURE });
  await img.decode();
  const c = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE }).getContext("2d", { willReadFrequently: true });
  c.drawImage(img, 0, 0);
  const pixels = c.getImageData(0, 0, SIZE, SIZE).data, colours = new Float32Array(75);

  const told = /^(\d+)-(\d+)$/.exec(state), at = told ? { x: +told[1], y: +told[2] } : { ...START };
  let g, s, parts, nodes = [], chosen = null;

  const look = () => {
    const x0 = round(at.x), y0 = round(at.y);
    for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
      let a = 0, b = 0, d = 0;
      for (let y = y0 + r * CELL; y < y0 + (r + 1) * CELL; y++) for (let x = x0 + q * CELL, p = (y * SIZE + x) * 4; x < x0 + (q + 1) * CELL; x++, p += 4) { a += pixels[p]; b += pixels[p + 1]; d += pixels[p + 2]; }
      const n = (r * N + q) * 3, k = CELL * CELL * 255;
      colours[n] = a / k; colours[n + 1] = b / k; colours[n + 2] = d / k;
    }
    for (let i = 0; i < 75; i++) value[0][i] = colours[i] * 2 - 1;
    run();
  };

  const paint = () => {
    const best = share.indexOf(max(...share)), [cl, ck] = chosen ?? [3, best];
    // ---- shares of the value of the chosen node, back to the picture and on to the answers
    const lit = [0, 1, 2].map((l) => new Float32Array(ENDS[l] * ENDS[l + 1]));
    let part = new Float32Array(ENDS[cl]); part[ck] = 1;
    for (let l = cl - 1; l >= 0; l--) {
      const next = new Float32Array(ENDS[l]), m = ENDS[l + 1];
      for (let j = 0; j < m; j++) {
        if (!part[j]) continue;
        let sum = 0; for (let i = 0; i < ENDS[l]; i++) sum += flow(l, i, j, true);
        if (sum) for (let i = 0; i < ENDS[l]; i++) { const v = flow(l, i, j, true) / sum * part[j]; lit[l][i * m + j] = v; next[i] += v; }
      }
      part = next;
    }
    part = new Float32Array(ENDS[cl]); part[ck] = 1;
    for (let l = cl; l < 3; l++) {
      const next = new Float32Array(ENDS[l + 1]), m = ENDS[l + 1];
      for (let j = 0; j < m; j++) {
        let sum = 0; for (let i = 0; i < ENDS[l]; i++) sum += flow(l, i, j);
        if (sum) for (let i = 0; i < ENDS[l]; i++) if (part[i]) { const v = flow(l, i, j) / sum * part[i]; lit[l][i * m + j] = v; next[j] += v; }
      }
      part = next;
    }
    // ---- lines, sorted by strength into a few paths
    const plain = Array.from({ length: LEVELS }, () => []), bright = Array.from({ length: LEVELS }, () => []);
    for (let l = 0; l < 3; l++) {
      const m = ENDS[l + 1]; let top = 1e-6, high = max(1e-6, ...lit[l]); const f = [];
      for (let i = 0; i < ENDS[l]; i++) for (let j = 0; j < m; j++) { const v = flow(l, i, j); f.push(v); if (v > top) top = v; }
      for (let i = 0, n = 0; i < ENDS[l]; i++) for (let j = 0; j < m; j++, n++) {
        const [ax, ay] = nodes[l][i], [bx, by] = nodes[l + 1][j], d = `M${ax} ${ay}L${bx} ${by}`, q = lit[l][n] / high;
        if (q > .12) bright[min(LEVELS - 1, floorTo(q))].push(d); else plain[min(LEVELS - 1, floorTo(f[n] / top))].push(d);
      }
    }
    plain.forEach((d, i) => parts.plain[i].setAttribute("d", d.join("")));
    bright.forEach((d, i) => parts.bright[i].setAttribute("d", d.join("")));
    // ---- window, its colours, nodes, answers
    const [px, py, pw, , off] = g.pic, k = pw / SIZE, x = px + at.x * k, y = py + (at.y - off) * k, e = WIN * k, [gx, gy, cs, gp] = g.grid, ge = cs * N + gp * (N - 1);
    parts.window.setAttribute("transform", `translate(${one(x)} ${one(y)})`);
    const rays = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => `M${one(x + a * e)} ${one(y + b * e)}L${gx + a * ge} ${gy + b * ge}`).join("");
    parts.rays.setAttribute("d", rays); parts.over.setAttribute("d", rays);
    s.place(parts.grip, x + e / 2, y + e / 2);
    parts.cells.forEach((r, i) => r.setAttribute("fill", `rgb(${[0, 1, 2].map((n) => round(colours[i * 3 + n] * 255))})`));
    for (let l = 1; l < 4; l++) {
      const v = l < 3 ? value[l] : share, top = l < 3 ? max(1e-6, ...v) : 1;
      parts.dots[l].forEach((dot, i) => dot.setAttribute("r", one((g.r - 2) * sqrt(v[i] / top))));
    }
    parts.answers.forEach((a, i) => { a.per.textContent = `${round(share[i] * 100)}%`; a.word.toggleAttribute("data-on", i === best); a.per.toggleAttribute("data-on", i === best); a.bar.setAttribute("class", i === best ? "bar ac" : "bar"); a.bar.setAttribute("d", `M${a.x} ${a.y}h${one(max(.1, share[i] * g.bar))}`); });
    const n = nodes[cl][ck];
    parts.ring.setAttribute("cx", n[0]); parts.ring.setAttribute("cy", n[1]);
    parts.tip.hidden = !chosen || cl === 3;
    if (!parts.tip.hidden) { g === WIDE ? s.place(parts.tip, n[0] + g.r + 3, n[1]) : s.place(parts.tip, n[0], n[1] - g.r - 10); parts.tip.textContent = value[cl][ck].toFixed(2); }
    const text = `${NAMES[best].join(" ")} ${round(share[best] * 100)}%`;
    parts.grip.setAttribute("aria-valuetext", text);
    parts.grip.setAttribute("aria-valuenow", round(share[best] * 100));
  };
  const floorTo = (q) => Math.floor(q * LEVELS);
  const update = soon(() => { look(); paint(); });
  const limits = () => { const [, , , ph, off] = g.pic, k = g.pic[2] / SIZE; return [SIZE - WIN, off, off + ph / k - WIN]; };
  const to = (x, y) => { const [mx, a, b] = limits(); at.x = clamp(x, 0, mx); at.y = clamp(y, a, b); update(); };

  function build(narrow) {
    g = narrow ? TALL : WIDE; chosen = null;
    s = sheet(el, g.w, g.h);
    const [px, py, pw, ph, off] = g.pic, k = pw / SIZE, [gx, gy, cs, gp] = g.grid;
    const clip = svg("clipPath", { id: "course-net-pic" }, s.svg); svg("rect", { x: px, y: py, width: pw, height: ph, rx: 2 }, clip);
    svg("image", { href: PICTURE, x: px, y: one(py - off * k), width: pw, height: pw, "clip-path": "url(#course-net-pic)" }, s.svg);
    parts = { plain: [], bright: [], dots: [], answers: [] };
    parts.over = s.line("", "ray"); parts.over.setAttribute("clip-path", "url(#course-net-pic)"); parts.over.dataset.dark = "true";
    parts.rays = s.line("", "ray"); s.svg.prepend(parts.rays);
    for (let i = 0; i < LEVELS; i++) parts.plain.push(svg("path", { opacity: one((.05 + .4 * (i / LEVELS) ** 1.2) * 10) / 10 }, s.svg));
    for (let i = 0; i < LEVELS; i++) parts.bright.push(svg("path", { class: "ac", opacity: one((.3 + .7 * i / (LEVELS - 1)) * 10) / 10 }, s.svg));
    nodes = [Array.from({ length: 25 }, (_, i) => [gx + (i % N) * (cs + gp) + cs / 2, gy + (i / N | 0) * (cs + gp) + cs / 2]), ...[1, 2, 3].map((l) => Array.from({ length: DIMS[l] }, (_, i) => [g.x[l - 1], g.mid + (i - (DIMS[l] - 1) / 2) * g.gap[l - 1]]))];
    parts.cells = nodes[0].map(([x, y]) => svg("rect", { x: x - cs / 2, y: y - cs / 2, width: cs, height: cs, class: "cell" }, s.svg));
    for (let l = 1; l < 4; l++) {
      nodes[l].forEach(([x, y]) => svg("circle", { cx: x, cy: y, r: g.r, class: "node" }, s.svg));
      parts.dots[l] = nodes[l].map(([x, y]) => svg("circle", { cx: x, cy: y, r: 1, class: "dot" }, s.svg));
    }
    parts.ring = svg("circle", { r: g.r, class: "ac" }, s.svg);
    nodes[3].forEach(([x, y], i) => {
      const word = s.word(x + 15, y - 3, two(...NAMES[i]), "word--low answer");
      s.line(`M${x + 15} ${y + 5}h${g.bar}`, "thin");
      parts.answers.push({ word, per: s.word(x + 21 + g.bar, y + 6, "", "word--mid num answer"), bar: s.line("", "bar"), x: x + 15, y: y + 5 });
    });
    parts.window = svg("g", { class: "ac", "data-dark": "true" }, s.svg);
    const e = WIN * k;
    svg("rect", { width: e, height: e, class: "pane" }, parts.window);
    parts.tip = s.word(0, 0, "", `word--mid num on-sheet chip-tip ${narrow ? "word--centre" : ""}`);
    parts.grip = s.grip("方框的位置 Place of the window", [max(e, narrow ? 46 : 52), max(e, narrow ? 46 : 52)], { from: () => ({ x: at.x * k, y: at.y * k }), to: (x, y) => to(x / k, y / k), step: 8 * k, end: tell });
    // a tap on the picture brings the window there
    s.box.addEventListener("click", (p) => { const q = s.at(p); if (p.target !== parts.grip && q.x > px && q.x < px + pw && q.y > py && q.y < py + ph) { to((q.x - px) / k - WIN / 2, (q.y - py) / k + off - WIN / 2); tell(); } });
    // the node under the pointer
    const near = (p, reach) => { const q = s.at(p); let best = null, d = reach / s.scale(); for (let l = 1; l < 4; l++) nodes[l].forEach(([x, y], i) => { const e = Math.hypot(q.x - x, q.y - y); if (e < d) { d = e; best = [l, i]; } }); return best; };
    const choose = (n) => { if (String(n) === String(chosen)) return; chosen = n; paint(); };
    s.box.addEventListener("pointermove", (p) => p.pointerType === "mouse" && !p.buttons && choose(near(p, 14)));
    s.box.addEventListener("pointerleave", (p) => p.pointerType === "mouse" && choose(null));
    s.box.addEventListener("click", (p) => { const n = near(p, 20); if (p.pointerType !== "mouse") choose(String(n) === String(chosen) ? null : n); });
    to(at.x, at.y); look(); paint();
  }
  const tell = () => save(`${round(at.x)}-${round(at.y)}`);
  foot(el, two("移動方框，或指著節點", "Move the window, or point at a node"), two("854 個權重", "weights"));
  wide(el, 520, build);
  if (!reduced && !told) {
    const from = { x: 330, y: 20 }, mid = { x: 395, y: 170 };
    opening(el, 2600, (t) => { const u = 1 - t; to(u * u * from.x + 2 * u * t * mid.x + t * t * START.x, u * u * from.y + 2 * u * t * mid.y + t * t * START.y); });
  }
  return { reset() { to(START.x, START.y); } };
}
