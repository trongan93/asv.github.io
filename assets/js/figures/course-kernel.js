// Course drawing "digital image processing": a 3 x 3 window on a small picture, nine products, one new pixel; the whole result beside it.
// The picture is Guishan Island (Sentinel-2, 11 October 2026), 20 x 20 pixels. Pixels outside it repeat the edge.

import { sheet, svg, tag, two, foot, opening, wide, canvas, soon, clamp, round } from "./course-parts.js";

const N = 20, IN = Uint8Array.from(atob("LDAwMjIyMjI0Nzc0NDIwMDAvMDAtMDAyMjAyMjQ3NzQ0MjAvLy0vMC0vMDAwMDI0Nzk3NDU0Mi8sLC0wKiwvLy8wMDI0Ojw5NDIyLyosLS8yLy8vLy8tLTRCU1VDNTAtKiotLy0sLSwtLC0wQmFzbGNhUzUqKiovJio8QDIwLzVTcHBfV2qDXS8qLzAnLEd8aFE8R2FhX19NRXmMMCUvMCwyNECPoIdzZVVJTVNFZZZFJy0wLzQ1LVWRjHllWU9PVU9dj4BXNzcwNDlAQlFVdXyDpaeFbHWMtLdoTzI1NDAqLFd3irfo6Menm5G66JhqMjIvLCMeLTxbg5uYd1dRda23fF8yMCwpJicpKiknKR8bFRYjNTw5PDQyLCknJSEhIRgUFRUUFBUZISw1NDQpISUeFhUXGxwcGRUWGyEpMDc0NCofIR8bGxodHRsYGB0lKjA1NTQyLyMbIyopIx8cGh0hJi0wMjU3NTAtJhsiMC8nIh8fJywtMDI0NTkyMi0mISUtLykjISMpLDIyNDQ1OQ=="), (c) => c.charCodeAt(0));
const FILTERS = {
  blur: { zh: "模糊", en: "Blur ÷ 9", k: [1, 1, 1, 1, 1, 1, 1, 1, 1], by: 9 },
  sharpen: { zh: "銳化", en: "Sharpen", k: [0, -1, 0, -1, 5, -1, 0, -1, 0], by: 1 },
  edges: { zh: "邊緣", en: "Edges", k: [-1, -1, -1, -1, 8, -1, -1, -1, -1], by: 1 },
};
const START = { x: 14, y: 7 };
const pixel = (x, y) => IN[clamp(y, 0, N - 1) * N + clamp(x, 0, N - 1)];
const WIDE = { w: 500, h: 188, a: [1, 1, 186], b: [313, 1, 186], mid: [208, 52, 28] };
const TALL = { w: 340, h: 156, a: [1, 1, 154], b: [185, 1, 154] };

