// Runs on every page: header, menu, appearance, tooltips, links to headings; loads the parts a page uses.

const root = document.documentElement;
const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
export const quiet = matchMedia("(prefers-reduced-motion: reduce)");
// the id in the address, or "" for one that cannot be read ("#%E0%A4%A")
export const hashId = (hash = location.hash) => { try { return decodeURIComponent(hash.slice(1)); } catch { return ""; } };

// ---- parts: a module is fetched only where its selector is on the page, and called once for each element.
// "near" = when the element comes within a screen of the window; "now" = at once.
const parts = [
  [".scale", "now", () => import("./parts/scale.js")],
  [".clock", "near", () => import("./parts/clock.js")],
  [".fig[data-figure]", "near", () => import("./parts/figure.js")],
  [".article", "now", () => import("./parts/article.js")],
  [".article", "now", () => import("./parts/lightbox.js")],
  [".compare", "near", () => import("./parts/compare.js")],
  [".finder--in", "now", () => import("./parts/finder.js")],
  [".search-box, [data-filter], [data-item]", "now", () => import("./parts/filters.js")],
  [".row > details", "now", () => import("./parts/rows.js")],
  ["[data-copy]", "near", () => import("./parts/copy.js")],
  [".strip", "near", () => import("./parts/strip.js")],
  [".opening[data-scene]", "near", () => import("./scene/stage.js")],
];
for (const [selector, when, load] of parts) {
  const start = (element) => load().then((part) => part.default(element)).catch((error) => console.error(selector, error));
  const near = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { near.unobserve(e.target); start(e.target); } }), { rootMargin: "100%" });
  $$(selector).forEach((element) => (when === "now" ? start(element) : near.observe(element)));
}

// ?explore=... opens 自由把玩 Explore on every page, on those without a scene as well
if (new URLSearchParams(location.search).has("explore")) import("./scene/stage.js");

// the opening flight of the home page, when the head has decided that it plays
if (root.dataset.intro !== undefined) import("./scene/intro.js").then((film) => film.play()).catch((error) => { console.error("intro", error); delete root.dataset.intro; });

// ---- header
const header = $(".site-header");
const scrolled = () => header.toggleAttribute("data-scrolled", scrollY > 24);
addEventListener("scroll", scrolled, { passive: true });
scrolled();

// ---- menu of narrow screens
const menu = $(".menu");
const opener = $("[data-menu]");
opener.addEventListener("click", () => menu.showModal());
$("[data-close]", menu).addEventListener("click", () => menu.close());
menu.addEventListener("click", (e) => { if (e.target.closest("a[aria-current=page]") && !e.metaKey && !e.ctrlKey) { e.preventDefault(); menu.close(); scrollTo({ top: 0, behavior: quiet.matches ? "instant" : "smooth" }); } });
matchMedia("(min-width: 1041px)").addEventListener("change", (e) => e.matches && menu.close());
addEventListener("pageshow", (e) => e.persisted && menu.close());

// ---- finder: the window opens at once, its script and its index come with the first use.
// Anything may open it: document.dispatchEvent(new CustomEvent("finder:open", { detail: { query: "SAR" } }))
const finder = $("dialog.finder");
document.addEventListener("finder:open", (e) => {
  if (!finder.open) finder.showModal();
  import("./parts/finder.js").then((part) => part.default(finder, e.detail?.query)).catch((error) => console.error("finder", error));
});
const find = (from) => document.dispatchEvent(new CustomEvent("finder:open", { detail: { from } }));
$$("[data-finder]").forEach((button) => button.addEventListener("click", () => { menu.close(); find(button); }));
addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.target.closest?.("input, textarea, select, [contenteditable]")) return;
  e.preventDefault();
  find(document.activeElement);
});

// ---- appearance: the three switches (header, menu, footer) and the note under the first
const clock = (ms) => new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit" });
const showMode = () => {
  $$("[data-theme-switch] input").forEach((input) => (input.checked = input.value === sky.mode));
  const { rise, set } = sky.day(sky.now());
  $("[data-sun-times]").innerHTML = `自動：跟著臺北的太陽。今天日出 ${clock(rise)}、日落 ${clock(set)}。<br><span lang="en">Auto follows the Sun in Taipei: up at ${clock(rise)}, down at ${clock(set)} today.</span>`;
};
$$("[data-theme-switch]").forEach((group) => group.addEventListener("change", (e) => (sky.mode = e.target.value)));
document.addEventListener("sky", showMode);
showMode();

