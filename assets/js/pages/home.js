// Home page. As one scrolls, the opening tells what the lab works on, one theme after the other, and the sky behind goes to the view of each. Every theme has one thing to work by hand: the number of
// satellites, the borders between optical, radar and thermal, the side door, the port and its picture, the satellite on its orbit. Lab News: the picture belongs to the row pointed at.
import { stage } from "../scene/stage.js";
import { ease, mix, work } from "../scene/work.js";
import { draw as paint } from "../scene/tasks.js";

const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);

const opening = $(".opening"), box = $(".stage", opening), s = stage(opening), cells = $$(".theme"), sets = $$(".tool-set", opening), explore = $(".stage-explore", opening);
opening.append($("#sky").content.cloneNode(true));
const sky = $(".sky", opening), lines = Object.fromEntries($$("path[class]", $(".sky-lines", sky)).map((p) => [p.getAttribute("class"), p]));
const w = work($(".work", sky));                               // beams, pictures and targets over the scene: an idea of Ted-Hsu0630
const pen = w;                                                  // where w is a width
const names = cells.map((c) => c.dataset.theme), OBJECT = { "onboard-ai": "optical", "sar-fusion": "sar" };

// ---------------------------------------------------------------- showing a theme; "" is the first picture, with the name of the lab
let now = "", there = false, asked = 0;
const ways = $$(".story-nav [data-for]");
async function choose(id, { ms = 1300 } = {}) {
  if (!names.includes(id)) id = "";
  const mine = ++asked;
  opening.dataset.scene = id || "home";                      // site.js asks for this one when it starts the stage, before or after us
  now = id; there = false; sky.removeAttribute("data-on"); opening.toggleAttribute("data-themed", !!id); delete opening.dataset.touched;      // another view: nothing to put back
  for (const c of cells) c.toggleAttribute("data-now", c.dataset.theme === id);
  for (const a of ways) a.dataset.for === id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
  for (const t of sets) t.hidden = t.dataset.for !== id;
  explore.search = `?explore=${id ? OBJECT[id] ?? "earth" : "optical"}`;
  for (const k in tools) if (k !== id) tools[k].leave?.();
  tools[id]?.start?.();
  await s.go(id || "home", { ms });
  if (mine !== asked) return;
  there = true; sky.dataset.on = id || "home"; tools[id]?.arrive?.(); draw();
  const next = names[names.indexOf(id) + 1]; if (next && telling() && s.live) s.soon(next);      // its pictures of the ground go on the chip while nothing moves
}

// ---------------------------------------------------------------- lines and names over the picture
const at = (el, x, y) => { el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; };
const show = (el, yes) => el.toggleAttribute("data-shown", !!yes);
const tools = {};
let W = 0, H = 0, F = 0, gone = 0;                             // width and height of the picture, where the line of tools begins in it, and how much of it goes away under the header on a phone
function measure() {
  W = box.clientWidth; H = box.clientHeight; F = explore.parentNode.offsetTop - box.offsetTop; sky.style.top = `${box.offsetTop}px`; sky.style.height = `${H}px`; opening.style.setProperty("--above", `${box.offsetTop}px`);
  gone = pocket() ? Math.max(0, parseFloat(getComputedStyle(root).getPropertyValue("--head")) - parseFloat(getComputedStyle(opening).top) - box.offsetTop) : 0; explore.parentNode.style.setProperty("--f", `${F - gone}px`); roomy(true); draw();
}
/** on a phone the picture is as high as the first screen allows, and lower while the texts go by: the view stands in the middle of what is left of it */
function roomy(now) { s.room(gone ? clamp(menu.offsetHeight - box.getBoundingClientRect().top, 0, gone) : 0, W > 900 ? Infinity : 1, now); }
function draw() {
  if (document.documentElement.dataset.exploring !== undefined) return;
  const live = s.live && there; w.begin(W, H);
  for (const n in lines) if (!live || n !== tools[now]?.line) lines[n].setAttribute("d", "");      // on the way to another view there are none
  if (live) for (const e of $$(".sky-name--tag[data-shown], .not-scale[data-shown], .height-name[data-shown]", sky)) if (!tools[now]?.tags || (now !== "constellation" && e.dataset.band)) show(e, false);
  if (live) return void tools[now]?.draw?.(); $$("[data-shown]", sky).forEach((e) => show(e, false));
  if (!s.live) for (const g of hits) g.toggleAttribute("data-on", true);      // the still picture of the port, with all that was found in it
}
s.on("frame", draw); s.on("live", () => { if (now === "" || there) sky.dataset.on = now || "home"; draw(); });
{ const sized = new ResizeObserver(measure); sized.observe(box); sized.observe($(".opening-text", opening)); }      // the words over the picture grow when the letters of the page arrive

