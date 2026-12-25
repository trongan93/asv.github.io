// Home page. The four themes steer the sky of the opening, each with one thing to work by hand: the side door, the border between
// radar and optical, the port and its picture, the satellite on its orbit. Lab News: the picture belongs to the row pointed at.
import { stage } from "../scene/stage.js";

const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const quiet = matchMedia("(prefers-reduced-motion: reduce)"), narrow = matchMedia("(max-width: 900px)");
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);

const opening = $(".opening"), box = $(".stage", opening), s = stage(opening), cells = $$(".theme"), sets = $$(".tool-set", opening), explore = $(".stage-explore", opening);
opening.append($("#sky").content.cloneNode(true));
const sky = $(".sky", opening), lines = Object.fromEntries($$("path[class]", $(".sky-lines", sky)).map((p) => [p.getAttribute("class"), p]));
const names = cells.map((c) => c.dataset.theme), OBJECT = { "onboard-ai": "optical", "sar-fusion": "sar" };

// ---- the tool of a theme stands in the picture, before the themes: say that it is there, and give the keyboard a way to it
const TOOL = { "onboard-ai": ["側板", "side door"], "sar-fusion": ["光學與雷達的分界", "border between optical and radar"], "detection-tracking": ["雷達或光學影像", "radar or optical picture"], "comms-security": ["衛星位置", "satellite position"] };
const say = Object.assign(document.createElement("p"), { className: "sr" }); say.setAttribute("role", "status"); opening.append(say);
const toTool = Object.assign(document.createElement("button"), { type: "button", className: "to-tool", innerHTML: `<span lang="zh-Hant">到上方的工具</span> <span lang="en">Go to the tool above</span>` });
toTool.addEventListener("click", () => {
  const set = sets.find((t) => !t.hidden); if (!set) return;
  (set.querySelector("input:checked") ?? set.querySelector("button, input")).focus({ preventScroll: true }); set.scrollIntoView({ block: "center", behavior: quiet.matches ? "auto" : "smooth" });
});
function tell(id) {
  say.innerHTML = id ? `<span lang="zh-Hant">上方的工具：${TOOL[id][0]}。</span> <span lang="en">Tool above: ${TOOL[id][1]}.</span>` : "";
  id ? $(".theme-name", cells[names.indexOf(id)]).after(toTool) : toTool.remove();
}

// ---------------------------------------------------------------- choosing a theme
let now = "", there = false, asked = 0;
async function choose(id, { ms = 1300, push = true, tour = false } = {}) {
  if (!names.includes(id)) id = "";
  const mine = ++asked;
  opening.dataset.scene = id || "home";                      // site.js asks for this one when it starts the stage, before or after us
  now = id; there = false; sky.removeAttribute("data-on"); opening.toggleAttribute("data-themed", !!id);
  for (const c of cells) { const on = c.dataset.theme === id; $("button", c).setAttribute("aria-pressed", on); c.toggleAttribute("data-now", on); }
  if (id) open(id);
  for (const t of sets) t.hidden = t.dataset.for !== id;
  tell(tour ? "" : id);
  explore.search = `?explore=${id ? OBJECT[id] ?? "earth" : "optical"}`;
  if (push) { const u = new URL(location); id ? u.searchParams.set("theme", id) : u.searchParams.delete("theme"); u.hash = ""; history.pushState(null, "", u); }
  for (const k in tools) if (k !== id) tools[k].leave?.();
  tools[id]?.start?.();
  await s.go(id || "home", { ms });
  if (mine !== asked) return;
  there = true; sky.dataset.on = id || "home"; tools[id]?.arrive?.(); draw();
}
// on a phone one text at a time
const open = (id) => { for (const c of cells) c.toggleAttribute("data-open", c.dataset.theme === id); };
for (const c of cells) $("button", c).addEventListener("click", () => { const id = c.dataset.theme, mine = kept === id; kept = ""; choose(now === id && !mine ? "" : id); });
let kept = "";                                                 // the theme in the picture when a touch ended the round: a press on its name keeps it
const wanted = () => new URLSearchParams(location.search).get("theme") ?? "";
addEventListener("popstate", () => { if (wanted() !== now && !new URLSearchParams(location.search).has("explore")) choose(wanted(), { push: false }); });

