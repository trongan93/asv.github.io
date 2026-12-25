// News page: pins on the globe, the places beside it and what the posts say about them; the size of the posts under a filter.
// The place that is open is ?place=... in the address, a filter like the others (assets/js/parts/filters.js), so list and globe always agree.
import filters, { filter } from "../parts/filters.js";

const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const quiet = matchMedia("(prefers-reduced-motion: reduce)"), narrow = matchMedia("(max-width: 900px)");
const opening = $(".opening"), box = $(".stage", opening), news = $(".news"), whole = $("[data-whole]");
const R = 6371, D = Math.PI / 180;

const areas = $$("[data-area]").map((button) => ({ id: button.dataset.area, button, near: JSON.parse(button.dataset.view) }));
const places = $$("[data-id]").map((button) => ({
  id: button.dataset.id, button, area: areas.find((a) => a.id === button.dataset.in), story: document.getElementById(`place-${button.dataset.id}`),
  lat: +button.dataset.lat, lon: +button.dataset.lon, count: +$("small", button).textContent, name: button.innerHTML.replace(/<small>.*$/, ""),
}));

// ---- views of the scene: one for each place, made from the page's own ("news" in scenes.json)
let s = null;                              // the scene comes later; list, filters and cards work without it
let views;
const makeViews = (all) => {
  // the card stands at the right, so the place comes to the left of the middle: `gap` is how far, in half heights of the picture
  const near = (a) => ({ like: "news", life: null, gap: 0, near: a.near, cam: a.near, sx: 0.48, clouds: 0, exposure: 1.5, limits: { lat: 5, lon: 6 }, narrow: { sx: 0, cam: { alt: a.near.alt * 0.86 } } });
  for (const a of areas) if (a.near) all[`news-${a.id}`] = near(a);
  for (const p of places) if (!p.area?.near) all[`news-${p.id}`] = { like: "news", life: null, gap: 0.44, cam: { lat: p.lat - 8, lon: p.lon + 25 }, sx: 0.92, sun: { az: 215, el: 52 }, clouds: 0.3, limits: { lat: 38 }, narrow: { sx: 0, cam: { lat: p.lat - 6, lon: p.lon } } };
  for (const a of areas) if (!a.near) {
    const own = places.filter((p) => p.area === a), mean = (k) => own.reduce((sum, p) => sum + p[k], 0) / own.length;
    all[`news-${a.id}`] = { like: "news", life: null, cam: { lat: mean("lat") - 6, lon: mean("lon"), alt: 13000 }, sun: { az: 200, el: 52 }, clouds: 0.3, narrow: { cam: { alt: 15000 } } };
  }
  return all;
};
const viewOf = (id) => { const p = places.find((x) => x.id === id); return p?.area?.near ? `news-${p.area.id}` : id ? `news-${id}` : "news"; };
let at = "news";
const turn = async () => {
  const all = await views;
  if (!s?.live) return;                     // it goes there as soon as it is live
  const to = viewOf(open), v = all[to];
  // the open place comes into the gap between the list and the card
  if (v && "gap" in v && !narrow.matches) {
    const css = getComputedStyle(opening), list = $(".places-list").getBoundingClientRect(), text = $(".opening-in").getBoundingClientRect(), W = box.clientWidth;
    const right = text.right - parseFloat(css.getPropertyValue("--card")), middle = ((list.right + right) / 2 + 28 - W / 2) / (Math.max(box.clientHeight, W / 2.4) / 2);
    v.sx = Math.min(0.92, middle + v.gap);
    if (v.near) v.cam = { ...v.near, alt: v.near.alt * Math.min(1.5, Math.max(1, 280 / (right - list.right))) };
  }
  if (to === at && !moved) return;
  moved = false;
  s.go(to, { ms: to === at ? 700 : 1500 });
  at = to;
};
let moved = false;