// ---- the first picture: the constellation at work. All satellites are shown at one scale, that of the constellation view. One finds something and calls the next, of another kind, to look at the same
// place; so it goes through what the lab works on (_data/home-tasks.yaml), and the name that the pointer rests on comes at once
/** the edge of the Earth in the picture at x, or null */
function limb(x) { let a = 0, b = H; if (!s.unproject(x, b - 1)) return null; for (let i = 0; i < 11; i++) { const m = (a + b) / 2; s.unproject(x, m) ? (b = m) : (a = m); } return b; }
/** the orbits: arcs round the middle of the Earth, through the satellites that share a height */
function orbits() {
  const xs = [W * 0.3, W * 0.6, W * 0.95], p = xs.map(limb); if (p.includes(null)) return;
  const [ax, bx, cx] = xs, [ay, by, cy] = p, d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)); if (Math.abs(d) < 1) return;
  const q = [ax * ax + ay * ay, bx * bx + by * by, cx * cx + cy * cy], x = (q[0] * (by - cy) + q[1] * (cy - ay) + q[2] * (ay - by)) / d, y = (q[0] * (cx - bx) + q[1] * (ax - cx) + q[2] * (bx - ax)) / d;
  for (const n of ["optical", "c3"]) { const o = s.place(n); if (o.on) w.arc(x, y, Math.hypot(o.x - x, o.y - y), W > 900 ? Math.PI * 1.5 - Math.asin(clamp((x - W * 0.5) / Math.hypot(o.x - x, o.y - y), -1, 1)) : Math.PI * 1.05, Math.PI * 1.95, "beam", 0.3); }
}
const tasks = $$(".tasks a", opening).map((el) => { const d = el.dataset, [lat, lon] = d.at.split(" ").map(Number); return { el, id: d.task, by: d.by.split(" "), lat, lon, km: +d.km, tone: d.tone, zh: d.sayZh, en: d.sayEn, name: [el.children[0].textContent, el.children[1].textContent] }; });
const TURN = 5.6, cards = $$(".result", sky);
for (const c of cards) { for (const e of ["pointerenter", "focus"]) c.addEventListener(e, () => (held = turn)); for (const e of ["pointerleave", "blur"]) c.addEventListener(e, () => (held = -1)); }
/** the result of the lab that belongs to the task: at the lower right over the tools, tied to the piece of ground */
function card(q, u) {
  let edge = null;
  const id = tasks[turn].id, big = clamp(H * 0.15, 88, 176), right = explore.getBoundingClientRect().right - box.getBoundingClientRect().left;
  for (const c of cards) { const mine = c.dataset.ofTask === id && W > 1150; if (c.hidden === mine) c.hidden = !mine; if (!mine) continue; c.style.setProperty("--big", `${big}px`); const x = right - c.offsetWidth, y = F - 12 - c.offsetHeight, k = ease(0.1, 0.2, u) * (held === turn ? 1 : 1 - ease(0.95, 1, u)); edge = { x, y }; at(c, x, y); c.style.opacity = k; w.path({ x: Math.min(q[2].x, x + c.offsetWidth - 20), y: q[2].y }, { x: x + (q[2].x > x ? Math.min(q[2].x - x, c.offsetWidth - 20) : 0), y }, "ink", 0.6 * k, []); }
  return edge;
} let turn = 0, since = 0, held = -1;
function pick(k, hold) { held = hold ? k : -1; if (k === turn && hold) return; turn = k; since = w.t; draw(); }
tasks.forEach((t, k) => { for (const e of ["pointerenter", "focus"]) t.el.addEventListener(e, () => pick(k, true)); for (const e of ["pointerleave", "blur"]) t.el.addEventListener(e, () => (held = -1)); });
tools[""] = {
  arrive() { since = w.t; noted = -1; },
  leave() { noted = -1; note.textContent = ""; for (const c of cards) c.hidden = true; },
  draw() {
    orbits(); ties(); if (W > 900) { label(["o2", "sar", "f1", "c4"], ["o2"]); show(scaled, false); }
    let u = w.moving ? (w.t - since) / TURN : 0.9; if (u >= 1) { if (held < 0) turn = (turn + 1) % tasks.length; since = w.t; u = 0; }
    tasks.forEach((t, k) => t.el.toggleAttribute("data-now", k === turn)); tell(turn, tasks); show(note, W > 900); const from = W * (W > 1150 ? 0.5 : 0.54), hint = $(".stage-hint", explore.parentNode) ?? explore, to = (hint.offsetWidth ? hint : explore).getBoundingClientRect().left - box.getBoundingClientRect().left; note.style.maxWidth = `${Math.min(W * 0.3, Math.max(150, to - from - 14))}px`; at(note, from, F - 14);
    tasks.forEach((t, k) => {
      const m = s.project(t.lat, t.lon); if (!m.visible) return; if (k !== turn) return void w.sight(m.x, m.y, t.tone, 0.55, 3);
      const q = place(t.lat, t.lon, W > 900 ? t.km : t.km * 1.25), [a, b] = t.by, here = ease(0.02, 0.1, u) * (1 - ease(0.95, 1, u)), one = ease(0.04, 0.12, u) * (1 - ease(0.42, 0.5, u)), two = ease(0.52, 0.6, u) * (1 - ease(0.93, 0.99, u));
      w.tile(q, t.tone, here); paint(w, t.id, q, t.tone, ease(0.12, 0.42, u), ease(0.58, 0.88, u), here);
      if (s.place(a).on) w.beam(lensOf(a), q, a === "sar" ? "radar" : a === "f1" ? "heat" : "beam", one * 0.85); if (s.place(b).on) w.beam(lensOf(b), q, b === "sar" ? "radar" : "beam", two * 0.85);
      // the first one calls the second
      const c = s.place(a), d = s.place(b), v = ease(0.4, 0.55, u); if (v > 0 && v < 1 && c.on && d.on) { w.path(c, d, "result", 0.9); w.spark(mix(c.x, d.x, v), mix(c.y, d.y, v), "result", 1, 3); }
      const edge = card(q, u), low = Math.max(...q.map((p) => p.y)), top = Math.min(...q.map((p) => p.y)); w.label(m.x, low + 34 > F - (W > 900 ? 14 : 50) || (edge && low + 34 > edge.y && Math.max(m.x + 120, q[2].x) > edge.x) ? top - 18 : low + 20, ...t.name, t.tone, here, "middle");
    });
  },
};

