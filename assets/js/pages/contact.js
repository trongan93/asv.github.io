// Contact page: the ruler of heights, the tools of the map, the card of a place, copy buttons, and the view in the address
// (?view=earth | taipei | campus | lat,lon,height). The map itself is figures/map.js, the scene scene/stage.js.
import { stage } from "../scene/stage.js";
import { mount, STOPS, LOW, HIGH } from "../figures/map.js";

const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
const upright = matchMedia("(min-width: 1000px)");          // the ruler stands beside the map; on smaller screens it lies under it
const way = $(".way"), view = $(".way-view"), box = $(".stage", way), fall = $(".fall", way), slider = $("input", fall), mark = $(".fall-mark", fall), value = $("output", fall), card = $(".spot", way);

// ---- copying: what stands on the page at that moment. The mail address in the source of the live page is scrambled
// (Cloudflare) and put right by a script, so it must not be taken from the source or from an attribute.
for (const button of $$("[data-copy-of]")) {
  const label = $("span", button), before = label.innerHTML; let back;
  button.addEventListener("click", async () => {
    const from = document.getElementById(button.dataset.copyOf), lines = $$(":scope > span", from);
    const text = (lines.length ? lines.map((l) => l.textContent.trim()).join("\n") : from.textContent.trim()).replace(/[ \t\u00a0]+/g, " ");
    clearTimeout(back); label.style.minWidth = `${label.offsetWidth}px`;
    try { await navigator.clipboard.writeText(text); label.textContent = "已複製 Copied"; button.dataset.done = ""; } catch { label.textContent = "無法複製 Not copied"; getSelection().selectAllChildren(from); }
    back = setTimeout(() => { label.innerHTML = before; label.style.minWidth = ""; delete button.dataset.done; }, 2000);
  });
}

// ---- heights
const at = (alt) => Math.log(alt / LOW) / Math.log(HIGH / LOW), altAt = (p) => LOW * (HIGH / LOW) ** p;
const km = (alt) => (alt >= 1000 ? Math.round(alt / 10) * 10 : alt >= 100 ? Math.round(alt / 5) * 5 : alt >= 10 ? Math.round(alt) : Math.round(alt * 10) / 10).toLocaleString("en-US");
const stops = $$("[data-stop]", fall);

function rule() {                                            // a slide rule: the marks stand at 1, 2, 3 ... 10, 20, 30 ... kilometres
  const long = upright.matches ? fall.clientHeight : fall.clientWidth; let d = "";
  if (!long) return;
  for (let ten = 0.1; ten <= HIGH; ten *= 10) for (let n = 1; n < 10; n++) {
    const h = n * ten; if (h < LOW * 0.999 || h > HIGH * 1.001) continue; const p = Math.round((1 - at(h)) * long) + 0.5, l = n === 1 ? 15 : n === 5 ? 10 : 6; d += upright.matches ? `M0 ${p}h${l}` : `M${p} 0v${l}`;
  }
  $("path", fall).setAttribute("d", d);
  for (const b of stops) b.style.setProperty("--p", 1 - at(STOPS[b.dataset.stop].alt));
}
let was = "";
function moved(v) {
  const p = at(v.alt); mark.style.setProperty("--p", 1 - p); slider.value = Math.round(p * 1000);
  const text = `${km(v.alt)} km`; if (value.textContent !== text) { value.textContent = text; slider.setAttribute("aria-valuetext", text); }
  bar(); place();
  const now = map?.at ?? ""; if (now !== was) { was = now; for (const b of stops) b.setAttribute("aria-pressed", String(b.dataset.stop === now)); }
}

// ---- the scale bar: as long as the length it names
const scale = $(".way-km", way);
function bar() {
  if (!map) return; const px = map.perKm(), room = upright.matches ? 118 : 88; let ten = 10 ** Math.floor(Math.log10(room / px)), n = [5, 2, 1].find((k) => k * ten * px <= room) ?? 1; const l = n * ten;
  scale.style.width = `${l * px}px`; const text = l >= 1 ? `${l.toLocaleString("en-US")} km` : `${Math.round(l * 1000)} m`; if (scale.textContent !== text) scale.textContent = text;
}