// ---- pins
const layer = Object.assign(document.createElement("div"), { className: "pins" });
layer.setAttribute("aria-hidden", "true");
layer.innerHTML = '<svg><path class="stems"/><path class="leader"/></svg>';
const stems = $(".stems", layer), leader = $(".leader", layer);
for (const p of places) p.pin = layer.appendChild(Object.assign(document.createElement("span"), { className: "pin", innerHTML: `<i></i><b>${p.name}<small>${p.count}</small></b>` }));
for (const a of areas) a.pin = layer.appendChild(Object.assign(document.createElement("span"), { className: "pin", innerHTML: `<i></i><b>${a.button.innerHTML}<small>${new Set($$(`[data-item][data-place~="${a.id}"]`)).size}</small></b>` }));
box.append(layer);
const labels = new Map();                  // width of each label
let tools = [];                            // the buttons on the picture, and the lines of text beside it: no label under them
const measure = () => {
  for (const x of [...places, ...areas]) labels.set(x, x.pin.lastChild.offsetWidth);
  const b = box.getBoundingClientRect();
  tools = $$(".stage-tools > :not([hidden])", opening).map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => ({ l: r.left - b.left, r: r.right - b.left, t: r.top - b.top, b: r.bottom - b.top }));
  if (!narrow.matches) for (const e of $$("h1, .opening-lead > p", opening)) { const line = document.createRange(); line.selectNodeContents(e); for (const r of line.getClientRects()) tools.push({ l: r.left - b.left, r: r.right - b.left + 6, t: r.top - b.top, b: r.bottom - b.top }); }
};
document.fonts?.ready.then(() => { measure(); draw(); });

// where a place lies on the still picture, which is a frame of the same scene
function onStill(lat, lon, km) {
  const v = s.state, W = box.clientWidth, H = box.clientHeight, half = Math.max(H, W / v.frame) / 2, c = v.cam;
  const la = lat * D, l0 = c.lat * D, dl = (lon - c.lon) * D, r = R + km, up = Math.sin(l0) * Math.sin(la) + Math.cos(l0) * Math.cos(la) * Math.cos(dl);
  const z = (R + c.alt - r * up) * Math.tan((v.fov * D) / 2), x = r * Math.cos(la) * Math.sin(dl), y = r * (Math.cos(l0) * Math.sin(la) - Math.sin(l0) * Math.cos(la) * Math.cos(dl));
  return { x: W / 2 + half * (x / z + v.sx), y: H / 2 - half * (y / z + v.sy), visible: up > R / (R + c.alt) };
}
const point = (lat, lon, km) => (s.space ? s.project(lat, lon, km) : onStill(lat, lon, km));