// ---- on-board AI: the side door, and what lies behind it
// The board opens into the kinds of processor that the lab works with (_data/onboard-hardware.yaml), one after the other at work: pictures go in, results come out. Chips that stand
// over the satellite are an idea of Ted-Hsu0630
const door = $("[data-door]", opening), parts = $$("[data-part]", sky), memory = parts.at(-1), hw = $(".hw", sky), head = $(".hw-head", hw), chips = $$(".chip-card", hw), listed = $$(".hw--list .chip-card"), CHIP = 3.6;
let chip = 0, chipSince = 0, chipHeld = 0;                      // which is at work, since when, and until when it stays
function turnTo(k, hold = 0) { chipHeld = hold ? w.t + hold : 0; chip = k; chipSince = w.t; [...chips, ...listed].forEach((c, n) => { const i = n % chips.length; c.toggleAttribute("data-lit", i === k); c.toggleAttribute("data-with", i === 0 && k === 1); }); $$("[data-say]", hw).forEach((e, i) => (e.hidden = i !== k)); }
chips.forEach((c, k) => { for (const e of ["pointerenter", "focus"]) c.addEventListener(e, () => { turnTo(k, Infinity); draw(); }); for (const e of ["pointerleave", "blur"]) c.addEventListener(e, () => { chipHeld = 0; chipSince = w.t; }); c.addEventListener("click", () => { turnTo(k, 12); draw(); }); });
turnTo(0);
/** a dot on its way along a line of several points; t from 0 to 1 */
function along(points, t) { const l = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y)); let r = t * l.reduce((a, b) => a + b, 0), i = 0; while (i < l.length - 1 && r > l[i]) r -= l[i++]; const q = l[i] ? clamp(r / l[i], 0, 1) : 0; return { x: mix(points[i].x, points[i + 1].x, q), y: mix(points[i].y, points[i + 1].y, q) }; }
tools["onboard-ai"] = {
  line: "line",
  start() { this.label(true); turnTo(0); memory.removeAttribute("data-lit"); },
  /** the tracks between the board in the satellite and the chips, and what runs along them */
  board(x, y, eye) {
    const grid = hw.querySelector(".hw-chips"), mid = x + hw.offsetWidth / 2, top = y + head.offsetHeight, u = w.t - chipSince, on = w.moving ? ease(0, 0.35, u) : 1;
    const box = chips.map((c) => ({ x: x + grid.offsetLeft + c.offsetLeft, y: y + grid.offsetTop + c.offsetTop, w: c.offsetWidth, h: c.offsetHeight }));
    const way = (b, o) => { const left = b.x < mid, y = b.y + b.h / 2 + o; return [{ x: mid + o, y: top }, { x: mid + o, y }, { x: left ? b.x + b.w : b.x, y }]; };
    box.forEach((b, k) => { for (const o of [-3, 3]) w.line(way(b, o), k === chip ? (o < 0 ? "beam" : "result") : "ink", k === chip ? 0.35 + 0.6 * on : 0.28, k === chip ? 1.4 : 1); });
    w.sight(eye.x, eye.y, "beam", 0.9, 4);
    if (!w.moving) return;
    const go = way(box[chip], -3), back = way(box[chip], 3).reverse(), entry = { x: x + head.offsetLeft + head.offsetWidth, y: y + head.offsetHeight / 2 }, elbow = { x: entry.x + (eye.x - entry.x) * 0.42, y: entry.y };
    for (let i = 0; i < 3; i++) { const t = (w.t * 0.75 + i / 3) % 1, a = along(go, t); w.spark(a.x, a.y, "beam", on * ease(0, 0.1, t), 2); const b = along([eye, elbow, entry], t); w.spark(b.x, b.y, "beam", 0.9 * ease(0, 0.1, t) * (1 - ease(0.9, 1, t)), 1.8); }
    if (u > 0.9) { const t = ((u - 0.9) * 0.75) % 1, a = along(back, t); w.spark(a.x, a.y, "result", 1 - ease(0.9, 1, t), 2.4); }
  },
  over() {},
  label(isOpen) { $("[data-when=open]", door).hidden = !isOpen; $("[data-when=shut]", door).hidden = isOpen; },
  draw() {
    const isOpen = s.target.optical.bay > 0.5, wide = W > 900; this.label(isOpen); let d = "";
    if (w.moving && w.t > chipHeld && w.t - chipSince > CHIP) turnTo((chip + 1) % chips.length);
    const base = s.anchor("optical.bay"), open = s.state.optical.bay > 0.6 && base.visible && wide, p = s.anchor("optical.bay.fpga"), m = s.anchor("optical.bay.memory");
    const text = cells[names.indexOf("onboard-ai")].getBoundingClientRect().right - box.getBoundingClientRect().left + 18; let right = clamp(base.x - 150, 480, W - 330);
    hw.toggleAttribute("data-small", right - text < 400); right = Math.max(right, text + hw.offsetWidth); show(hw, open); show(memory, open && m.visible && memory.hasAttribute("data-lit"));
    if (open) {
      const x = right - hw.offsetWidth, y = Math.min(base.y + 92, H - hw.offsetHeight - 4); at(hw, x, y); at(memory, right - memory.offsetWidth, y - 30);
      const lead = (from, to) => `M${from.x} ${from.y}H${(from.x + (to.x - from.x) * 0.42).toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0`;
      if (memory.hasAttribute("data-shown")) d += lead({ x: right + 4, y: y - 30 + memory.offsetHeight / 2 }, m);
      this.board(x, y, p); d += lead({ x: x + head.offsetLeft + head.offsetWidth, y: y + head.offsetHeight / 2 }, p);
    }
    // on a phone the two parts by name; the processors are the list in the text below, which takes its turns too
    parts.forEach((el, i) => {
      if (wide) return void (el === memory || show(el, false)); const p = s.anchor(el.dataset.part), ok = p.visible && p.facing !== false && s.state.optical.bay > 0.6; show(el, ok); if (!ok) return;
      const lx = 12, y = Math.min(base.y + 78, F - 8 - 2 * 28) + i * 28, x0 = lx + el.offsetWidth + 4; at(el, lx, y);
      // the lines bend after the longer name: else that of the lower one would run through it
      d += `M${x0} ${y + el.offsetHeight / 2}H${(lx + Math.max(...parts.map((e) => e.offsetWidth)) + 8).toFixed(1)}L${p.x.toFixed(1)} ${p.y.toFixed(1)}m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0`;
    });
    lines.line.setAttribute("d", d);
    // much goes up, little comes down: the pictures are worked out on board
    const eye = s.anchor("optical.aperture"), low = { x: eye.x - 40, y: Math.min(H - 60, eye.y + 170) }, side = { x: low.x + 92, y: low.y }, out = { x: eye.x + 36, y: eye.y - 10 }; if (W <= 900 || !eye.x) return;
    w.path(low, eye, "beam", 0.5); w.packets(low, eye, "beam", 1, 5, 0.5); w.path(out, side, "result", 0.5); w.packets(out, side, "result", 1, 1, 0.3); w.label(low.x - 10, low.y - 62, W > 1150 ? "影像" : "", "Images", "beam", 1, "right"); w.label(side.x + 6, side.y - 62, W > 1150 ? "只傳結果" : "", "Only results", "result", 1);
  },
};
door.addEventListener("click", () => { const isOpen = s.target.optical.bay > 0.5; s.go({ optical: { bay: isOpen ? 0 : 1 } }, { ms: 1500 }); draw(); });

