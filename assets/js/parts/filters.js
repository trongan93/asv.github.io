// Search and filters of the lists on a page. The state is in the address, so every view can be linked to:
//
//   ?search=term1 term2 "a phrase" "another" "tag: fpga"    all terms AND one of the phrases AND one of the tags
//   ?year=2025&kind=journal                                 filters named after data attributes
//
// Markup
//   item     data-item, or one of the old classes below; data-year="2025" data-kind="..." for the filters,
//            data-tags="fpga,onboard-ai" or .tag inside it for tags, data-search="..." for words that are not shown
//   box      {% include search-box.html %}, line with the number of results {% include search-info.html %}
//   filter   <div class="chips" data-filter="year"> <button class="chip" type="button" data-value="2025">2025 <small>9</small></button>
//            data-value="" is "all". data-filter="tag" sets "tag: ..." in ?search=
//   group    data-search-group around items: folds away when it is empty, together with a heading directly before it.
//            data-shown in the group or its heading holds the number of items on show
// Any link to this page with ?search= (a tag, a name) filters in place.
// For the script of a page: document gets "filter" after each change; import { filter } to read and set the state.

import { hashId } from "../site.js";
import { fold, mark, place } from "./words.js";

const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const OLD = ".citation, .post-excerpt, .grant, .timeline-entry";
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
const slug = (tag) => fold(tag.trim()).replace(/\s+/g, "-");

const items = [], groups = [];
let state = { search: "" }, started = false;

const parse = (query) => {
  const parts = { terms: [], phrases: [], tags: [] };
  for (const part of query.match(/"[^"]*"?|\S+/g) ?? []) {
    const text = part.replaceAll('"', "").trim();
    if (!text) continue;
    if (!part.startsWith('"')) parts.terms.push(text);
    else if (text.startsWith("tag:")) parts.tags.push(slug(text.slice(4)));
    else parts.phrases.push(text);
  }
  return parts;
};
const write = ({ terms, phrases, tags }) => [...terms, ...phrases.map((p) => `"${p}"`), ...tags.map((t) => `"tag: ${t}"`)].join(" ");

const read = (element) => {
  const words = $$("[data-tooltip], [data-search]", element).concat(element).map((e) => `${e.dataset.tooltip ?? ""} ${e.dataset.search ?? ""}`);
  return {
    element,
    text: fold([element.textContent, ...words].join(" ").replace(/\s+/g, " ")),
    tags: new Set([...(element.dataset.tags ?? "").split(","), ...$$(".tag", element).map((tag) => tag.dataset.tag ?? tag.textContent)].map(slug).filter(Boolean)),
  };
};
const names = () => [...new Set($$("[data-filter]").map((box) => box.dataset.filter))].filter((name) => name !== "tag");

const matches = (item, { terms, phrases, tags }, wanted) =>
  terms.every((t) => place(item.text, fold(t)) >= 0) &&
  (!phrases.length || phrases.some((p) => place(item.text, fold(p)) >= 0)) &&
  (!tags.length || tags.some((t) => item.tags.has(t))) &&
  Object.entries(wanted).every(([name, value]) => name === "search" || !value || (item.element.dataset[name] ?? "").split(" ").includes(value));

