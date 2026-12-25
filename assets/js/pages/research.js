// Research page: what filters.js, rows.js and copy.js do not know about the list of publications.
import { hashId } from "../site.js";
import filters, { filter } from "../parts/filters.js";

const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const papers = $(".papers"), list = $(".list", papers), rail = $(".rail", papers), years = $(".years", papers);
const bars = $$("a", years), views = $$(".views input", papers), rows = $$(".paper", list), heads = $$(".year-head", list);

// ---- years: links without a script, switches with it. Dragging along the bars walks through the years
for (const bar of bars) {
  bar.setAttribute("role", "button");
  bar.addEventListener("click", (e) => e.preventDefault());
  bar.addEventListener("dragstart", (e) => e.preventDefault());
}
years.addEventListener("keydown", (e) => {
  const at = bars.indexOf(document.activeElement), to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: bars.length - 1 }[e.key];
  if (at < 0) return;
  if (e.key === " ") { e.preventDefault(); bars[at].click(); }
  if (to !== undefined) { e.preventDefault(); bars[to]?.focus(); }
});
let from = null, walked = false;
years.addEventListener("pointerdown", (e) => { from = e.button ? null : e.target.closest("a"); walked = false; });
addEventListener("pointermove", (e) => {
  if (!from) return;
  const boxes = bars.map((bar) => bar.getBoundingClientRect()), i = boxes.findIndex((b) => e.clientX >= b.left && e.clientX <= b.right + 4);
  if (i < 0 || (!walked && bars[i] === from)) return;
  if (!walked) list.style.minHeight = `${list.offsetHeight}px`;         // the page keeps its length under the hand
  walked = true;
  if (filter.state.year !== bars[i].dataset.value) filter.set({ year: bars[i].dataset.value }, { push: false, animate: false });
});
const drop = () => { from = null; if (walked) { list.style.minHeight = ""; toList(); } };
addEventListener("pointerup", drop);
addEventListener("pointercancel", drop);
years.addEventListener("click", (e) => { if (walked) { e.stopPropagation(); walked = false; } }, true);

const bar = () => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
const toList = () => { if (papers.getBoundingClientRect().top < 0) scrollBy({ top: papers.getBoundingClientRect().top - bar(), behavior: "instant" }); };