// ---- one team at many heights. Everything that flies is shown at one scale, in its true proportions (the models are in metres), so the CubeSats and the drones are small.
// They look at the same place one after the other, from the widest view to the closest, and each hands on what it has seen
const TIES = [["c3", "c4"], ["c4", "c5"], ["c5", "c6"], ["f1", "optical"], ["optical", "o2"], ["o2", "sar"], ["optical", "sar"], ["f1", "c1"], ["optical", "c2"], ["sar", "c3"], ["c1", "c2"], ["c2", "c3"], ["c3", "b1"], ["c1", "p1"], ["b1", "p1"], ["p1", "u1"], ["u1", "u2"], ["u2", "u3"]], ROOM = { optical: 1.7, sar: 3.4, uav: 0.8, cube: 0.6, plane: 4.4, balloon: 1.8 };
const kind = (n) => (n in ROOM ? n : s.target.fleet.find((x) => x.id === n)?.as ?? "optical");
/** the lines between those that are in the picture; each ends at a distance from its craft */
function ties() {
  const where = {}, get = (n) => (where[n] ??= s.place(n)); let d = "";
  for (const [m, n] of TIES) {
    const a = get(m), b = get(n); if (!a.on || !b.on || (m === "optical" && n === "sar" && get("o2").on)) continue;
    const x = b.x - a.x, y = b.y - a.y, l = Math.hypot(x, y), p = Math.max(a.ppm * ROOM[kind(m)], 9) / l, q = 1 - Math.max(b.ppm * ROOM[kind(n)], 9) / l; if (q - p < 0.08) continue;
    // not across the large one
    const c = get("optical"), k = m === "optical" || n === "optical" || !c.on ? -1 : clamp(((c.x - a.x) * x + (c.y - a.y) * y) / (l * l), 0, 1); if (k >= 0 && Math.hypot(a.x + x * k - c.x, a.y + y * k - c.y) < c.ppm * 3.4) continue;
    d += `M${(a.x + x * p).toFixed(1)} ${(a.y + y * p).toFixed(1)}L${(a.x + x * q).toFixed(1)} ${(a.y + y * q).toFixed(1)}`;
  }
  lines.beam.setAttribute("d", d); lines.flow.setAttribute("d", now === "constellation" ? "" : d);
}
const tags = $$(".sky-name--tag", sky), scaled = $(".not-scale", sky), UNDER = { optical: 1.7, sar: 2.4, cube: 0.6, plane: 1.9, balloon: 1.6, uav: 0.9 };
const menu = $(".site-header");
/** `above`: those whose name stands over them, if the menu leaves room for it */
function label(shown, above = []) {
  let radar = 0;                                               // where the name of the radar ends: that of the CubeSats stays below it
  for (const el of tags) {
    const n = el.dataset.at, p = shown.includes(n) ? s.place(n) : null; show(el, p?.on); if (!p?.on) continue;
    const up = p.y - p.ppm * ({ sar: 3.4, balloon: 1.6 }[kind(n)] ?? 2.2) - el.offsetHeight - 4;
    if (n === "b1" || (above.includes(n) && up > menu.offsetHeight - 14)) at(el, clamp((n === "o2" ? (p.x + s.place("optical").x) / 2 : p.x) - el.offsetWidth / 2, 8, W - el.offsetWidth - 8), up); else { const y = p.y + p.ppm * UNDER[kind(n)] + 7; if (n === "sar") radar = y + el.offsetHeight + 3; at(el, clamp(p.x - el.offsetWidth / 2, 8, W - el.offsetWidth - 8), n === "c4" ? Math.max(y, radar) : y); }
  }
  show(scaled, W > 900); at(scaled, cells[0].getBoundingClientRect().left, F - 14);
}
// the scale of heights at the right: 400 to 800 km; below that only the order is right. In scenes.json everything in this view stands at the height that belongs to it
const LOW = 0.16, RISE = 0.00105, AIR = { "25 km": 0.02, "3 km": -0.13, "0.12 km": -0.4, "0 km": -0.53 }, marksUp = $$(".height-name", sky);
function heights() {
  const f = s.frame, y = (v) => f.cy - (v * f.h) / 2, up = (km) => y(LOW + (km - 400) * RISE), x = W - (W > 1250 ? 44 : 26), n = (v) => v.toFixed(1); let d = `M${x} ${n(up(800))}V${n(up(400))}`;
  for (const km of [400, 500, 600, 700, 800]) d += `M${x - 6} ${n(up(km))}h12`;
  for (let v = up(400) + 5; v < y(AIR["0 km"]); v += 9) d += `M${x} ${n(v)}v4`;      // a dotted line: no even steps
  for (const k in AIR) d += `M${x - (k === "0 km" ? 14 : 6)} ${n(y(AIR[k]))}h${k === "0 km" ? 28 : 12}`;
  for (const e of marksUp) { const k = e.textContent.trim(); show(e, true); at(e, x - 12 - e.offsetWidth, (AIR[k] !== undefined ? y(AIR[k]) : up(parseInt(k))) - e.offsetHeight / 2); }
  lines.rule.setAttribute("d", d);
}
const place = (lat, lon, km) => { const a = km / 222.4, o = a / Math.cos((lat * Math.PI) / 180); return [[a, -o], [a, o], [-a, o], [-a, -o]].map(([u, v]) => s.project(lat + u, lon + v)); };
const lensOf = (n) => { const p = s.place(n), k = kind(n); return { x: p.x, y: p.y + p.ppm * { optical: 1.5, sar: 0.2, cube: 0.25, plane: 0.6, balloon: 3.3, uav: 0.1 }[k] }; };
const GOAL = { lat: 23.75, lon: 120.55 };                    // the place they all look at: the plain of central Taiwan
// width of the picture on the ground in km, typical: Sentinel-2 290, Sentinel-1 250, Landsat 185. A small one is drawn at least `least` px wide
const LOOKS = [
  { by: ["optical"], km: 290, tone: "beam", zh: "光學為主：大範圍觀測，看清細節", en: "Optical leads: a wide view, with the detail" },
  { by: ["sar"], km: 250, tone: "radar", zh: "雷達輔助：不受雲與夜晚影響", en: "Radar helps through cloud and at night" },
  { by: ["f1"], km: 185, tone: "heat", zh: "熱紅外：找出溫度異常", en: "Thermal finds what is warmer" },
  { by: ["c1", "c2", "c3"], km: 34, tone: "beam", zh: "立方衛星：一顆接一顆再看一次", en: "CubeSats come back, one after the other" },
  { by: ["b1", "p1"], km: 26, tone: "result", zh: "飛機與氣球：從空中補充觀測", en: "Aircraft and a balloon add a view from the air" },
  { by: ["u1", "u2", "u3"], km: 14, tone: "target", zh: "無人機隊：近距離確認目標", en: "The drones confirm it from close by" },
];
const flocks = $$("[name=flock]", opening), note = $(".work-note", sky), STEP = 3.2; let whole = null, noted = -1, begun = 0;
const TEAMS = { 2: () => false, 6: (x) => x.as === "optical" || x.as === "cube" };
function tell(k, looks) { if (noted === k) return; noted = k; const l = looks[k]; note.innerHTML = l ? `<b>${k + 1} / ${looks.length}</b> <span lang="zh-Hant">${l.zh}</span> ${l.id ? `<i>示意 Illustration</i> ` : ""}<span lang="en">${l.en}</span>` : ""; }
/** the note stands between the remark on the scale and the tools */
function aside(tool) { const left = scaled.offsetWidth + cells[0].getBoundingClientRect().left + 18, right = tool.getBoundingClientRect().left - box.getBoundingClientRect().left; note.style.maxWidth = `${Math.max(150, right - left - 18)}px`; at(note, left, F - 14); }
tools.constellation = {
  tags: true, line: "rule",
  start() { whole = null; noted = -1; flocks.at(-1).checked = true; },
  arrive() { begun = w.t; },
  leave() { noted = -1; },
  over() {},
  draw() {
    ties(); label(["optical", "sar", "f1", "c2", "b1", "p1", "u2"]); if (W > 900) heights(); else lines.rule.setAttribute("d", "");      // a phone has the heights in the names
    // the lenses
    const looks = LOOKS.filter((l) => s.place(l.by[0]).on), g = s.project(GOAL.lat, GOAL.lon); if (!g.visible || !looks.length) return;
    const time = w.moving ? w.t - begun : STEP * (looks.length - 0.5), run = (time / STEP) % (looks.length + 0.6), k = Math.floor(run), u = run - k; tell(Math.min(k, looks.length - 1), looks); show(note, W > 900);
    aside($("#tool-constellation"));
    const least = 13, spots = (l) => l.by.map((n, i) => { const m = l.by.length, off = (i - (m - 1) / 2) * (l.km / 111) * 1.05, q = place(GOAL.lat, GOAL.lon + (m > 1 ? off : 0), l.km), wide = Math.abs(q[1].x - q[0].x), z = Math.max(1, least / wide), c = { x: (q[0].x + q[2].x) / 2, y: (q[0].y + q[2].y) / 2 }; return q.map((p) => ({ x: c.x + (p.x - c.x) * z, y: c.y + (p.y - c.y) * z })); });
    looks.forEach((l, i) => {
      const on = i === k ? ease(0.12, 0.3, u) * (1 - ease(0.9, 1, u)) : 0, kept = i < k ? 1 : i === k ? ease(0.55, 0.8, u) : 0, all = k >= looks.length ? 1 - ease(0.35, 0.6, u) : 1; spots(l).forEach((q, j) => { w.tile(q, l.tone, kept * all * (i === k ? 1 : 0.55)); if (on && s.place(l.by[j]).on) w.beam(lensOf(l.by[j]), q, l.tone, on * 0.9); });
    });
    // what it saw goes on to the next one
    if (k > 0 && k < looks.length && u < 0.3) { const a = s.place(looks[k - 1].by.at(-1)), b = s.place(looks[k].by[0]), t = ease(0, 0.28, u); w.path(a, b, "result", 0.8 * (1 - ease(0.2, 0.3, u))); w.spark(mix(a.x, b.x, t), mix(a.y, b.y, t), "result", 1, 2.8); }
    const sure = k >= looks.length ? 1 - ease(0.4, 0.6, u) : k === looks.length - 1 ? ease(0.5, 0.7, u) : 0; w.sight(g.x, g.y, "target", 0.35 + 0.65 * sure, 5); w.label(g.x + 20, g.y - 34, "目標", "Target", "target", sure);
  },
};
for (const x of flocks) x.addEventListener("change", () => { whole ??= s.target.fleet; begun = w.t; noted = -1; const keep = TEAMS[x.value]; s.go({ fleet: keep ? whole.filter(keep) : whole }, { ms: 1100 }); });