// ---- show the state on the page
const heading = (group) => { const h = group.previousElementSibling; return h && /^H[1-6]$/.test(h.tagName) ? h : null; };
const paint = () => {
  const parts = parse(state.search);
  let shown = 0;
  for (const item of items) shown += !(item.element.hidden = !matches(item, parts, state));
  for (const group of groups) {
    const own = items.filter((i) => group.contains(i.element)), left = own.filter((i) => !i.element.hidden).length;
    group.hidden = own.length > 0 && !left;
    const head = heading(group);
    if (head) head.hidden = group.hidden;
    for (const part of [group, head]) if (part) $$("[data-shown]", part).forEach((e) => (e.textContent = left));
  }
  for (const box of $$("[data-filter]")) {
    const name = box.dataset.filter, chosen = name === "tag" ? parts.tags[0] ?? "" : state[name] ?? "";
    for (const chip of $$("[data-value]", box)) {
      const value = chip.dataset.value;
      chip.setAttribute("aria-pressed", String(name === "tag" && value ? parts.tags.includes(value) : value === chosen));
      const count = items.filter((i) => (name === "tag" ? matches(i, { ...parts, tags: value ? [value] : [] }, state) : matches(i, parts, { ...state, [name]: value }))).length;
      const number = chip.querySelector("small");
      if (number) number.textContent = count;
      if (value) chip.disabled = !count && value !== chosen;
    }
  }
  $$(".tag, .badge[data-tag]").forEach((tag) => tag.toggleAttribute("data-active", parts.tags.length > 0 && parts.tags.includes(slug(tag.dataset.tag ?? tag.textContent))));
  for (const input of $$(".search-box input")) {
    if (document.activeElement !== input || !state.search) input.value = write({ ...parts, tags: [] });
    input.closest(".search-box").querySelector("button").disabled = !input.value;
  }
  // tags that no chip on the page stands for are listed beside the number, to be taken away
  const loose = parts.tags.filter((t) => !document.querySelector(`[data-filter="tag"] [data-value="${CSS.escape(t)}"]`));
  const active = Boolean(state.search.trim()) || names().some((name) => state[name]);
  const words = [...parts.terms, ...parts.phrases].join(" "), found = shown || !active;
  const clear = () => button("search-clear", "清除 Clear", () => change(Object.fromEntries(["search", ...names()].map((n) => [n, ""]))));
  const whole = () => (words ? [button("search-clear", "在全站找 Search the whole site", () => document.dispatchEvent(new CustomEvent("finder:open", { detail: { query: words } })))] : []);
  const instead = nothing(found);
  if (instead) {
    const ways = document.createElement("div");
    ways.className = "btns";
    ways.append(...[clear(), ...whole()].map((b) => { b.className = "btn s"; return b; }));
    instead.replaceChildren(line("zh-Hant", words ? `找不到「${words}」` : "沒有符合的項目"), line("en", words ? `No results for “${words}”` : "No matches"), ways);
  }
  for (const info of $$(".search-info")) {
    info.toggleAttribute("data-none", Boolean(instead));
    info.querySelector("[role=status]").textContent = !active ? "" : shown ? `顯示 ${shown} / ${items.length} Showing ${shown} of ${items.length}` : "沒有符合的項目 No matches";
    info.querySelector("[data-tools]").replaceChildren(...(!active ? [] : [
      ...loose.map((t) => button("tag", `${t} `, () => change({ search: write({ ...parts, tags: parts.tags.filter((x) => x !== t) }) }), "xmark")),
      ...(instead ? [] : [clear(), ...(shown ? [] : whole())]),
    ]));
  }
  mark(items.filter((i) => !i.element.hidden).map((i) => i.element), [...parts.terms, ...parts.phrases].map(fold));
  document.dispatchEvent(new CustomEvent("filter", { detail: { state: { ...state }, shown, of: items.length } }));
};
const line = (lang, textContent) => Object.assign(document.createElement("p"), { lang, textContent });
// Nothing found: a large line and the ways on, at the place of the list. A page with a .none of its own says it there
let empty;
const nothing = (found) => {
  if (found || document.querySelector("main .none")) { empty?.remove(); return null; }
  empty ??= Object.assign(document.createElement("div"), { className: "search-none" });
  if (!empty.isConnected) {
    let first = items[0].element;
    while (!items.every((i) => first.parentElement.contains(i.element)) && !first.parentElement.matches(".wrap")) first = first.parentElement;
    (heading(first) ?? first).before(empty);
  }
  return empty;
};
const button = (className, text, act, icon) => {
  const b = Object.assign(document.createElement("button"), { type: "button", className, textContent: text });
  if (icon) b.insertAdjacentHTML("beforeend", '<svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 5.5l9 9m0-9l-9 9"/></svg>');
  b.addEventListener("click", act);
  return b;
};

// ---- let the items glide to their new places
let run = 0;
const glide = (work) => {
  if (!document.startViewTransition || quiet.matches || document.hidden) return work();
  const mine = ++run, named = new Set();
  const name = () => {
    const top = pad() - 8;
    items.forEach(({ element }, i) => {
      const r = element.getBoundingClientRect(), near = !element.hidden && r.height && r.top > top && r.top < innerHeight;
      element.style.viewTransitionName = near && named.size < 40 ? `item-${i}` : "";
      if (near) named.add(element);
    });
    const scale = document.querySelector(".scale");
    if (scale) { scale.style.viewTransitionName = "scale"; named.add(scale); }
  };
  name();
  const move = document.startViewTransition(() => { work(); named.clear(); name(); });
  move.ready.catch(() => {});
  move.finished.finally(() => { if (mine === run) for (const e of [...items.map((i) => i.element), ...named]) e.style.viewTransitionName = ""; });
};