// ---- list or figures: ?view=figures
const view = () => (new URLSearchParams(location.search).get("view") === "figures" ? "figures" : "list");
const showView = () => {
  papers.dataset.view = view();
  views.forEach((v) => (v.checked = v.value === papers.dataset.view));
  count();
};
views.forEach((v) => v.addEventListener("change", () => {
  const url = new URL(location);
  v.value === "figures" ? url.searchParams.set("view", "figures") : url.searchParams.delete("view");
  url.hash = "";
  history.pushState(history.state, "", url.href.replace(/#$/, ""));
  rows.forEach((row) => (row.firstElementChild.open = false));
  showView();
  toList();
}));
addEventListener("popstate", showView);

// ---- numbers that follow the filters
const hits = $(".hits");
const count = () => {
  const { state, shown } = filter, on = Boolean(state.search.trim() || state.year || state.kind), wall = papers.dataset.view === "figures";
  const figures = shown.filter((row) => "figure" in row.dataset).length, n = wall ? figures : shown.length;
  for (const b of bars) {
    const n = Number($("small", b).textContent);
    b.style.setProperty("--m", n);
    b.setAttribute("aria-disabled", String(!n && b.getAttribute("aria-pressed") !== "true"));
  }
  $$("[data-figures]", papers).forEach((e) => (e.textContent = figures));
  $(".none", papers).hidden = n > 0;
  // filters.js counts the papers; on the wall only those with a figure can be seen
  $(".search-info [role=status]", papers).textContent = !on ? "" : n ? `顯示 ${n} / ${rows.length} Showing ${n} of ${rows.length}` : "沒有符合的項目 No matches";
  $(".views-note", papers).hidden = !wall || on;
  for (const s of $$("[data-plural]", list)) s.hidden = $("[data-shown]", s.parentElement).textContent === "1";
  list.toggleAttribute("data-short", !unfolded && !on && !wall);
  hits.hidden = !on;
  hits.textContent = n ? `看 ${n} 篇 See ${n} of ${rows.length}` : "沒有符合的著作 No matching publications";
  Object.assign($("[data-hits]", rail), { hidden: !on, textContent: n });
  rail.toggleAttribute("data-on", on);
};
document.addEventListener("filter", count);

// ---- the older years are folded away until somebody wants them, or follows a link to one of them
let unfolded = false;
const unfold = () => { unfolded = true; list.removeAttribute("data-short"); };
$(".older", list)?.addEventListener("click", () => { unfold(); $(".year-rows[data-old] summary", list).focus({ preventScroll: true }); });
const target = () => {
  const id = hashId(), wanted = id && document.getElementById(id);
  if (unfolded || !wanted || !wanted.closest("[data-old]")) return;
  unfold();
  wanted.scrollIntoView({ behavior: "instant" });
};
addEventListener("hashchange", target);

// ---- a row opens wherever it is touched; the title of an open row leads to the publication
const reach = (row) => ($(".row-title", row).tabIndex = row.firstElementChild.open ? 0 : -1);
rows.forEach((row) => { reach(row); row.firstElementChild.addEventListener("toggle", () => reach(row)); });
list.addEventListener("click", (e) => {
  const title = e.target.closest(".row-title"), details = title?.closest("details");
  if (!title || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (details.open) return e.stopPropagation();
  e.preventDefault();
  requestAnimationFrame(() => (details.open = true));          // after rows.js has put the address in the bar
});

// ---- keyboard: up and down go from row to row, down from the search field into the list
const step = (e) => {
  const all = filter.shown.map((row) => $("summary", row)).filter((s) => s.offsetParent), at = all.indexOf(document.activeElement);
  const to = e.key === "ArrowDown" ? all[at + 1] : e.key === "ArrowUp" ? all[at - 1] ?? $(".rail input", papers) : null;
  if (!to) return;
  e.preventDefault();
  to.focus();
};
list.addEventListener("keydown", (e) => e.target.matches("summary") && step(e));
$(".rail .field input", papers).addEventListener("keydown", (e) => e.key === "ArrowDown" && step(e));

// ---- links to a filtered list of this page: ?kind=journal#papers
document.addEventListener("click", (e) => {
  const link = e.target.closest('main a[href^="?kind="]');
  if (!link || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  filter.set({ search: "", year: "", kind: new URL(link.href).searchParams.get("kind") }, { animate: false });
  history.replaceState(history.state, "", "#papers");           // the address stays the one of the link: a reload lands here as well
  $("#papers").scrollIntoView({ behavior: "instant" });
});

// ---- the year being read has a mark under its bar
let queued = 0;
const reading = () => {
  queued = 0;
  const line = bar() + 60, now = papers.dataset.view === "list" && list.getBoundingClientRect().top < line + 200 ? heads.filter((h) => h.offsetParent && h.getBoundingClientRect().top < line + 200).at(-1) : null;
  for (const b of bars) now && b.dataset.value === now.id.slice(4) ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current");
};
addEventListener("scroll", () => (queued ||= requestAnimationFrame(reading)), { passive: true });

// ---- narrow screens: the filters open under the bar, and close when one scrolls on in the list
const opener = $(".rail-open", papers);
let opened = 0;
const fold = (open) => { rail.toggleAttribute("data-open", open); opener.setAttribute("aria-expanded", String(open)); opened = scrollY; };
opener.addEventListener("click", () => {
  fold(!rail.hasAttribute("data-open"));
  // too low for the panel: the bar goes up under the header first, where the panel fits
  if (rail.hasAttribute("data-open") && $(".rail-more", rail).getBoundingClientRect().bottom > innerHeight) { scrollBy({ top: rail.getBoundingClientRect().top - parseFloat(getComputedStyle(rail).top), behavior: "instant" }); opened = scrollY; }
});
document.addEventListener("pointerdown", (e) => { if (rail.hasAttribute("data-open") && !rail.contains(e.target)) fold(false); });
addEventListener("scroll", () => { if (rail.hasAttribute("data-open") && Math.abs(scrollY - opened) > 80) fold(false); }, { passive: true });
// a filter may move the page to its first result: that is not the visitor scrolling
document.addEventListener("filter", () => setTimeout(() => (opened = scrollY), 60));
rail.addEventListener("keydown", (e) => { if (e.key === "Escape" && rail.hasAttribute("data-open")) { fold(false); opener.focus(); } });

filters();
showView();
target();
reading();
// a link from a member's page (?search="name") comes for the list, not for the opening
if (/[?&](search|year|kind|view)=/.test(location.search) && !location.hash && performance.getEntriesByType("navigation")[0]?.type === "navigate") scrollBy({ top: papers.getBoundingClientRect().top - bar(), behavior: "instant" });