// ---- the fusion of sensors: three strips from north to south, optical, radar and thermal, and the two borders between them
const grips = $$(".border-grip", sky), sides = $$(".border-name", sky), sensors = $$("[name=sensor]", opening), source = $(".source", sky);
const BOX = { w: 119.25, e: 122.4, n: 25.55, s: 21.65 }, STRIPS = { all: [0.4, 0.67], optical: [1, 1], radar: [0, 1], thermal: [0, 0] };
let border = STRIPS.all, wish = null;
function setBorder(a, b) {
  border = [clamp(a, 0, 1), clamp(b, 0, 1)];
  wish ??= requestAnimationFrame(() => {
    wish = null; if (now !== "sar-fusion") return;
    // the scene counts from the east
    const [p, q] = border, part = { thermal: [0, 1 - q], radar: [1 - q, 1 - p], optical: [1 - p, 1] };
    s.go({ drape: s.target.drape.map((d) => ({ ...d, from: part[d.id][0], to: part[d.id][1], opacity: part[d.id][1] - part[d.id][0] > 0.01 ? 1 : 0 })) }, { ms: 0 }); draw();
  });
}
tools["sar-fusion"] = {
  line: "edge",
  start() { border = STRIPS.all; sensors[0].checked = true; },
  over() {},
  draw() {
    const foot = H - (W > 900 ? 104 : 146), high = BOX.n + 0.12, lonOf = (f) => BOX.w + f * (BOX.e - BOX.w); let d = "";
    border.forEach((f, i) => {
      const inner = f > 0.01 && f < 0.99, points = Array.from({ length: 9 }, (_, k) => s.project(BOX.s + (high - BOX.s) * (k / 8), lonOf(f))), mid = s.project(W > 900 ? (i ? 23.4 : 24.1) : (i ? 24.1 : 24.7), lonOf(f)), ok = inner && points[8].visible;
      show(grips[i], ok); if (!ok) return; d += `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}`; at(grips[i], mid.x, clamp(mid.y, 60, points.some((p) => p.y < foot) ? foot : H));
    });
    lines.edge.setAttribute("d", d);
    // each satellite reads its own strip, from north to south
    const turn = Math.floor(w.t / 3.4) % 3, u = (w.t / 3.4) % 1, k = w.moving ? ease(0, 0.12, u) * (1 - ease(0.88, 1, u)) : 0.8, [who, tone, i] = [["optical", "beam", 0], ["sar", "radar", 1], ["f1", "heat", 2]][w.moving ? turn : 1], cuts = [0, ...border, 1], from = s.place(who);
    if (from.on && cuts[i + 1] - cuts[i] > 0.03) { const lat = mix(BOX.n - 0.35, BOX.s + 0.35, w.moving ? u : 0.5), a = lonOf(cuts[i]), b = lonOf(cuts[i + 1]); w.beam(lensOf(who), [[lat + 0.3, a], [lat + 0.3, b], [lat - 0.3, b], [lat - 0.3, a]].map((p) => s.project(...p)), tone, k); }
    // each name in the middle of its strip: over the northern edge, that of the radar under the southern one, for the strips are narrower than the words
    const cut = [0, ...border, 1];
    sides.forEach((e, i) => { const lat = i === 1 ? BOX.s - 0.12 : high, a = s.project(lat, lonOf(cut[i])), b = s.project(lat, lonOf(cut[i + 1])), w = e.offsetWidth; show(e, a.visible && b.visible && b.x - a.x > 24); at(e, (a.x + b.x - w) / 2, (a.y + b.y) / 2 + (i === 1 ? 6 : W > 600 ? -34 : -10 - e.offsetHeight)); });
    show(source, W > 900); if (W > 900) at(source, cells[0].getBoundingClientRect().left, F - 14);
  },
};
let gliding = 0;
function glide(to) { const mine = ++gliding, from = border, t0 = performance.now(), go = (t) => { if (mine !== gliding || now !== "sar-fusion") return; const k = quiet.matches ? 1 : clamp((t - t0) / 800, 0, 1), e = 1 - (1 - k) ** 3; setBorder(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e); if (k < 1) requestAnimationFrame(go); }; requestAnimationFrame(go); }
const sense = (id) => { sensors.find((r) => r.value === id).checked = true; opening.dataset.used = ""; glide(STRIPS[id]); };
for (const r of sensors) r.addEventListener("change", () => sense(r.value));
let hold = null;
grips.forEach((grip, i) => {
  grip.addEventListener("pointerdown", (e) => { hold = e.pointerId; gliding++; grip.setPointerCapture(hold); grip.toggleAttribute("data-held", true); opening.dataset.used = ""; sensors[0].checked = true; e.preventDefault(); });
  grip.addEventListener("pointermove", (e) => {
    if (hold !== e.pointerId) return; const r = box.getBoundingClientRect(), g = s.unproject(e.clientX - r.left, e.clientY - r.top); if (!g) return;
    const f = (g.lon - BOX.w) / (BOX.e - BOX.w); i ? setBorder(Math.min(border[0], clamp(f, 0.02, 0.98)), f > 0.98 ? 0.98 : Math.max(f, 0.02)) : setBorder(clamp(f, 0.02, 0.98), Math.max(border[1], clamp(f, 0.02, 0.98)));
  });
  for (const t of ["pointerup", "pointercancel"]) grip.addEventListener(t, () => { hold = null; grip.removeAttribute("data-held"); });
});