// ---- a button that is gone ("Clear", a tag) leaves the keyboard somewhere: at the search field, or on a touch screen, where
// that would open the keyboard of the screen, at the first filter. A page without either: at the first item
const rest = () => {
  if (document.activeElement && document.activeElement !== document.body) return;
  const touch = matchMedia("(pointer: coarse)").matches, seen = (e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
  const to = [...(touch ? [] : $$(".search-box input")), ...$$("[data-filter] [data-value]")].filter((e) => e.checkVisibility() && !e.disabled);
  const first = items.find((i) => !i.element.hidden)?.element, link = "a[href], summary, button";
  (to.find(seen) ?? to[0] ?? (first?.matches(link) ? first : first?.querySelector(link)))?.focus({ preventScroll: true });
};

// ---- after a click on a filter the first result has to be in sight
const pad = () => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
const sight = (from) => {
  if (from?.closest(".desk[data-open]")) return;                       // the opened filters of a phone: they stay where the finger is, the number left stands beside them
  const first = items.find((i) => !i.element.hidden)?.element;
  if (!first) return;
  const at = first.getBoundingClientRect().top, bar = from?.closest(".chips, .search-box, [data-filter]")?.getBoundingClientRect();
  if (at >= pad() && at < innerHeight - 140) return;
  const top = bar && at > bar.top && at - bar.top < innerHeight * .6 ? bar.top : (heading(first.closest("[data-search-group]") ?? first) ?? first).getBoundingClientRect().top;
  scrollBy({ top: top - pad(), behavior: "instant" });
};

const address = (push) => {
  const url = new URL(location);
  const named = url.hash && items.find((i) => i.element.id === hashId());      // an address that names an item brings it back: not one that is filtered away
  if (named && !matches(named, parse(state.search), state)) url.hash = "";
  for (const name of ["search", ...names()]) state[name] ? url.searchParams.set(name, state[name]) : url.searchParams.delete(name);
  if (url.href !== location.href) history[push ? "pushState" : "replaceState"](history.state, "", url);
};
const change = (next, { push = true, from, animate = true } = {}) => {
  state = { ...state, ...next };
  address(push);
  const work = () => { paint(); if (push) { sight(from); rest(); } };
  animate ? glide(work) : work();
};
const fromAddress = () => {
  const p = new URLSearchParams(location.search);
  state = { search: p.get("search") ?? "" };
  for (const name of names()) state[name] = p.get(name) ?? "";
};

export const filter = { get state() { return { ...state }; }, set: change, get shown() { return items.filter((i) => !i.element.hidden).map((i) => i.element); } };

export default function filters() {
  if (started) return;
  started = true;
  const main = document.querySelector("main");
  items.push(...(($$("[data-item]", main).length ? $$("[data-item]", main) : $$(OLD, main))).map(read));
  groups.push(...$$("[data-search-group]", main));
  if (!items.length) return;

  // typing: at once, without a new entry in the history. Not while an input method is still composing a word
  let composing = false;
  const typed = (input) => {
    const { tags } = parse(state.search), own = parse(input.value);
    change({ search: write({ ...own, tags: [...new Set([...own.tags, ...tags])] }) }, { push: false, animate: false });
  };
  for (const box of $$(".search-box")) {
    const input = box.querySelector("input");
    input.addEventListener("compositionstart", () => (composing = true));
    input.addEventListener("compositionend", () => { composing = false; typed(input); });
    input.addEventListener("input", (e) => { if (!composing && !e.isComposing) typed(input); });
    input.addEventListener("keydown", (e) => e.key === "Enter" && !e.isComposing && sight(box));
    box.querySelector("button").addEventListener("click", () => { input.value = ""; typed(input); input.focus(); });
  }
  document.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-filter] [data-value]");
    if (chip) {
      const name = chip.closest("[data-filter]").dataset.filter, value = chip.dataset.value, parts = parse(state.search);
      const off = chip.getAttribute("aria-pressed") === "true" && value;
      change(name === "tag" ? { search: write({ ...parts, tags: off || !value ? [] : [value] }) } : { [name]: off ? "" : value }, { from: chip });
      return;
    }
    const link = e.target.closest("a[href*='search=']");
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey || link.target === "_blank") return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || url.pathname !== location.pathname) return;
    e.preventDefault();
    const query = url.searchParams.get("search") ?? "";
    change({ search: link.hasAttribute("data-active") ? write({ ...parse(state.search), tags: [] }) : query }, { from: link });
  });
  addEventListener("popstate", () => { fromAddress(); glide(paint); });
  // a link to an item that is filtered away shows it again
  const wanted = () => {
    const id = hashId(), target = id && document.getElementById(id);
    if (target && items.some((i) => i.element === target && target.hidden)) { change(Object.fromEntries(["search", ...names()].map((n) => [n, ""])), { push: false, animate: false }); target.scrollIntoView(); }
  };
  addEventListener("hashchange", wanted);

  fromAddress();
  paint();
  wanted();
  // arriving with a search from another page: go to the list
  const asked = state.search || names().some((n) => state[n]);
  if (asked && !location.hash && scrollY < 10 && performance.getEntriesByType("navigation")[0]?.type === "navigate") {
    // its section, if the first result shows on the same screen; else the last control before the results. No result: what is said instead
    const first = items.find((i) => !i.element.hidden)?.element ?? empty ?? $$(".search-box", main)[0] ?? main, at = (e) => e.getBoundingClientRect().top;
    const section = first.closest("section"), controls = $$(".search-box, [data-filter], .search-info", main).filter((e) => at(e) < at(first));
    const place = section && at(first) - at(section) < innerHeight * .75 ? section : controls.at(-1) ?? first;
    scrollBy({ top: at(place) - pad(), behavior: "instant" });
  }
}