export function mount(el, { reduced, state, save }) {
  const told = /^([a-z]+)_(\d+)-(\d+)$/.exec(state);
  let name = told && FILTERS[told[1]] ? told[1] : "edges", at = told ? { x: +told[2], y: +told[3] } : { ...START };
  let g, s, parts, result = new Uint8Array(N * N);
  const sum = (x, y) => { const { k, by } = FILTERS[name]; let t = 0; for (let i = 0; i < 9; i++) t += k[i] * pixel(x + i % 3 - 1, y + (i / 3 | 0) - 1); return t / by; };
  const compute = () => { for (let i = 0; i < N * N; i++) result[i] = clamp(round(sum(i % N, i / N | 0)), 0, 255); };
  const tell = () => save(name === "edges" && at.x === START.x && at.y === START.y ? "" : `${name}_${at.x}-${at.y}`);

  // every pixel is a whole number of screen pixels or one more, never blurred
  const grid = (data) => (c, w) => {
    const m = c.canvas.width, edge = (i) => round(i * m / N);
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = data()[y * N + x]; c.fillStyle = `rgb(${v} ${v} ${v})`; c.fillRect(edge(x), edge(y), edge(x + 1) - edge(x), edge(y + 1) - edge(y)); }
    c.fillStyle = "rgb(128 128 128 / .2)";
    for (let i = 1; i < N; i++) { c.fillRect(edge(i), 0, 1, m); c.fillRect(0, edge(i), m, 1); }
  };

  const { out } = foot(el, two("移動方框", "Move the window"), "");
  const paint = () => {
    const [ax, ay, aw] = g.a, [bx, by, bw] = g.b, u = aw / N, v = bw / N, wx = ax + (at.x - 1) * u, wy = ay + (at.y - 1) * u, ox = bx + at.x * v, oy = by + at.y * v;
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1]], join = (x, y, e, X, Y, E) => corners.map(([a, b]) => `M${(x + a * e).toFixed(1)} ${(y + b * e).toFixed(1)}L${(X + a * E).toFixed(1)} ${(Y + b * E).toFixed(1)}`).join("");
    let rays;
    if (g.mid) {
      const [mx, my, cell] = g.mid;
      rays = join(wx, wy, 3 * u, mx, my, 3 * cell) + join(mx, my, 3 * cell, ox, oy, v);
      // black or white, whichever is clearer: they change over at a luminance of 0.18, so that both have at least 4.5 : 1
      parts.cells.forEach(({ rect, word }, i) => { const p = pixel(at.x + i % 3 - 1, at.y + (i / 3 | 0) - 1); rect.setAttribute("fill", `rgb(${p} ${p} ${p})`); word.textContent = p; word.style.color = p > 117 ? "#000" : "#fff"; });
    } else rays = join(wx, wy, 3 * u, ox, oy, v);
    parts.rays.setAttribute("d", rays); parts.over.setAttribute("d", rays);
    parts.window.setAttribute("transform", `translate(${wx.toFixed(1)} ${wy.toFixed(1)})`);
    parts.pixel.setAttribute("transform", `translate(${ox.toFixed(1)} ${oy.toFixed(1)})`);
    s.place(parts.grip, wx + 1.5 * u, wy + 1.5 * u);
    const value = result[at.y * N + at.x];
    out.innerHTML = `${two("新的像素", "New pixel")} <b>${value}</b>`;
    parts.grip.setAttribute("aria-valuenow", value);
    parts.grip.setAttribute("aria-valuetext", `${at.x + 1}, ${at.y + 1}: ${value}`);
  };
  const update = soon(paint);
  const to = (x, y) => { x = clamp(round(x), 1, N - 2); y = clamp(round(y), 1, N - 2); if (x === at.x && y === at.y) return; at.x = x; at.y = y; update(); };

  function build(narrow) {
    g = narrow ? TALL : WIDE;
    s = sheet(el, g.w, g.h);
    const [ax, ay, aw] = g.a, [bx, by, bw] = g.b, u = aw / N, v = bw / N;
    const picture = (x, y, w, data) => { const c = tag("canvas", "pixels"); s.place(c, x, y); c.style.width = `${w / g.w * 100}%`; c.style.height = `${w / g.h * 100}%`; s.box.prepend(c); return canvas(c, grid(data)); };
    parts = { first: picture(ax, ay, aw, () => IN), second: picture(bx, by, bw, () => result), cells: [] };
    parts.rays = s.line("", "ray");
    // on the pictures the lines keep the light accent, in both versions of the site
    const clip = svg("clipPath", { id: "course-kernel-pics" }, s.svg);
    for (const [x, y, w] of [g.a, g.b]) svg("rect", { x, y, width: w, height: w }, clip);
    parts.over = s.line("", "ray"); parts.over.setAttribute("clip-path", "url(#course-kernel-pics)"); parts.over.dataset.dark = "true";
    if (g.mid) {
      const [mx, my, cell] = g.mid;
      for (let i = 0; i < 9; i++) { const x = mx + i % 3 * cell, y = my + (i / 3 | 0) * cell; parts.cells.push({ rect: svg("rect", { x, y, width: cell, height: cell, class: "cell" }, s.svg), word: s.word(x + cell / 2, y + cell / 2, "", "word--mid word--centre num") }); }
      svg("rect", { x: mx, y: my, width: 3 * cell, height: 3 * cell, class: "quiet" }, s.svg);
    }
    parts.window = svg("g", { class: "ac", "data-dark": "true" }, s.svg);
    svg("rect", { width: 3 * u, height: 3 * u, class: "pane" }, parts.window);
    parts.pixel = svg("g", { class: "ac", "data-dark": "true" }, s.svg);
    svg("rect", { width: v, height: v, class: "pane" }, parts.pixel);
    parts.grip = s.grip("方框的位置 Place of the window", [narrow ? 46 : 48, narrow ? 46 : 48], { from: () => ({ x: at.x * u, y: at.y * u }), to: (x, y) => to(x / u, y / u), step: u, end: tell });
    // a tap on either picture brings the window there
    s.box.addEventListener("click", (p) => { const q = s.at(p); if (p.target === parts.grip || q.y < ay || q.y > ay + aw) return; const x = q.x < ax + aw ? (q.x - ax) / u : q.x > bx ? (q.x - bx) / v : null; if (x !== null) { to(x - .5, (q.y - ay) / u - .5); tell(); } });
    paint();
  }

  compute();
  wide(el, 400, build);
  const row = tag("div", "kernels", "", null), buttons = {};
  row.setAttribute("role", "group"); row.setAttribute("aria-label", "濾鏡 Filter");
  for (const [id, f] of Object.entries(FILTERS)) {
    const b = tag("button", "kernel", `<span class="kernel-grid" aria-hidden="true">${f.k.map((n) => `<i>${String(n).replace("-", "−")}</i>`).join("")}</span><span class="kernel-name">${f.zh}<span lang="en">${f.en}</span></span>`, row);
    b.type = "button"; buttons[id] = b;
    b.addEventListener("click", () => { name = id; press(); compute(); parts.second(); update(); tell(); });
  }
  const press = () => { for (const id in buttons) buttons[id].setAttribute("aria-pressed", String(id === name)); };
  press();
  el.querySelector(".machine-area").append(row);

  if (!reduced && !told) opening(el, 2200, (t) => to(3 + (START.x - 3) * t, 4 + (START.y - 4) * t + 5 * Math.sin(Math.PI * t)));
  return { reset() { name = "edges"; press(); compute(); parts.second(); at = { ...START }; update(); } };
}
