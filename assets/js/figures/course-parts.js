// Shared by the drawings of the courses (course-*.js): the sheet, the hand, small moves.
//
// A drawing is an <svg> of w x h units that fills its box, so lines keep their 1.25 px at every size, and words in HTML
// over it, so letters keep theirs. What can be taken by hand is drawn in the accent colour, nothing else at rest.
// Each module exports mount(el, { reduced, state, save }) for ../parts/figure.js; `el` is the <figure> of _includes/course-drawing.html.

export { soon, canvas } from "../parts/figure.js";

const NS = "http://www.w3.org/2000/svg";
export const { min, max, abs, round, floor, sin, cos, sqrt, PI } = Math;
export const clamp = (x, a, b) => min(max(x, a), b);
export const one = (x) => round(x * 10) / 10;

export const svg = (name, attributes, parent) => { const e = document.createElementNS(NS, name); for (const k in attributes) e.setAttribute(k, attributes[k]); parent?.append(e); return e; };
export const tag = (name, className, content, parent) => { const e = document.createElement(name); if (className) e.className = className; if (content) e.innerHTML = content; parent?.append(e); return e; };
export const two = (zh, en) => `${zh} <span lang="en">${en}</span>`;

/** An empty sheet in place of the still picture: { box, svg, line(d, class), word(x, y, html, class), grip(...), at(event) } */
export function sheet(el, w, h) {
  const area = el.querySelector(".machine-area"), box = tag("div", "machine-draw"), old = area.querySelector(".machine-draw");
  box.style.setProperty("--w", w); box.style.setProperty("--h", h);
  const root = svg("svg", { viewBox: `0 0 ${w} ${h}`, "aria-hidden": "true" }, box);
  if (el.dataset.drawn === undefined) { el.dataset.drawn = ""; area.replaceChildren(box); } else old.replaceWith(box);
  const place = (e, x, y) => { e.style.left = `${one(x / w * 1000) / 10}%`; e.style.top = `${one(y / h * 1000) / 10}%`; };
  return {
    box, svg: root, w, h, place,
    scale: () => box.clientWidth / w,
    line: (d, className = "", parent = root) => svg("path", { d, class: className }, parent),
    word: (x, y, content, className = "") => { const e = tag("span", `word ${className}`, content, box); place(e, x, y); return e; },
    at: (e) => { const r = box.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * w, y: (e.clientY - r.top) / r.height * h }; },
    /** something to take hold of: a transparent box over what is drawn, a slider for the keyboard */
    grip(name, size, move) {
      const e = tag("div", "grip", "", box);
      e.tabIndex = 0; e.setAttribute("role", "slider"); e.setAttribute("aria-label", name);
      if (size) { e.style.width = `${size[0] / w * 100}%`; e.style.height = `${size[1] / h * 100}%`; }
      return hand(e, this, move);
    },
  };
}

const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** Drag and arrow keys for one element. from() -> where the thing is; to(x, y) puts it there, in units; step = one press of an arrow key.
 *  axis "x": up and down stays with the page, as scrolling. */
export function hand(e, sheet, { from, to, step = 1, axis, start, end }) {
  let id = null, origin, home, held;
  e.dataset.axis = axis ?? "xy";
  e.addEventListener("pointerdown", (p) => {
    if (p.button || id !== null) return;
    id = p.pointerId; origin = sheet.at(p); home = from(); held = p.pointerType !== "touch" || !axis;
    e.setPointerCapture(id); start?.(p);
    if (held) e.dataset.held = "";
  });
  e.addEventListener("pointermove", (p) => {
    if (p.pointerId !== id) return;
    const q = sheet.at(p), dx = q.x - origin.x, dy = q.y - origin.y;
    if (!held) { if (abs(dx) * sheet.scale() < 7) return; held = true; e.dataset.held = ""; origin = q; return; }
    to(home.x + dx, home.y + dy);
  });
  const stop = (p) => { if (p.pointerId !== id) return; id = null; delete e.dataset.held; end?.(); };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) e.addEventListener(type, stop);
  e.addEventListener("keydown", (k) => {
    const d = KEYS[k.key];
    if (!d || k.ctrlKey || k.metaKey || k.altKey) return;
    k.preventDefault(); start?.(k);
    const s = step * (k.shiftKey ? 5 : 1), at = from();
    axis === "x" ? to(at.x + (d[0] - d[1]) * s, at.y) : to(at.x + d[0] * s, at.y + d[1] * s);
    end?.();
  });
  return e;
}

/** A short run when the drawing is first seen, so that one sees what it does; the first touch ends it. step(0..1) */
export function opening(el, ms, step) {
  let raf = 0, done = false;
  const stop = () => { if (done) return; done = true; cancelAnimationFrame(raf); eye.disconnect(); };
  const eye = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting || raf) return;
    const from = performance.now() + 250;
    const run = (now) => { const t = clamp((now - from) / ms, 0, 1); step(t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2); if (t < 1) raf = requestAnimationFrame(run); else stop(); };
    raf = requestAnimationFrame(run);
  }, { threshold: .7 });
  eye.observe(el);
  for (const type of ["pointerdown", "keydown", "input"]) el.addEventListener(type, stop, { capture: true, once: true });
  return stop;
}

/** calls draw(isNarrow) now and whenever the box of the drawing passes `width` */
export function wide(el, width, draw) {
  const area = el.querySelector(".machine-area");
  let was = area.clientWidth < width;
  draw(was);
  new ResizeObserver(() => { const now = area.clientWidth < width; if (area.clientWidth && now !== was) draw((was = now)); }).observe(area);
}

/** the line under a drawing: what to do at the left, what comes out at the right */
export function foot(el, left, right) {
  const f = el.querySelector(".machine-foot");
  f.replaceChildren(tag("div", "machine-hint", left));
  const out = tag("output", "machine-out", right, f);
  return { foot: f, out, hint: f.firstChild };
}