// ---- detection and tracking: the approach to the port of Taichung, 12 by 8 km, and its picture
const port = $(".port", sky), inset = $(".inset", sky), words = $("figcaption", inset), radios = $$("[name=port]", opening), PORT = { w: 120.3985, e: 120.5166, n: 24.2981, s: 24.2259 };
let shut = false;
// what a detector found on the sea, in pixels of the picture (800 x 533); no ship has been verified. Both compare a point with the ring round it (constant false alarm rate). Optical, in the red band: only
// what is 10 pixels long and more, wave crests are shorter. Radar: bright points, those on the piers left out. `check`: those that the drones go to see
const PICTURES = {
  video: { by: "optical", tone: "beam", found: [], check: [], elsewhere: true },      // a result of the lab, from its paper: the frames are in the picture, and it is of another place
  optical: { by: "optical", tone: "beam", found: [[323, 274], [13, 319], [269, 326], [366, 329], [440, 332], [223, 396], [303, 425], [216, 492]], check: [0, 4, 5] },
  radar: { by: "sar", tone: "radar", found: [[553, 89], [407, 171], [56, 210], [497, 224], [451, 252], [28, 257], [577, 271], [268, 327], [367, 334], [439, 334], [224, 400], [403, 420]], check: [3, 7, 10] },
};
const boxes = $(".found", inset); let shot = PICTURES.video, hits = [], scan = null;
function frames() {
  boxes.innerHTML = shot.found.map(([x, y], i) => `<g data-i="${i}"><rect x="${x - 17}" y="${y - 17}" width="34" height="34"/>${shot.check.includes(i) ? `<text x="${x + 22}" y="${y + 6}">${shot.check.indexOf(i) + 1}</text>` : ""}</g>`).join("") + '<path class="scan"/>';
  hits = $$("g", boxes); scan = $(".scan", boxes);
}
frames();
const spot = ([x, y]) => s.project(PORT.n - (y / 533) * (PORT.n - PORT.s), PORT.w + (x / 800) * (PORT.e - PORT.w)); let from0 = 0;
function openPort(yes) { inset.hidden = !yes; port.setAttribute("aria-expanded", yes); draw(); }
tools["detection-tracking"] = {
  line: "line",
  tags: true,
  // on a phone the picture of the port itself: there is no room to say that the other one is from another place, and it stands in the text below. What the picture shows is said there too
  start() { sensor(pocket() ? "optical" : "video"); openPort(false); },
  leave() { openPort(false); },
  arrive() { from0 = w.t; inset.style.left = inset.style.width = ""; if (!shut) openPort(true); },
  over() {},
  draw() {
    const w_ = pen, a = s.project(PORT.n, PORT.w), b = s.project(PORT.s, PORT.e), ok = a.visible && b.visible, w = Math.max(b.x - a.x, 22), h = Math.max(b.y - a.y, 15), x = (a.x + b.x - w) / 2, y = (a.y + b.y - h) / 2;
    show(port, ok && !shot.elsewhere); port.style.width = `${w}px`; port.style.height = `${h}px`; at(port, x, y); let d = "";
    if (ok && !inset.hidden) {
      // it opens in the room between the words and the port, and stays there when the map is moved
      if (!inset.style.left && W > 900) { const from = cells[names.indexOf("detection-tracking")].getBoundingClientRect().right + 26; const wide = Math.min(308, x - from - 34); inset.style.width = `${Math.round(wide)}px`; inset.style.left = `${Math.round(Math.max(from, x - 64 - wide))}px`; }
      const i = $(".inset-pic", inset), l = inset.offsetLeft, t = inset.offsetTop, r = l + i.offsetWidth, u = t + i.offsetHeight;
      // from the corners of the square to those of the picture that see it
      if (shot.elsewhere) d = ""; else if (x > r) d = `M${r} ${t}L${x} ${y}M${r} ${u}L${x} ${y + h}`; else if (y > u) d = `M${l} ${u}L${x} ${y}M${r} ${u}L${x + w} ${y}`;
    }
    lines.line.setAttribute("d", d); ties(); label([shot.by, "u1"]); if (!ok) return;
    // the satellite reads the whole approach; each bright point gets a frame as the line passes it; then every drone goes to see one of them
    const run = w_.moving ? (w_.t - from0) % 15 : 9, line = shot.elsewhere ? 1 : Math.min(1, run / 4.5), port4 = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], sweep = shot.elsewhere ? 1 - ease(14, 15, run) : 1 - ease(4.5, 5.1, run);
    w_.beam(lensOf(shot.by), port4, shot.tone, sweep * ease(0, 0.4, run)); scan.setAttribute("d", line < 1 ? `M0 ${line * 533}H800` : "");
    hits.forEach((g, i) => { g.toggleAttribute("data-on", shot.found[i][1] < line * 533); g.toggleAttribute("data-close", shot.check.includes(i) && run > 6 + shot.check.indexOf(i) * 2.2); });
    shot.check.forEach((n, i) => { const p = s.place(`u${i + 1}`), g = spot(shot.found[n]), k = ease(5.4 + i * 2.2, 6.2 + i * 2.2, run) * (1 - ease(13.8, 14.8, run)); if (!p.on) return; w_.beam(p, [[-5, -4], [5, -4], [5, 4], [-5, 4]].map(([a, b]) => ({ x: g.x + a, y: g.y + b })), "target", k); w_.sight(g.x, g.y, "target", k, 3); w_.label(p.x + p.ppm * 0.75, p.y - 12, "", `${i + 1}`, "target", k); });
  },
};
port.addEventListener("click", () => { shut = !inset.hidden; openPort(inset.hidden); });
$("[data-close]", inset).addEventListener("click", () => { shut = true; openPort(false); port.focus({ preventScroll: true }); });
/** the picture of one of the two sensors, and the satellite that takes it */
function sensor(name) {
  shot = PICTURES[name]; frames(); from0 = w.t; for (const r of radios) r.checked = r.value === name;
  for (const e of new Set([...$$("[data-in]", inset), ...$$("[data-in]", words)])) { e.toggleAttribute("hidden", e.dataset.in !== name); if (e.loading) e.loading = "eager"; }
}
for (const r of radios) r.addEventListener("change", () => { sensor(r.value); s.go({ optical: { on: r.value !== "radar" }, sar: { on: r.value === "radar" } }, { ms: 500 }); if (inset.hidden) openPort(true); });

