// Projects page: the date cursor of the table, the number of records on show, the tools on a phone, long excerpts.
// Filters and search are assets/js/parts/filters.js; the bars are drawn by Liquid (_includes/grant.html).

import { filter } from "../parts/filters.js";
import { fold } from "../parts/words.js";

const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const make = (tag, className, html = "") => Object.assign(document.createElement(tag), { className, innerHTML: html });
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

const ledgers = $$(".ledger"), records = $$("#programs .record"), teaching = $$("#teaching .record"), writeups = $$(".writeup");

// ---- date cursor: a month of the axis. Every axis has a handle, all of them move together.
// A record is "in" when its term touches that month; the wording says terms, never "active", which is a field of the data.
const months = Number(ledgers[0].dataset.n), [year0, month0] = ledgers[0].dataset.start.split("-").map(Number);
const label = (i) => { const m = month0 - 1 + i; return `${year0 + Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, "0")}`; };
const place = (month) => { const [y, m] = month.split("-").map(Number); return (y - year0) * 12 + m - month0; };
const terms = [...records, ...teaching].filter((r) => r.dataset.from).map((r) => ({ element: r, a: place(r.dataset.from), b: place(r.dataset.to) }));
let on = null;
const axes = [];

const paint = () => {
  for (const { element, a, b } of terms) element.toggleAttribute("data-in", on !== null && a <= on && on <= b);
  const seen = records.filter((r) => !r.hidden), hits = seen.filter((r) => r.hasAttribute("data-in")).length;
  for (const ledger of ledgers) {
    ledger.toggleAttribute("data-on", on !== null);
    if (on !== null) ledger.style.setProperty("--on", `${on / months * 100}%`);
  }
  for (const { handle, flag, group } of axes) {
    handle.setAttribute("aria-valuenow", on ?? 0);
    const text = on === null ? "未選 Not set" : `${label(on)}, 期程包含此月 Terms that include this month: ${hits} / ${seen.length}`;
    handle.setAttribute("aria-valuetext", text);
    $("b", flag).textContent = on === null ? "" : label(on);
    // teaching is not counted with the research programs
    $("small", flag).textContent = on === null || group.closest("#teaching") ? "" : `${hits} / ${seen.length}`;
  }
  requestAnimationFrame(lay);
};
// the words stand over the handle, but stay within the axis
const lay = () => {
  const sizes = axes.map(({ box, flag }) => [box.clientWidth, flag.offsetWidth]);
  axes.forEach(({ flag }, i) => { const [w, f] = sizes[i]; flag.style.left = `${on === null ? 0 : clamp((on + .5) / months * w - f / 2, 0, Math.max(0, w - f))}px`; });
};
const address = () => {
  const url = new URL(location);
  on === null ? url.searchParams.delete("on") : url.searchParams.set("on", label(on));
  if (url.href !== location.href) history.replaceState(history.state, "", url);
};
const set = (i, done = true) => {
  i = i === null ? null : clamp(Math.floor(i), 0, months - 1);
  if (i !== on) { on = i; paint(); light(); }
  if (done) address();
};

// ---- the picture above: in the dark version it takes the real Sun of that month, on the 15th at 17:30 in Taipei. By day it has no night side to show
const opening = $(".opening"), note = make("span", "sun-note");
note.hidden = true;
$(".stage-tools", opening)?.prepend(note);
let sunOf = null;
const light = async () => {
  const month = window.sky?.dark ? on : null;
  if (month === sunOf) return;
  sunOf = month;
  note.hidden = month === null;
  note.innerHTML = month === null ? "" : `太陽 <span lang="en">Sun</span> ${label(month)}-15 17:30 臺北 <span lang="en">Taipei</span>`;
  try {
    const { stage } = await import("../scene/stage.js"), scene = stage(opening);
    month === null ? scene.go(opening.dataset.scene) : scene.go({ sun: { date: Date.UTC(year0, month0 - 1 + month, 15, 9, 30) } }, { ms: 400 });
  } catch (error) { console.error("scene", error); }
};
document.addEventListener("sky", light);