// ---- do the scenes move by themselves? The switch beside the appearance; stage.js reads html[data-motion]
const motions = $$("[data-motion-switch]");
const showMotion = () => motions.forEach((input) => { input.checked = !quiet.matches && root.dataset.motion !== "off"; input.disabled = quiet.matches; });
motions.forEach((input) => input.addEventListener("change", () => {
  if (input.checked) delete root.dataset.motion; else root.dataset.motion = "off";
  try { input.checked ? sessionStorage.removeItem("motion") : sessionStorage.setItem("motion", "off"); } catch {}
  document.dispatchEvent(new Event("motion"));
}));
document.addEventListener("motion", showMotion);
quiet.addEventListener("change", showMotion);
showMotion();

// ---- tooltips: <a data-tooltip="...">. For a word of help; nothing that is needed may stand only here.
const popovers = "popover" in HTMLElement.prototype;
const tip = Object.assign(document.createElement("div"), { className: "tip", id: "tip" });
tip.popover = "manual";
tip.setAttribute("role", "tooltip");
let waiting, owner;
const hide = () => { clearTimeout(waiting); owner?.removeAttribute("aria-describedby"); owner = null; if (tip.isConnected && tip.matches(":popover-open")) tip.hidePopover(); };
const show = (element) => {
  owner = element;
  tip.textContent = element.dataset.tooltip.trim();
  document.body.append(tip);
  tip.showPopover();
  element.setAttribute("aria-describedby", "tip");
  const a = element.getBoundingClientRect(), b = tip.getBoundingClientRect();
  tip.style.left = `${Math.max(8, Math.min(innerWidth - b.width - 8, a.left + (a.width - b.width) / 2))}px`;
  tip.style.top = `${a.top - b.height - 8 > 0 ? a.top - b.height - 8 : a.bottom + 8}px`;
};
const wanted = (e) => { const el = popovers && e.target.closest?.("[data-tooltip]"); return el && el.dataset.tooltip.trim() ? el : null; };
document.addEventListener("pointerover", (e) => { if (e.pointerType !== "mouse") return; const el = wanted(e); if ((el ?? null) === (owner ?? null)) return; hide(); if (el) waiting = setTimeout(show, 260, el); });
document.addEventListener("focusin", (e) => { const el = wanted(e); if (el?.matches(":focus-visible")) { hide(); waiting = setTimeout(show, 0, el); } });
for (const type of ["focusout", "pointerdown", "scroll"]) addEventListener(type, hide, { passive: true, capture: true });
addEventListener("keydown", (e) => e.key === "Escape" && hide());

// ---- links into the page glide. Back and Forward do not: while the page still glides, the next step would store a wrong place
let gliding;
addEventListener("click", (e) => {
  const a = !e.defaultPrevented && e.target.closest?.("a[href*='#']");
  if (!a || a.pathname !== location.pathname || a.search !== location.search) return;
  clearTimeout(gliding);
  root.dataset.glide = "";
  gliding = setTimeout(() => delete root.dataset.glide, 1500);
});
addEventListener("scrollend", () => delete root.dataset.glide);

// ---- old links to a heading whose address has changed since: "#-our-paper", "#find-us--實驗室位置". The heading with the same words is the one
const wordsOf = (text) => text.toLowerCase().match(/\p{Script=Han}+|[a-z\d]+/gu) ?? [];
const oldAddress = () => {
  const id = hashId(), words = wordsOf(id);
  if (!words.length || document.getElementById(id)) return;
  const places = $$("main :is(section, h1, h2, h3, h4)[id], main :is(h1, h2, h3)").map((element) => [element, new Set(wordsOf(`${element.id} ${/^H/.test(element.tagName) ? element.textContent : ""}`))]);
  const fits = places.filter(([, set]) => words.every((word) => set.has(word))).sort((a, b) => a[1].size - b[1].size);
  fits[0]?.[0].scrollIntoView({ behavior: "instant" });
};
addEventListener("hashchange", oldAddress);
oldAddress();

// ---- headings of running text can be linked to: the sign appears beside them
for (const heading of $$(".prose :is(h2, h3)[id]")) {
  const a = document.createElement("a");
  a.className = "anchor";
  a.href = `#${heading.id}`;
  a.setAttribute("aria-label", "這一段的連結 Link to this section");
  heading.append(a);
}