// ---------------------------------------------------------------- lines and names over the picture
const at = (el, x, y) => { el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; };
const show = (el, yes) => el.toggleAttribute("data-shown", !!yes);
const tools = {};
let W = 0, H = 0, F = 0;                                       // width and height of the picture, and where the line of tools begins in it
function measure() { W = box.clientWidth; H = box.clientHeight; F = explore.parentNode.offsetTop - box.offsetTop; sky.style.top = `${box.offsetTop}px`; sky.style.height = `${H}px`; explore.parentNode.style.setProperty("--f", `${F}px`); draw(); }
function draw() {
  if (document.documentElement.dataset.exploring !== undefined) return;
  const live = s.live && there;
  for (const n in lines) if (n !== tools[now]?.line) lines[n].setAttribute("d", "");
  if (live) tools[now]?.draw?.(); else $$("[data-shown]", sky).forEach((e) => show(e, false));
}
s.on("frame", draw); s.on("live", () => { if (now === "" || there) sky.dataset.on = now || "home"; draw(); });
new ResizeObserver(measure).observe(box);

// ---- the satellites say their name to the pointer
// where the name ends, in metres of the craft from its anchor: beside the telescope and under the wing, or beyond the tip of the wing.
// Both names stand away from the other satellite.
const craft = $(".sky-name--craft", sky), CRAFT = { optical: ["optical.telescope", "光學衛星", "Optical satellite", -1, 0], sar: ["sar.bus", "SAR 衛星", "SAR satellite", -11.9, 0] };
tools[""] = { draw() {
  const k = CRAFT[opening.dataset.under], p = k && s.anchor(k[0]); show(craft, k && !s.hand?.holding && W > 900);
  if (!k) return; if (craft.dataset.k !== k[1]) { craft.dataset.k = k[1]; craft.innerHTML = `<span lang="zh-Hant">${k[1]}</span> <span lang="en">${k[2]}</span>`; }
  at(craft, Math.max(p.x + k[3] * p.ppm - craft.offsetWidth, 12), Math.max(p.y + k[4] * p.ppm - craft.offsetHeight / 2, 92));
} };
new MutationObserver(() => { if (there && s.live) (tools[now]?.over ?? tools[""].draw)(); }).observe(opening, { attributes: true, attributeFilter: ["data-under"] });

// ---- on-board AI: the side door, and what lies behind it
const door = $("[data-door]", opening), parts = $$("[data-part]", sky);
tools["onboard-ai"] = {
  line: "line",
  start() { this.label(true); },
  over() {},
  label(isOpen) { $("[data-when=open]", door).hidden = !isOpen; $("[data-when=shut]", door).hidden = isOpen; },
  draw() {
    const isOpen = s.target.optical.bay > 0.5, wide = W > 900; this.label(isOpen); let d = "";
    const base = s.anchor("optical.bay"), lx = wide ? clamp(base.x - 150, 480, W - 330) : 12, ly = wide ? Math.min(base.y + 104, H - 220) : Math.min(base.y + 78, F - 8 - 2 * 28);
    parts.forEach((el, i) => {
      const p = s.anchor(el.dataset.part), ok = p.visible && p.facing !== false && s.state.optical.bay > 0.6; show(el, ok); if (!ok) return;
      const y = ly + i * (wide ? 34 : 28), w = el.offsetWidth; at(el, wide ? lx - w : lx, y); const x0 = wide ? lx + 4 : lx + w + 4;
      d += `M${x0} ${y + el.offsetHeight / 2}H${(x0 + (p.x - x0) * 0.42).toFixed(1)}L${p.x.toFixed(1)} ${p.y.toFixed(1)}m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0`;
    });
    lines.line.setAttribute("d", d);
  },
};
door.addEventListener("click", () => { const isOpen = s.target.optical.bay > 0.5; s.go({ optical: { bay: isOpen ? 0 : 1 } }, { ms: 1500 }); draw(); });