for (const group of $$(".group")) {
  const box = $(".axis-in", group);
  const handle = make("span", "handle");
  for (const [k, v] of Object.entries({ role: "slider", tabindex: 0, "aria-label": "日期 Date", "aria-valuemin": 0, "aria-valuemax": months - 1 })) handle.setAttribute(k, v);
  const flag = make("span", "flag", `<span class="flag-hint">拖曳日期 <span lang="en">Drag the date</span></span><b></b> <span class="flag-text">期程包含此月 <span lang="en">Terms that include this month</span></span> <small></small><button type="button" aria-label="清除日期 Clear the date" tabindex="-1"><svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 5.5l9 9m0-9l-9 9"/></svg></button>`);
  box.append(flag, handle);
  // the line of the date lies behind the texts, the place to hold it in front of them
  $(".group-lines > div", group).append(make("i", "ghost"), make("i", "cursor"));
  const grip = make("i", "grip"), front = make("div", "group-grip", "<div></div>");
  front.setAttribute("aria-hidden", "true");
  front.firstChild.append(grip);
  group.append(front);
  axes.push({ group, box, handle, flag });
  $("button", flag).addEventListener("click", () => set(null));

  const at = (e) => { const r = box.getBoundingClientRect(); return (e.clientX - r.left) / r.width * months; };
  let start = null, moving = false;
  const end = (keep) => {
    if (start === null) return;
    if (!keep) set(start.before, false);
    if (moving || keep) address();
    start = null; moving = false;
    document.documentElement.removeAttribute("data-dating");
  };
  for (const surface of [box, grip]) {
    surface.addEventListener("pointerdown", (e) => {
      if (e.button || e.target.closest("button")) return;
      start = { x: e.clientX, before: on };
      group.removeAttribute("data-ghost");
      if (e.pointerType !== "touch") { moving = true; e.preventDefault(); handle.focus({ preventScroll: true, focusVisible: false }); if (surface === box) set(at(e), false); }
      surface.setPointerCapture(e.pointerId);
      document.documentElement.setAttribute("data-dating", "");
    });
    surface.addEventListener("pointermove", (e) => {
      if (start === null) return;
      // a finger that goes up or down scrolls the page
      if (!moving && Math.abs(e.clientX - start.x) > 6) moving = true;
      if (moving) set(at(e), false);
    });
    surface.addEventListener("pointerup", (e) => { if (start && !moving && surface === box) set(at(e), false); end(true); });
    surface.addEventListener("pointercancel", () => end(false));
  }
  // a line under the pointer shows where a click would put the date
  box.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" || start) return; const i = clamp(Math.floor(at(e)), 0, months - 1); group.setAttribute("data-ghost", ""); group.style.setProperty("--ghost", `${(i + .5) / months * 100}%`); box.dataset.month = label(i); });
  box.addEventListener("pointerleave", () => { group.removeAttribute("data-ghost"); });
  handle.addEventListener("keydown", (e) => {
    const now = on ?? clamp(place(new Date().toISOString().slice(0, 7)), 0, months - 1);
    const next = { ArrowRight: now + 1, ArrowUp: now + 1, ArrowLeft: now - 1, ArrowDown: now - 1, PageUp: now + 12, PageDown: now - 12, Home: 0, End: months - 1, Escape: null, Delete: null }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    set(on === null && next !== null && e.key.startsWith("Arrow") ? now : next === null ? null : clamp(next, 0, months - 1));
  });
}
const asked = () => { const month = new URLSearchParams(location.search).get("on") ?? "", i = /^\d{4}-\d{2}$/.test(month) ? place(month) : -1; set(i >= 0 && i < months ? i : null, false); };
new ResizeObserver(lay).observe(ledgers[0]);
document.fonts?.ready.then(lay);
addEventListener("popstate", asked);

// on a phone the first handle to come into view moves once, to say that it can be moved
const nudge = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting && on === null) { e.target.dataset.nudge = ""; nudge.disconnect(); } }), { rootMargin: "0px 0px -35%" });
nudge.observe(axes[0].handle);