// ---- communications: the satellite goes on along its orbit, 600 km up, and the camera keeps Taipei in the picture. The link is there
// as long as the satellite stands above the horizon of Taipei.
const orbit = $("[data-orbit]", opening), taipei = $(".sky-name--place", sky), read = $(".link-read--range", sky), R = 6371, D = Math.PI / 180, TPE = { lat: 25.04, lon: 121.54 }, FROM = -3, TO = 50;
const track = (t) => { const lat = FROM + (TO - FROM) * t; return { lat, lon: 120.5 - (lat - 15.5) * 0.2 }; };
function seen({ lat, lon }, alt) {                        // Taipei from the satellite, and the satellite from Taipei
  const p = lat * D, q = TPE.lat * D, l = (TPE.lon - lon) * D, c = Math.acos(Math.sin(p) * Math.sin(q) + Math.cos(p) * Math.cos(q) * Math.cos(l)), k = R / (R + alt);
  return { bearing: Math.atan2(Math.sin(l) * Math.cos(q), Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(l)) / D, below: Math.atan2(k * Math.sin(c), 1 - k * Math.cos(c)) / D, el: Math.atan2(Math.cos(c) - k, Math.sin(c)) / D, range: Math.sqrt(R * R + (R + alt) ** 2 - 2 * R * (R + alt) * Math.cos(c)) };
}
let aim = null;
// the size of the read-out is asked for only when its words change: to ask costs the layout of the whole page, and this runs in every picture
const out = { up: $("[data-up]", read), down: $("[data-down]", read), range: $("[data-out=range]", read), el: $("[data-out=el]", read) };
let says = "", readW = 0, readH = 0;
tools["comms-security"] = {
  line: "",
  start() { aim = null; orbit.value = Math.round(((15.5 - FROM) / (TO - FROM)) * 1000); },
  arrive() { const c = s.target.cam, v = seen(c, c.alt); aim = { alt: c.alt, heading: c.heading - v.bearing, tilt: c.tilt - v.below, light: s.target.sun.az - c.heading, yaw: s.target.optical.yaw - c.heading }; },
  over() {},
  draw() {
    const c = s.state.cam, v = seen(c, c.alt), up = v.el > 0, from = s.anchor("optical.antenna"), to = s.project(TPE.lat, TPE.lon), ok = up && to.visible;
    show(taipei, to.visible && to.y < H - 20); at(taipei, to.x + 10, to.y - 13);
    const far = Math.round(v.range / 10) * 10, high = Math.round(v.el), line = [up, far, high, W].join();
    if (line !== says) { says = line; out.up.hidden = !up; out.down.hidden = up; out.range.textContent = `${far.toLocaleString("en-US")} km`; out.el.textContent = `${high}°`; readW = read.offsetWidth; readH = read.offsetHeight; }
    // the read-out stands beside the line: at its right, or at its left where the right has no room; and above the name of Taipei
    const w = readW, h = readH, my = ok ? from.y + (to.y - from.y) * 0.55 : from.y + 92, on = (y) => (ok ? from.x + (to.x - from.x) * clamp((y - from.y) / (to.y - from.y || 1), 0, 1) : from.x);
    let y = clamp(my - 24, 70, H - 170); if (to.visible && to.y > from.y) y = Math.max(Math.min(y, to.y - 23 - h), Math.min(from.y + 14, y));
    const a = on(y), b = on(y + h), right = Math.max(a, b) + 14, left = Math.min(a, b) - 14 - w; show(read, from.visible || from.x > 0);
    at(read, right + w <= W - 12 || left < 12 ? Math.min(right, W - w - 12) : left, y);
    const d = ok ? `M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}` : "";
    lines.beam.setAttribute("d", d + (to.visible ? `M${to.x - 3} ${to.y}a3 3 0 1 0 6 0a3 3 0 1 0 -6 0` : "")); lines.flow.setAttribute("d", d);
    // its neighbours on the orbit pass data on; every few seconds a bad packet comes and is stopped at the satellite
    const me = s.place("optical"), prev = s.place("n1"), other = s.place("n2"); if (!me.on) return; const guard = me.ppm * 2.1, cut = (p) => { const l = Math.hypot(p.x - me.x, p.y - me.y), k = guard / l; return { x: mix(me.x, p.x, k), y: mix(me.y, p.y, k) }; };
    const u = pen.moving ? (pen.t / 6.5) % 1 : 0.65, stopped = ease(0.5, 0.55, u) * (1 - ease(0.8, 0.92, u));
    const ring = () => pen.ring(me.x, me.y, guard, stopped > 0.1 ? "bad" : "beam", 0.45 + 0.5 * stopped, [4, 7], 1.1 + stopped); if (W <= 900) ring();      // on a small picture the words lie over the ring
    if (prev.on) { const g = cut(prev); pen.path(prev, g, "beam", 0.6); pen.packets(prev, g, "beam", 1); }
    if (other.on) { const g = cut(other), t = ease(0.1, 0.5, u); pen.path(other, g, "beam", 0.6); pen.packets(g, other, "beam", 1, 1); if (u > 0.08 && u < 0.56) pen.spark(mix(other.x, g.x, t), mix(other.y, g.y, t), "bad", 1, 3.2); if (stopped) { pen.sight(g.x, g.y, "bad", stopped, 5); W > 600 ? pen.label(g.x + 14, g.y + 30, "異常已攔截", "Anomaly blocked", "bad", stopped, "middle") : pen.label(W - 6, g.y + 30, "異常已攔截", "", "bad", stopped, "right"); } }
    if (W > 900) ring();
  },
};
let step = null;
orbit.addEventListener("input", () => { step ??= requestAnimationFrame(() => {
  step = null; if (now !== "comms-security" || !aim) return; opening.dataset.used = "";
  // the camera looks on to Taipei and so turns round once the satellite has passed it. The light turns with it, and the satellite keeps its wings to the light:
  // else one sees their black backs before a black sky
  const p = track(orbit.value / 1000), v = seen(p, aim.alt), heading = v.bearing + aim.heading; s.go({ cam: { ...p, heading, tilt: v.below + aim.tilt }, sun: { az: (heading + aim.light + 720) % 360 }, optical: { yaw: heading + aim.yaw } }, { ms: 0 }); draw();
  orbit.setAttribute("aria-valuetext", v.el > 0 ? `距離 Range ${Math.round(v.range)} km, 仰角 Elevation ${Math.round(v.el)}°` : "衛星在臺北的地平線下 Below the horizon of Taipei");
}); });

// ---------------------------------------------------------------- words of the themes that are also things in the picture
const LINKS = [
  ["onboard-ai", "memory", () => lit("optical.bay.memory")], ...["FPGA", "MCU", "DPU", "GPGPU"].map((n) => ["onboard-ai", n, () => { lit(""); turnTo(chips.findIndex((c) => c.dataset.chip === n.toLowerCase()), 12); draw(); }]),
  ["sar-fusion", "Optical images", () => sense("optical")], ["sar-fusion", "synthetic aperture radar", () => sense("radar")], ["sar-fusion", "thermal infrared", () => sense("thermal")],
  ["detection-tracking", "ships", () => openPort(true)],
];
const inPicture = [];
function lit(name) { s.hand?.flyTo({ optical: { y: 0, p: 0, zoom: 0 } }, { ms: 700 }); if (s.target.optical.bay < 0.5) door.click(); memory.toggleAttribute("data-lit", memory.dataset.part === name); draw(); }
for (const [id, word, act] of LINKS) {
  const text = $(`.theme[data-theme="${id}"] .theme-text p`); if (!text) continue;
  const walk = document.createTreeWalker(text, NodeFilter.SHOW_TEXT); let node; const like = new RegExp(word.replace(/ /g, "\\s+"));
  while ((node = walk.nextNode())) { const m = like.exec(node.data); if (!m) continue; const rest = node.splitText(m.index); rest.splitText(m[0].length); const b = Object.assign(document.createElement("a"), { className: "in-picture" }); b.dataset.for = id; inPicture.push(b); rest.replaceWith(b); b.append(rest);
    b.addEventListener("click", (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || !b.hasAttribute("href")) return; e.preventDefault(); if (now === id) act(); }); break; }
}