// ---- SAR and optical fusion: the border between the two strips, a line from north to south
const range = $("[data-border]", opening), grip = $(".border-grip", sky), sides = $$(".border-name", sky);
const BOX = { w: 119.25, e: 122.4, n: 25.55, s: 21.65 };
let border = 0.5, wish = null;
function setBorder(f) {
  border = clamp(f, 0, 1); range.value = Math.round(border * 100); range.setAttribute("aria-valuetext", `光學 Optical ${Math.round(border * 100)}%, 雷達 Radar ${Math.round(100 - border * 100)}%`);
  wish ??= requestAnimationFrame(() => {
    wish = null; if (now !== "sar-fusion") return;
    const old = s.target.drape, radar = old.find((d) => d.id === "radar"), optical = old.find((d) => d.id === "optical"); if (!radar || !optical) return;
    const east = 1 - border;                                     // the scene counts from the east
    s.go({ drape: [{ ...radar, from: 0, to: east, opacity: east > 0.01 ? 1 : 0 }, { ...optical, from: east, to: 1, opacity: border > 0.01 ? 1 : 0 }] }, { ms: 0 }); draw();
  });
}
tools["sar-fusion"] = {
  line: "edge",
  start() { border = 0.5; range.value = 50; },
  over() {},
  draw() {
    const lon = BOX.w + border * (BOX.e - BOX.w), points = Array.from({ length: 9 }, (_, i) => s.project(BOX.s + (BOX.n + 0.12 - BOX.s) * (i / 8), lon));
    const top = points[8], foot = H - (W > 900 ? 104 : 146), inside = points.filter((p) => p.y < foot), mid = s.project(W > 900 ? 23.95 : 24.5, lon), ok = top.visible;
    show(grip, ok); sides.forEach((e) => show(e, ok)); if (!ok) return lines.edge.setAttribute("d", "");
    lines.edge.setAttribute("d", `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}`);
    at(grip, mid.x, clamp(mid.y, 60, inside.length ? foot : H)); at(sides[0], top.x - 12 - sides[0].offsetWidth, top.y - 15); at(sides[1], top.x + 12, top.y - 15);
    sides[0].toggleAttribute("data-dim", border < 0.04); sides[1].toggleAttribute("data-dim", border > 0.96);
  },
};
range.addEventListener("input", () => setBorder(range.value / 100));
let hold = null;
grip.addEventListener("pointerdown", (e) => { hold = e.pointerId; grip.setPointerCapture(hold); grip.toggleAttribute("data-held", true); opening.dataset.used = ""; e.preventDefault(); });
grip.addEventListener("pointermove", (e) => {
  if (hold !== e.pointerId) return; const r = box.getBoundingClientRect(), g = s.unproject(e.clientX - r.left, e.clientY - r.top); if (g) setBorder((g.lon - BOX.w) / (BOX.e - BOX.w));
});
for (const t of ["pointerup", "pointercancel"]) grip.addEventListener(t, () => { hold = null; grip.removeAttribute("data-held"); });