// ---- after the filters
const status = $(".search-info [role=status]"), chosen = $("[data-chosen]");
const nothing = Object.fromEntries(["teaching", "writeups"].map((id) => { const p = make("p", "nothing", "沒有符合的項目 No matches"); p.hidden = true; $(`#${id} > .wrap`).append(p); return [id, p]; }));
const filtered = (state) => {
  // the filters are for the table; only a search reaches teaching and the write-ups as well
  if (!state.search) { for (const item of [...teaching, ...writeups]) item.hidden = false; $("#teaching .group").hidden = false; }
  const seen = records.filter((r) => !r.hidden).length, active = Object.values(state).some(Boolean);
  const also = state.search ? [["teaching", "教學 Teaching", teaching], ["writeups", "專案紀錄 Write-ups", writeups]].map(([id, name, list]) => [id, name, list.filter((r) => !r.hidden).length]).filter(([, , n]) => n) : [];
  if (active) {
    status.textContent = seen ? `顯示 ${seen} / ${records.length} 筆紀錄 Showing ${seen} of ${records.length} records` : also.length ? "" : "沒有符合的項目 No matches";
    for (const [id, name, n] of also) { const a = make("a", "", ` ${name} ${n}`); a.href = `#${id}`; status.append(a); }
  }
  const count = Object.entries(state).filter(([name, value]) => name !== "search" && value).length;
  chosen.textContent = count ? ` · ${count}` : "";
  for (const [id, items] of [["teaching", teaching], ["writeups", writeups]]) nothing[id].hidden = items.some((item) => !item.hidden);
  // a hit inside a closed row: open it, so that the word can be seen
  const words = (state.search ?? "").replaceAll('"', " ").replace(/tag:/g, "").split(/\s+/).filter((w) => w.length > 1).map(fold);
  if (words.length) for (const row of [...records, ...teaching]) {
    const details = $(":scope > details", row);
    if (!row.hidden && details && !details.open) { const text = fold($(":scope > .row-in", row).textContent), more = fold(details.textContent); details.open = words.some((w) => !text.includes(w) && more.includes(w)); }
  }
  // a theme of which only a part is on show says so, because its totals stand for all of it
  for (const group of $$("#programs .group")) {
    const all = $$(".record", group), left = all.filter((r) => !r.hidden).length, sum = $(".group-sum", group);
    $(".group-part", sum)?.remove();
    if (left < all.length) sum.prepend(make("span", "group-part", `顯示 ${left} / ${all.length} shown`));
  }
  $("[data-left]").textContent = seen === records.length ? seen : `${seen} / ${records.length}`;
  paint();
};
document.addEventListener("filter", (e) => filtered(e.detail.state));

// ---- tools: folded on a phone
const opener = $(".desk-open"), tools = $(".desk");
opener.addEventListener("click", () => opener.setAttribute("aria-expanded", String(tools.toggleAttribute("data-open"))));

// ---- the list of disciplines opens under its word
const list = $(".disciplines"), owner = $("[popovertarget=disciplines]");
if ("popover" in HTMLElement.prototype) {
  list.addEventListener("toggle", () => {
    if (!list.matches(":popover-open")) return;
    // under the word, or above it, or as low as the window allows: always whole on the screen
    const r = owner.getBoundingClientRect(), h = list.offsetHeight, low = innerHeight - h - 12, above = r.top - h - 8;
    list.style.left = `${clamp(r.left, 12, innerWidth - list.offsetWidth - 12)}px`;
    list.style.top = `${r.bottom + 8 <= low ? r.bottom + 8 : above >= 12 ? above : Math.max(low, 12)}px`;
  });
  list.addEventListener("click", () => list.hidePopover());
  addEventListener("scroll", () => list.matches(":popover-open") && list.hidePopover(), { passive: true });
} else {
  // Safari before 17: folded in the page
  const open = (yes) => { list.hidden = !yes; owner.setAttribute("aria-expanded", String(yes)); };
  open(false);
  owner.setAttribute("aria-controls", list.id);
  owner.addEventListener("click", () => open(list.hidden));
  list.addEventListener("click", () => open(false));
}

// ---- six lines of a long excerpt, then a button
for (const text of $$(".excerpt")) {
  if (text.scrollHeight < text.clientHeight + 60) { text.dataset.open = ""; continue; }
  const more = make("button", "more excerpt-more", `<span>展開 Show all</span>`);
  more.type = "button";
  more.setAttribute("aria-expanded", "false");
  more.addEventListener("click", () => {
    const open = text.toggleAttribute("data-open");
    more.setAttribute("aria-expanded", String(open));
    more.firstElementChild.textContent = open ? "收合 Show less" : "展開 Show all";
  });
  text.nextElementSibling.prepend(more);
}

asked();
filtered(filter.state);         // the filters may have run before this script
paint();