// ---------------------------------------------------------------- Lab News
const stories = $$(".story"), large = $$(".story-large");
const bring = (n) => { for (const e of [...stories, ...large]) e.toggleAttribute("data-on", e.dataset.n === n); };
for (const li of stories) { li.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && bring(li.dataset.n)); li.addEventListener("focusin", () => bring(li.dataset.n)); }
// the other pictures, and that of the port in the sky, come when the page itself has arrived and the opening flight, if it plays, is over: until then the line belongs to the film
const root = document.documentElement, rest = () => (window.requestIdleCallback ?? setTimeout)(() => { $(".stories-pics").dataset.ready = ""; $("[data-in=radar]", inset).loading = "eager"; });
const landed = () => { if (root.dataset.intro === undefined) return rest(); const look = new MutationObserver(() => { if (root.dataset.intro === undefined) { look.disconnect(); rest(); } }); look.observe(root, { attributes: true, attributeFilter: ["data-intro"] }); };
document.readyState === "complete" ? landed() : addEventListener("load", landed, { once: true });

// ---------------------------------------------------------------- a name on the open satellite leads to that part in 自由把玩 Explore
for (const a of $$("[data-go]")) a.addEventListener("click", () => {
  const find = () => document.querySelector(`.explore[data-live][data-object="optical"] [data-id="${a.dataset.go}"]`), t0 = performance.now();
  const look = setInterval(() => {
    if (find()) { clearInterval(look); setTimeout(() => find()?.click(), quiet.matches ? 60 : 1250); }      // after the flight to the satellite
    else if (performance.now() - t0 > 12000) clearInterval(look);
  }, 100);
});

// ---------------------------------------------------------------- 「開場動畫 Opening flight」, in the footer beside the switch for motion: the flight from the Everlight Building. It plays only when asked for
const replay = $(".stage-replay");
replay?.addEventListener("click", async () => {
  const key = replay.matches(":focus-visible");
  if (scrollY > 2) { scrollTo({ top: 0, behavior: "smooth" }); for (let i = 0; i < 40 && scrollY > 1; i++) await new Promise((r) => setTimeout(r, 25)); if (scrollY > 1) scrollTo({ top: 0, behavior: "instant" }); await new Promise((r) => setTimeout(r, 60)); }
  if (now) await choose("", { ms: 0 });
  await (await import("../scene/intro.js")).play({ replay: true }); if (key) explore.focus({ preventScroll: true });
});

// ---------------------------------------------------------------- the story: the opening stays on the screen for as many steps as there are themes (.telling in _home.scss), and the step one is in says which
// theme is shown. The same query stands in _home.scss; where it does not hold, the themes are a list under the opening and the sky keeps its first view
const STORY = matchMedia("(min-width: 901px) and (min-height: 600px) and (min-aspect-ratio: 4/3) and (prefers-reduced-motion: no-preference)");
// on a phone held upright the picture stays under the header while the texts go by below it, and it goes to the view of the text that is being read. The same query stands in _home.scss ($pocket)
const POCKET = matchMedia("(max-width: 900px) and (min-height: 520px) and (orientation: portrait) and (prefers-reduced-motion: no-preference)");
const pocket = () => POCKET.matches && root.dataset.no3d === undefined, telling = () => STORY.matches || pocket();
const story = $(".telling"), marks = names.map((id) => document.getElementById(`show-${id}`));
const stride = () => marks[1].offsetTop - marks[0].offsetTop;
/** the theme that belongs to the place of the page */
function told() {
  if (!pocket()) return names[Math.round(-story.getBoundingClientRect().top / stride()) - 1] ?? (story.getBoundingClientRect().top > -stride() ? "" : names.at(-1));
  const foot = box.getBoundingClientRect().bottom, high = root.clientHeight, line = foot + (high - foot) * 0.55; let id = "";      // the last text whose head has come up to a little over the middle of the room under the picture
  for (const c of cells) if (c.getBoundingClientRect().top < (c === cells[0] ? Math.min(line, high * 0.78) : line)) id = c.dataset.theme;      // the first one waits until its name is there: so the first picture is seen whole
  return id;
}
const lead = (id) => scrollTo({ top: story.getBoundingClientRect().top + scrollY + (names.indexOf(id) + 1) * stride(), behavior: "smooth" });
let soonest = 0, next = null;
function follow() {
  if (gone) roomy();
  const id = telling() && root.dataset.exploring === undefined ? told() : now; if (id === now) { next = null; return void clearTimeout(soonest); }
  // a moment later: whoever passes a theme quickly, or glides to another one, does not send the sky there. A finger does not stop between two themes as a wheel does: there the picture goes as soon as the
  // same theme has been under it for a moment
  if (pocket() && id === next) return;
  next = id; clearTimeout(soonest); soonest = setTimeout(() => { next = null; const id = told(); if (telling() && id !== now) choose(id); }, pocket() ? 160 : 110);
}
addEventListener("scroll", follow, { passive: true });
// the keyboard: what has the focus is on the screen
for (const c of cells) c.addEventListener("focusin", () => { if (STORY.matches && now !== c.dataset.theme) lead(c.dataset.theme); });
$(".opening-text", opening).addEventListener("focusin", (e) => {
  if (STORY.matches && now) return lead("");
  const top = e.target.getBoundingClientRect().top; if (pocket() && top < menu.offsetHeight && e.target.matches(":focus-visible")) scrollTo({ top: Math.max(0, top - opening.getBoundingClientRect().top - 120), behavior: "instant" });
});
function mode() {
  if (root.dataset.exploring !== undefined) return;      // the picture belongs to Explore now; afterwards the observer below comes here again
  for (const t of tasks) t.el.setAttribute("href", `#${STORY.matches ? "show" : "theme"}-${t.el.dataset.theme}`);
  for (const a of inPicture) telling() ? a.setAttribute("href", `#${STORY.matches ? "show" : "theme"}-${a.dataset.for}`) : a.removeAttribute("href");
  // on a phone what the picture of the port shows is said in the text, from the start: a text must not grow while one reads
  if (pocket()) { $(".theme-text p", cells[names.indexOf("detection-tracking")]).after(words); for (const e of $$("[data-in]", words)) e.hidden = e.dataset.in !== "optical"; } else inset.append(words);
  story.toggleAttribute("data-told", telling()); measure(); const id = telling() ? told() : ""; if (id !== now) choose(id, { ms: 0 });
}
STORY.addEventListener("change", mode); POCKET.addEventListener("change", mode);
// no 3D after all: the list with its pictures. After Explore, in which the phone may have been turned. And when the opening flight has given the picture back: the lines over it were still those of the film
new MutationObserver(() => { if (root.dataset.intro === undefined) mode(); }).observe(root, { attributes: true, attributeFilter: ["data-no3d", "data-exploring", "data-intro"] });
// an address copied from a computer
{ const id = location.hash.slice(6); if (!STORY.matches && location.hash.startsWith("#show-") && names.includes(id)) location.replace(`#theme-${id}`); }

// ---------------------------------------------------------------- start
there = true; mode();
// old links: /?theme=sar-fusion
const u = new URL(location), wanted = u.searchParams.get("theme");
if (names.includes(wanted)) { u.searchParams.delete("theme"); history.replaceState(history.state, "", u); STORY.matches ? scrollTo({ top: story.offsetTop + (names.indexOf(wanted) + 1) * stride(), behavior: "instant" }) : cells[names.indexOf(wanted)].scrollIntoView({ behavior: "instant" }); }