// ---- detection and tracking: the approach to the port of Taichung, 12 by 8 km, and its picture
const port = $(".port", sky), inset = $(".inset", sky), words = $("figcaption", inset), radios = $$("[name=port]", opening), PORT = { w: 120.3985, e: 120.5166, n: 24.2981, s: 24.2259 };
let shut = false;
function openPort(yes) { inset.hidden = !yes; port.setAttribute("aria-expanded", yes); (narrow.matches ? $(`#theme-detection-tracking`) : inset).append(words); words.hidden = !yes; draw(); }
tools["detection-tracking"] = {
  line: "line",
  start() { openPort(false); },
  leave() { openPort(false); },
  arrive() { inset.style.left = inset.style.width = ""; if (!shut) openPort(true); },
  over() {},
  draw() {
    const a = s.project(PORT.n, PORT.w), b = s.project(PORT.s, PORT.e), ok = a.visible && b.visible, w = Math.max(b.x - a.x, 22), h = Math.max(b.y - a.y, 15), x = (a.x + b.x - w) / 2, y = (a.y + b.y - h) / 2;
    show(port, ok); port.style.width = `${w}px`; port.style.height = `${h}px`; at(port, x, y); let d = "";
    if (ok && !inset.hidden) {
      // it opens in the room between the words and the port, and stays there when the map is moved
      if (!inset.style.left && W > 900) { const from = $(".opening-text", opening).getBoundingClientRect().right + 26; const wide = Math.min(308, x - from - 34); inset.style.width = `${Math.round(wide)}px`; inset.style.left = `${Math.round(Math.max(from, x - 64 - wide))}px`; }
      const i = $(".inset-pic", inset), l = inset.offsetLeft, t = inset.offsetTop, r = l + i.offsetWidth, u = t + i.offsetHeight;
      // from the corners of the square to those of the picture that see it
      if (x > r) d = `M${r} ${t}L${x} ${y}M${r} ${u}L${x} ${y + h}`; else if (y > u) d = `M${l} ${u}L${x} ${y}M${r} ${u}L${x + w} ${y}`;
    }
    lines.line.setAttribute("d", d);
  },
};
port.addEventListener("click", () => { shut = !inset.hidden; openPort(inset.hidden); });
$("[data-close]", inset).addEventListener("click", () => { shut = true; openPort(false); port.focus({ preventScroll: true }); });
for (const r of radios) r.addEventListener("change", () => { for (const e of [...$$("[data-in]", inset), ...$$("[data-in]", words)]) { e.hidden = e.dataset.in !== r.value; if (e.loading) e.loading = "eager"; } if (inset.hidden) openPort(true); });

// ---- communications: the satellite goes on along its orbit, 600 km up, and the camera keeps Taipei in the picture. The link is there
// as long as the satellite stands above the horizon of Taipei.
const orbit = $("[data-orbit]", opening), taipei = $(".sky-name--place", sky), read = $(".link-read", sky), R = 6371, D = Math.PI / 180, TPE = { lat: 25.04, lon: 121.54 }, FROM = -3, TO = 50;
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
  ["onboard-ai", "memory", () => lit("optical.bay.memory")], ["onboard-ai", "FPGA", () => lit("optical.bay.fpga")],
  ["sar-fusion", "synthetic aperture radar", () => glide(0)], ["sar-fusion", "optical imagery", () => glide(1)],
  ["detection-tracking", "Maritime", () => openPort(true)],
];
function lit(name) { s.hand?.flyTo({ optical: { y: 0, p: 0, zoom: 0 } }, { ms: 700 }); if (s.target.optical.bay < 0.5) door.click(); parts.forEach((p) => p.toggleAttribute("data-lit", p.dataset.part === name)); }
function glide(to) { const from = border, t0 = performance.now(), go = (t) => { const k = quiet.matches ? 1 : clamp((t - t0) / 700, 0, 1), e = 1 - (1 - k) ** 3; setBorder(from + (to - from) * e); if (k < 1 && now === "sar-fusion" && hold === null) requestAnimationFrame(go); }; requestAnimationFrame(go); }
for (const [id, word, act] of LINKS) {
  const text = $(`.theme[data-theme="${id}"] .theme-text p`); if (!text) continue;
  const walk = document.createTreeWalker(text, NodeFilter.SHOW_TEXT); let node; const like = new RegExp(word.replace(/ /g, "\\s+"));
  while ((node = walk.nextNode())) { const m = like.exec(node.data); if (!m) continue; const rest = node.splitText(m.index); rest.splitText(m[0].length); const b = Object.assign(document.createElement("a"), { href: `?theme=${id}`, className: "in-picture" }); rest.replaceWith(b); b.append(rest);
    b.addEventListener("click", async (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); if (now !== id) await choose(id); act(); }); break; }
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

// ---------------------------------------------------------------- 「重播開場 Replay」, in the footer beside the switch for motion: the flight from the Everlight Building once more
const replay = $(".stage-replay");
replay?.addEventListener("click", async () => {
  const key = replay.matches(":focus-visible"); if (now) await choose("", { ms: 0 });
  if (scrollY > 2) { scrollTo({ top: 0, behavior: "smooth" }); for (let i = 0; i < 40 && scrollY > 1; i++) await new Promise((r) => setTimeout(r, 25)); if (scrollY > 1) scrollTo({ top: 0, behavior: "instant" }); await new Promise((r) => setTimeout(r, 60)); }
  await (await import("../scene/intro.js")).play({ replay: true }); if (key) explore.focus({ preventScroll: true });
});