let open = "", pointed = null, spots = [];
function draw() {
  if (!s?.target || "exploring" in document.documentElement.dataset) return;
  const c = s.state.cam, alt = c.alt * Math.exp(s.hand?.state.zoom ?? 0), tall = Math.min(500, alt * 0.02), W = box.clientWidth, H = box.clientHeight;
  const seen = [];
  for (const p of places) {
    const foot = point(p.lat, p.lon, 0), head = point(p.lat, p.lon, tall);
    if (foot.visible) seen.push({ of: p, all: [p], x: head.x, y: head.y, foot });
  }
  // places of one country that fall together on the picture share a pin
  const sets = [];
  for (const one of seen) {
    const mate = one.of.area && sets.find((g) => g.of.area === one.of.area && g.members.some((m) => Math.hypot(m.x - one.x, m.y - one.y) < 24));
    if (mate) mate.members.push(one); else sets.push({ of: one.of, members: [one] });
  }
  spots = [];
  let d = "";
  const taken = [...tools], shown = new Set();
  const order = sets.map((g) => {
    const chosen = g.members.find((m) => m.of.id === open), near = alt < 4000;
    // the chosen one of a group stands for itself
    const parts = g.members.length === 1 || near ? g.members : [g.members[0]];
    return parts.map((m) => {
      const alone = g.members.length === 1 || near || (chosen && !near);
      const of = alone ? (chosen && !near ? chosen.of : m.of) : m.of.area, src = chosen && !near ? chosen : m;
      const mean = (k) => (alone ? src[k] : g.members.reduce((n, x) => n + x[k], 0) / g.members.length);
      return { of, all: alone ? [src.of] : g.members.map((x) => x.of), x: mean("x"), y: mean("y"), fx: alone ? src.foot.x : g.members.reduce((n, x) => n + x.foot.x, 0) / g.members.length, fy: alone ? src.foot.y : g.members.reduce((n, x) => n + x.foot.y, 0) / g.members.length };
    });
  }).flat().sort((a, b) => (b.of.id === open) - (a.of.id === open) || b.all.length - a.all.length || a.y - b.y);
  const card = !narrow.matches && open && places.find((p) => p.id === open)?.story;
  const edge = card && !card.hidden ? card.offsetLeft - box.offsetLeft - 12 : W - 8;
  const dots = order.map((m) => ({ m, l: m.x - 7, r: m.x + 7, t: m.y - 7, b: m.y + 7 }));
  for (const m of order) {
    if (m.x < 0 || m.x > W || m.y < 0 || m.y > H) continue;
    const w = labels.get(m.of) || 120, { pin } = m.of, titled = card && !card.hidden && m.of.id === open;      // the card says its name
    // the label goes where it is free, else it waits until the pin is pointed at
    const spot = (side) => ({ l: side ? m.x - w - 12 : m.x + 12, r: side ? m.x - 12 : m.x + w + 12, t: m.y - 11, b: m.y + 11 });
    const free = (q) => q.r < edge && q.l > (narrow.matches ? 6 : W * 0.42) && ![...taken, ...dots.filter((o) => o.m !== m)].some((t) => q.l < t.r + 6 && q.r > t.l - 6 && q.t < t.b && q.b > t.t);
    const sides = [spot(0), spot(1)], first = m.x < m.fx - 3 && alt > 4000 ? 1 : 0, side = titled ? 0 : free(sides[first]) ? first : free(sides[1 - first]) ? 1 - first : -1;   // away from its stem, if it can
    if (titled) taken.push({ l: m.x, r: edge, t: m.y - 6, b: m.y + 6 });
    else if (side >= 0) taken.push(sides[side]);
    m.label = side >= 0 && !titled ? sides[side] : null;
    pin.style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px)`;
    pin.dataset.side = side < 0 ? (sides[0].r < edge ? "none" : "none left") : side ? "left" : "right";
    pin.toggleAttribute("data-open", m.of.id === open);
    pin.toggleAttribute("data-on", Boolean(pointed) && (pointed === m.of || m.all.includes(pointed) || pointed === m.of.area));
    shown.add(m.of);
    spots.push(m);
    d += `M${m.fx.toFixed(1)} ${m.fy.toFixed(1)}L${m.x.toFixed(1)} ${m.y.toFixed(1)}`;
  }
  for (const x of [...places, ...areas]) x.pin.toggleAttribute("data-shown", shown.has(x));
  stems.setAttribute("d", d);
  // from the chosen pin a line leads to its card
  const mine = spots.find((m) => m.of.id === open);
  leader.setAttribute("d", mine && card && !card.hidden ? (() => { const top = card.offsetTop - box.offsetTop, y = Math.min(Math.max(mine.y, top + 23), top + card.offsetHeight - 23), x = card.offsetLeft - box.offsetLeft; return `M${mine.x + 6} ${mine.y}${Math.abs(y - mine.y) < 1 ? "" : `L${x - 28} ${y}`}H${x}`; })() : "");
}
new ResizeObserver(() => { measure(); draw(); }).observe(box);

// ---- the pointer: the pins themselves take no clicks, so a drag can begin on one
const find = (e, reach) => {
  const b = box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
  if (x < 0 || y < 0 || x > b.width || y > b.height || e.target.closest("a, button, .story, h1, p, li")) return null;
  const on = spots.find(({ label: q }) => q && x > q.l - 4 && x < q.r + 4 && y > q.t && y < q.b);
  return on ?? spots.map((m) => ({ m, far: Math.hypot(m.x - x, m.y - y) })).filter((o) => o.far < reach).sort((a, b) => a.far - b.far)[0]?.m;
};
const pointAt = (x) => { if (x === pointed) return; pointed = x; if (s) s.hush = !!x;      // the globe waits under the pointer
  for (const p of [...places, ...areas]) p.button.toggleAttribute("data-on", Boolean(x) && (p === x)); draw(); };
opening.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse" || e.buttons) return;
  const button = e.target.closest?.("[data-id], [data-area]"), hit = button ? null : find(e, 16);
  opening.toggleAttribute("data-hit", Boolean(hit));
  pointAt(button ? [...places, ...areas].find((x) => x.button === button) : hit ? hit.of : null);
});
opening.addEventListener("pointerleave", () => { opening.removeAttribute("data-hit"); pointAt(null); });
let from = null;
opening.addEventListener("pointerdown", (e) => { from = e.isPrimary ? { x: e.clientX, y: e.clientY, touch: e.pointerType !== "mouse" } : null; });
opening.addEventListener("click", (e) => {
  if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 6) return;
  const hit = find(e, from.touch ? 28 : 16);
  if (hit) show(hit.of.id === open ? "" : hit.of.id);
});

// ---- opening and closing a place
function show(id, { button } = {}) {
  const url = new URL(location);
  id ? url.searchParams.set("place", id) : url.searchParams.delete("place");
  for (const name of ["search", "year"]) url.searchParams.delete(name);
  url.hash = "";
  if (url.href !== location.href) history.pushState(null, "", url.href);
  filter.set({ place: id, search: "", year: "" }, { push: false, animate: false });
  if (!id) return;
  const story = places.find((p) => p.id === id)?.story;
  // with the keyboard one goes on into the card, and Escape leads back
  if (button?.matches(":focus-visible")) story?.focus({ preventScroll: true });
  // on a phone the globe moves up, so that place and card are seen together
  if (narrow.matches && story) scrollTo({ top: box.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--head")) || 56) - 8, behavior: quiet.matches ? "instant" : "smooth" });
}
function follow() {                        // the state has changed, by whatever way
  const id = filter.state.place ?? "";
  news.toggleAttribute("data-rows", Object.values(filter.state).some((v) => v.trim()));
  if (id === open) return;
  open = [...places, ...areas].some((x) => x.id === id) ? id : "";
  for (const p of places) {
    const on = p.id === open;
    p.button.setAttribute("aria-expanded", String(on));
    p.story.hidden = !on;
    if (on) step(p.story, 0);
  }
  for (const a of areas) a.button.setAttribute("aria-pressed", String(a.id === open));
  if (open && narrow.matches) { const b = [...places, ...areas].find((x) => x.id === open).button, list = $(".places-list"); list.scrollTo({ left: b.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft - (list.clientWidth - b.offsetWidth) / 2, behavior: quiet.matches ? "instant" : "smooth" }); }
  opening.toggleAttribute("data-open", places.some((p) => p.id === open));
  whole.hidden = !open;
  opening.toggleAttribute("data-near", Boolean(places.find((p) => p.id === open)?.area?.near || areas.find((a) => a.id === open)?.near));
  turn();
  measure();
  draw();
}
const step = (story, to) => {
  const all = $$(".visit", story), now = to === 0 ? 0 : Math.min(Math.max(all.findIndex((v) => !v.hidden) + to, 0), all.length - 1);
  all.forEach((v, i) => (v.hidden = i !== now));
  for (const b of $$("[data-step]", story)) b.disabled = b.dataset.step < 0 ? now === 0 : now === all.length - 1;
};
$(".places").addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  const id = button.dataset.id ?? button.dataset.area;
  if (id) show(id === open ? "" : id, { button });
  else if (button.dataset.step) step(button.closest(".story"), Number(button.dataset.step));
  else if ("close" in button.dataset) close();
});
const close = () => { const p = places.find((x) => x.id === open), inside = p?.story.contains(document.activeElement); show(""); if (inside) p.button.focus({ preventScroll: true }); };
addEventListener("keydown", (e) => { if (e.key === "Escape" && open && opening.contains(document.activeElement) && !$("dialog[open]")) close(); });
whole.addEventListener("click", () => { moved = true; if (open) show(""); else turn(); whole.hidden = true; measure(); });
// the place under a post leads to the globe
news.addEventListener("click", (e) => {
  const button = e.target.closest("[data-goto]");
  if (!button) return;
  scrollTo({ top: 0, behavior: quiet.matches ? "instant" : "smooth" });
  show(button.dataset.goto);
});

// ---- the list
for (const chip of $$("a[data-value]", news)) { chip.setAttribute("role", "button"); chip.addEventListener("click", (e) => !(e.ctrlKey || e.metaKey) && e.preventDefault()); chip.addEventListener("keydown", (e) => { if (e.key === " ") { e.preventDefault(); chip.click(); } }); }
const update = () => {
  follow();
  for (const s of $$("[data-plural]", news)) s.hidden = $("[data-shown]", s.parentElement).textContent === "1";
  for (const chip of $$("a[data-value]", news)) chip.setAttribute("aria-disabled", String(Boolean(chip.dataset.value) && $("small", chip).textContent === "0" && chip.getAttribute("aria-pressed") !== "true"));
};
document.addEventListener("filter", update);

filters();
update();                                 // site.js may have started the filters before this script was here
// a link to a place shows the globe, not the list
if (open && !location.hash && performance.getEntriesByType("navigation")[0]?.type === "navigate") scrollTo({ top: 0, behavior: "instant" });

// ---- the scene, last
import("../scene/stage.js").then(({ stage, scenes }) => {
  s = stage(opening, "news");
  views = scenes().then(makeViews);
  s.on("frame", draw);
  s.on("hold", () => { moved = true; if (whole.hidden) { whole.hidden = false; measure(); } });
  s.on("live", () => { if (at === "news") s.hand?.limits({ lat: 38 }); measure(); turn(); draw(); });
  s.ready.then(draw);
  views.then(() => requestAnimationFrame(draw));
}).catch((error) => console.error("news: no scene", error));