// ---- the card of a place
let open = null;
function show(n) {
  open = n; card.hidden = !n; if (!n) return;
  $("[data-zh]", card).textContent = n.k === "exit" ? `${n.of[0]} ${n.zh} 號出口` : n.zh; $("[data-en]", card).textContent = n.k === "exit" ? `${n.of[1]}, exit ${n.zh}` : n.en;
  $("[data-kind]", card).innerHTML = `<span lang="zh-Hant">${n.word[0]}</span> <span lang="en">${n.word[1]}</span>${n.ref ? ` <b>${n.ref}</b>` : ""}`;
  const lab = n.k === "lab"; $(".spot-far", card).hidden = lab; $(".spot-lab", card).hidden = !lab;
  if (!lab) for (const e of $$("[data-far]", card)) e.textContent = n.km < 1 ? `${Math.round(n.km * 100) * 10} m` : `${n.km < 20 ? n.km.toFixed(1) : Math.round(n.km)} km`;
  place();
}
function place() {                                           // beside its place, and always inside the picture
  if (!open || card.hidden) return; const p = map.see(open), w = card.offsetWidth, h = card.offsetHeight, W = box.clientWidth, H = box.clientHeight, side = upright.matches ? 132 : 12;
  if (!p.visible || p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) return map.pick(null);
  const x = Math.min(Math.max(p.x - w / 2, side), W - w - 12), above = p.y - h - (open.k === "lab" ? 66 : 22), y = above > (upright.matches ? 92 : 12) ? above : p.y + 26;
  card.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

// ---- together
// no name of the map stands under the header, the ruler or the tools
function avoid() {
  const b = box.getBoundingClientRect(), out = upright.matches ? [{ l: 0, r: b.width, t: 0, b: 82 }] : [];
  for (const e of $$(".fall-stops button, .way-foot, .way-from, .way-tools", way)) { const r = e.getBoundingClientRect(); if (r.width && r.top < b.bottom) out.push({ l: r.left - b.left, r: r.right - b.left, t: r.top - b.top, b: r.bottom - b.top }); }
  return out;
}
const s = stage(box, "contact"), wanted = new URLSearchParams(location.search).get("view") ?? "";
let map = null;
map = mount(box, { stage: s, base: new URL(box.dataset.map, location), avoid, onMove: (v) => map && moved(v), onPick: show, onRest: keep });
window.contactMap = map;                                      // for the console and for tests
function keep(v) {
  const url = new URL(location), stop = map.at, text = stop === "taiwan" ? "" : stop || `${v.lat.toFixed(v.alt < 10 ? 5 : 3)},${v.lon.toFixed(v.alt < 10 ? 5 : 3)},${+v.alt.toPrecision(3)}`;
  if (text) url.searchParams.set("view", text); else url.searchParams.delete("view");
  url.search = url.search.replaceAll("%2C", ","); if (url.href !== location.href) history.replaceState(history.state, "", url);
}
rule(); moved(map.view);
const again = new ResizeObserver(() => { rule(); bar(); }); again.observe(fall); again.observe(box); upright.addEventListener("change", rule);
if (STOPS[wanted]) { if (wanted !== "taiwan") map.set(STOPS[wanted]); }
else if (wanted) { const [lat, lon, alt] = wanted.split(",").map(Number); if ([lat, lon, alt].every(Number.isFinite) && alt > 0) map.set({ lat, lon, alt }); }

const ahead = () => { if (!navigator.connection?.saveData) for (const n of ["taipei", "campus"]) map.load(n); };
const come = () => (window.requestIdleCallback ? requestIdleCallback(ahead, { timeout: 4000 }) : setTimeout(ahead, 2500));
document.readyState === "complete" ? come() : addEventListener("load", come, { once: true });

fall.addEventListener("click", (e) => { const b = e.target.closest("[data-stop]"); if (b) map.fly(b.dataset.stop); });
slider.addEventListener("input", () => map.height(altAt(slider.value / 1000)));
slider.addEventListener("keydown", (e) => {                  // one mark at a time, or from stop to stop
  const d = { ArrowUp: 1, ArrowLeft: 1, ArrowDown: -1, ArrowRight: -1 }[e.key], far = { PageUp: 1, PageDown: -1 }[e.key];
  if (e.key === "Home") map.fly("earth"); else if (e.key === "End") map.fly("campus");
  else if (d) map.zoom(1.35 ** d);
  else if (far) { const all = Object.values(STOPS), names = Object.keys(STOPS), i = far > 0 ? all.findLastIndex((x) => x.alt > map.view.alt * 1.05) : all.findIndex((x) => x.alt < map.view.alt * 0.95); if (i >= 0) map.fly(names[i]); }
  else return;
  e.preventDefault();
});
for (const b of $$("[data-zoom]", way)) b.addEventListener("click", () => map.zoom(b.dataset.zoom === "in" ? 0.55 : 1 / 0.55));
for (const b of $$("[data-fly]")) b.addEventListener("click", () => {
  const r = box.getBoundingClientRect(); if (!upright.matches) scrollTo({ top: r.top + scrollY - 70, behavior: quiet.matches ? "instant" : "smooth" });
  map.fly(b.dataset.fly).then(() => map.at === b.dataset.fly && map.pick(null));
});
$("[data-close]", card).addEventListener("click", () => { map.pick(null); box.focus({ preventScroll: true }); });
addEventListener("keydown", (e) => { if (e.key === "Escape" && open && view.contains(document.activeElement)) map.pick(null); });