// ---------------------------------------------------------------- the round: left alone, the sky shows the four themes by itself, one after the other, and comes home again
// It begins when the page has rested at its top for REST; each picture stands for STAY, and the line over its name fills meanwhile. A touch, a key, the wheel or scrolling ends it for this visit of the page: what is in
// the picture stays, now with its tool. Not with reduced motion, with the motion switch off, on data saver, without the live scene, or when the address has already chosen a theme.
const REST = 7000, STAY = 9000, FLY = 2600, LAPS = 3, ROUND = [...names, ""];
const ACT = { "sar-fusion": (k) => setBorder(0.5 - 0.27 * Math.sin(2 * Math.PI * k)), "comms-security": (k) => { orbit.value = 350 + 50 * (0.5 - 0.5 * Math.cos(Math.PI * k)); orbit.dispatchEvent(new Event("input")); } };      // what the hand could do there, done slowly
// on a phone only the first two names are on the screen: the picture says itself which theme it is. A press on it leads to the text
const tag = Object.assign(document.createElement("a"), { className: "round-name", href: "#themes" }); explore.parentNode.prepend(tag);
tag.addEventListener("click", (e) => { e.preventDefault(); const id = kept || now; kept = ""; if (id) choose(id); $("#themes").scrollIntoView({ block: "start", behavior: "smooth" }); });
const title = (id) => (id ? $$("button [lang]", cells[names.indexOf(id)]).map((e) => e.outerHTML).join(" ") : "");
let round = false, over = quiet.matches || navigator.connection?.saveData || wanted() !== "" || new URLSearchParams(location.search).has("explore"), since = performance.now(), n = -1;
const OPEN = CSS.supports("selector(:popover-open)") ? "dialog[open], :popover-open" : "dialog[open]";
const calm = () => s.live && there && !document.hidden && root.dataset.intro === undefined && root.dataset.exploring === undefined && root.dataset.motion !== "off" && scrollY < innerHeight * 0.2 && !document.querySelector(OPEN);
async function next() {
  if (++n >= LAPS * ROUND.length) return stop();
  const id = ROUND[n % ROUND.length]; tag.innerHTML = title(id); round = true; since = Infinity; opening.dataset.round = ""; await choose(id, { ms: FLY, push: false, tour: true });
  if (!round) return; const t0 = (since = performance.now());
  const act = (t) => { if (!round || now !== id || t - t0 > STAY) return; if (!document.hidden) ACT[id]((t - t0) / STAY); requestAnimationFrame(act); }; if (ACT[id]) requestAnimationFrame(act);
  setTimeout(() => round && now === id && s.soon(ROUND[(n + 1) % ROUND.length]), STAY / 3);
}
// the tool comes when the finger is gone again: else it would appear under it, and the tap would press it
function stop() { over = true; if (!round) return; round = false; setTimeout(() => delete opening.dataset.round, 400); kept = now; setTimeout(() => (kept = ""), 1200); if (now) tell(now); }
if (!over) {
  const beat = setInterval(() => { if (over) return clearInterval(beat); if (!calm()) { if (round && root.dataset.motion === "off") stop(); since = Math.max(since, performance.now() - (round ? STAY / 2 : 0)); return; } if (performance.now() - since > (round ? STAY : REST)) next(); }, 250);
  // before the round a hand only makes it wait; in the round it ends it. What happens during the opening flight belongs to the flight
  const hand = () => { if (root.dataset.intro !== undefined) return; round ? stop() : (since = performance.now()); };
  for (const type of ["pointerdown", "wheel", "touchmove", "keydown"]) addEventListener(type, hand, { passive: true, capture: true });
  addEventListener("scroll", () => scrollY > 40 && hand(), { passive: true });
}

// ---------------------------------------------------------------- start
measure();
if (wanted()) choose(wanted(), { ms: 0, push: false }); else there = true;
