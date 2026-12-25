// The measuring scale (_includes/scale.html, _sass/_scale.scss).
//
// Along the ruler every section gets a stretch that grows with the square root of its length, never less than its
// label needs. Inside a stretch the ticks are real distance, the same all over the page (the finest part of a screen that
// leaves 7 px between two ticks), every tenth one longer. So a long section shows as a fine, crowded part of the ruler, as on a slide rule.

const quiet = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

export default function scale(nav) {
  const box = nav.querySelector(".scale-in"), body = nav.querySelector(".scale-body"), root = document.documentElement;
  const items = [...nav.querySelectorAll("a")].map((link) => ({ link, li: link.parentElement, target: document.getElementById(link.hash.slice(1)) }));
  let parts = items.filter((p) => p.target);
  items.forEach((p) => (p.li.hidden = !p.target));
  if (!parts.length) return;

  const ticks = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  ticks.setAttribute("class", "scale-ticks");
  ticks.setAttribute("aria-hidden", "true");
  const mark = document.createElement("span");
  mark.className = "scale-mark";
  mark.tabIndex = 0;
  for (const [k, v] of Object.entries({ role: "slider", "aria-label": "閱讀位置 Reading position", "aria-orientation": "horizontal", "aria-valuemin": 0, "aria-valuemax": 100 })) mark.setAttribute(k, v);
  const tip = Object.assign(document.createElement("span"), { className: "scale-tip" });
  tip.setAttribute("aria-hidden", "true");
  body.prepend(ticks);
  body.append(mark);
  nav.append(tip);
  nav.setAttribute("data-live", "");

  // knots: scroll position <-> place on the ruler, one for the start of each section and one for the end
  let knots = [], names = [], width = 0, edge = 0, step = 1, max = 1, finish = 1, motion, stuckAt = 0, current;
  const between = (v, from, to) => {
    let i = 1;
    while (i < knots.length - 1 && v > knots[i][from]) i++;
    const a = knots[i - 1], b = knots[i], t = b[from] > a[from] ? (v - a[from]) / (b[from] - a[from]) : 0;
    return a[to] + clamp(t, 0, 1) * (b[to] - a[to]);
  };
  const toX = (scroll) => between(scroll, "scroll", "x"), toScroll = (x) => between(x, "x", "scroll");

  const measure = () => {
    // a section that a filter has emptied has no place on the ruler. If that is all of them, the ruler stays as it was
    const there = items.filter((p) => p.target?.offsetParent);
    if (there.length) { parts = there; items.forEach((p) => (p.li.hidden = !there.includes(p))); current = null; }
    const top = (el) => el.getBoundingClientRect().top + scrollY;
    const main = nav.parentElement, view = innerHeight, head = parseFloat(getComputedStyle(nav).top) || 0;
    edge = head + nav.offsetHeight + 20;                       // sections stop here, below the bars (scroll-padding-top)
    max = Math.max(1, root.scrollHeight - view);
    stuckAt = nav.previousElementSibling ? top(nav.previousElementSibling) + nav.previousElementSibling.offsetHeight - nav.offsetHeight - 10 - head : 0;
    const starts = parts.map((p) => top(p.target));
    const end = Math.max(top(main) + main.offsetHeight, starts.at(-1) + 1);
    // the ruler ends where the last section ends, not at the foot of the footer, so that it is in view all the time
    finish = clamp(Math.max(end - view, starts.at(-1) - edge + Math.min((end - starts.at(-1)) * .5, view * .2)), 1, max);
    const lengths = starts.map((s, i) => Math.max(1, (starts[i + 1] ?? end) - s));

    // room for the labels; the English goes first when it gets tight, then the ruler becomes wider than its window
    nav.removeAttribute("data-wide");
    const room = box.clientWidth;
    let need;
    parts.forEach((p) => (p.li.style.width = ""));
    for (const zh of [false, true]) {
      nav.toggleAttribute("data-zh", zh);
      need = parts.map((p) => p.link.scrollWidth + 6);
      if (need.reduce((a, b) => a + b) <= room) break;
    }
    width = Math.max(room, need.reduce((a, b) => a + b));
    nav.toggleAttribute("data-wide", width > room + 1);
    const share = lengths.map(Math.sqrt), size = need.map(() => 0), open = new Set(size.keys());
    for (let again = true; again; ) {
      again = false;
      const left = width - need.reduce((sum, n, i) => sum + (open.has(i) ? 0 : n), 0), total = [...open].reduce((sum, i) => sum + share[i], 0);
      for (const i of open) { size[i] = left * share[i] / total; }
      for (const i of [...open]) if (size[i] < need[i] - .5) { size[i] = need[i]; open.delete(i); again = true; }
    }

    // where to scroll for each section. The last ones may be too short to reach the top of the window:
    // they get their own places before the end of the page, so that the marker passes every label
    const scrolls = starts.map((s) => s - edge), least = Math.min(view * .12, finish / (parts.length + 1));
    let limit = finish - least;
    for (let i = parts.length - 1; i >= 0; i--, limit -= least) scrolls[i] = Math.max(0, Math.min(scrolls[i], limit));
    let x = 0;
    knots = parts.map((p, i) => { const k = { x, scroll: scrolls[i] }; x += size[i]; return k; });
    knots.push({ x: width, scroll: finish });
    parts.forEach((p, i) => { p.li.style.transform = `translateX(${knots[i].x}px)`; p.li.style.width = `${size[i]}px`; p.scroll = scrolls[i]; });
    // steps between two sections that lie side by side would divide by zero
    for (let i = 1; i < knots.length; i++) knots[i].scroll = Math.max(knots[i].scroll, knots[i - 1].scroll + 1);

    const screens = lengths.reduce((a, b) => a + b) / view;
    const per = [40, 20, 10, 5, 2].find((n) => width / (screens * n) >= 7) ?? 1;      // ticks per screen
    step = view / per;
    const d = ["", "", ""];
    parts.forEach((p, i) => {
      const px = size[i] / lengths[i] * step;
      for (let n = 0, at = knots[i].x; at < knots[i].x + size[i] - (n ? 4 : 0); n++, at = knots[i].x + n * px) d[n === 0 ? 2 : n % 10 ? 0 : 1] += `M${Math.floor(at) + .5} 0v${n === 0 ? 16 : n % 10 ? 5 : 10}`;
    });
    d[2] += `M${Math.floor(width) - .5} 0v16`;
    ticks.setAttribute("width", width);
    ticks.innerHTML = d.map((path) => `<path d="${path}"/>`).join("");
    body.style.width = width > room ? `${width}px` : "";

    const heads = [...main.querySelectorAll("h2[id], h3[id], [data-mark]")].filter((el) => el.offsetParent).map((el) => ({ at: top(el), text: (el.dataset.mark || el.textContent).trim().replace(/\s+/g, " ").replace(/#$/, "") }));
    names = [...parts.map((p, i) => ({ at: starts[i], text: p.link.textContent.trim() })), ...heads].sort((a, b) => a.at - b.at);

    // the marker: tied to the scroll position by the browser itself where that is possible, so it never lags
    motion?.cancel();
    motion = null;
    if (window.ScrollTimeline) {
      const frames = [{ offset: 0, transform: `translateX(${toX(0)}px)` }];
      for (const k of knots) if (k.scroll > 0 && k.scroll < max) frames.push({ offset: k.scroll / max, transform: `translateX(${k.x}px)` });
      frames.push({ offset: 1, transform: `translateX(${width}px)` });
      motion = mark.animate(frames, { timeline: new ScrollTimeline({ source: root, axis: "block" }), fill: "both" });
    }
    update();
  };

  const update = () => {
    const y = clamp(scrollY, 0, max), x = toX(y);
    if (!motion) mark.style.transform = `translateX(${x}px)`;
    nav.toggleAttribute("data-stuck", y > stuckAt);
    let i = parts.length - 1;
    while (i > 0 && parts[i].scroll > y + 2) i--;
    if (current !== i) {
      current = i;
      parts.forEach((p, n) => (n === i ? p.link.setAttribute("aria-current", "true") : p.link.removeAttribute("aria-current")));
    }
    const percent = Math.round(Math.min(1, y / finish) * 100);
    mark.setAttribute("aria-valuenow", percent);
    mark.setAttribute("aria-valuetext", `${parts[i].link.textContent.trim()}, ${percent}%`);
    // on a narrow screen the ruler moves along
    if (nav.hasAttribute("data-wide") && !dragging && Date.now() > held) {
      const want = clamp(x - box.clientWidth * .3, 0, box.scrollWidth - box.clientWidth);
      if (Math.abs(want - box.scrollLeft) > 1) box.scrollLeft = want;
    }
  };

  // ---- hand: click or drag anywhere on the ticks
  let dragging = false, held = 0;
  const place = (e) => clamp(e.clientX - body.getBoundingClientRect().left, 0, width);
  const snap = (x) => knots.slice(0, -1).find((k) => Math.abs(k.x - x) < 6)?.x ?? x;
  const go = (scroll, smooth) => scrollTo({ top: scroll, behavior: smooth && !quiet.matches ? "smooth" : "instant" });
  const tell = (x) => {
    const at = toScroll(x) + edge + 4, name = names.findLast((n) => n.at <= at) ?? names[0];
    if (!name) return;
    tip.textContent = name.text;
    const left = body.getBoundingClientRect().left - nav.getBoundingClientRect().left + x;
    tip.style.transform = `translateX(${clamp(left - tip.offsetWidth / 2, 8, nav.clientWidth - tip.offsetWidth - 8)}px)`;
    tip.toggleAttribute("data-on", true);
  };
  mark.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    e.preventDefault();
    mark.focus({ preventScroll: true, focusVisible: false });
    mark.setPointerCapture(e.pointerId);
    dragging = true;
    nav.setAttribute("data-drag", "");
  });
  mark.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const x = snap(place(e));
    go(toScroll(x));
    tell(x);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) mark.addEventListener(type, () => { dragging = false; nav.removeAttribute("data-drag"); tip.removeAttribute("data-on"); });
  body.addEventListener("pointermove", (e) => { if (!dragging && e.pointerType === "mouse") tell(place(e)); });
  nav.addEventListener("pointerleave", () => { if (!dragging) tip.removeAttribute("data-on"); });
  box.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") held = Date.now() + 2500; });
  box.addEventListener("scroll", () => tip.removeAttribute("data-on"), { passive: true });
  body.addEventListener("click", (e) => {
    const link = e.target.closest("a"), above = e.clientY - body.getBoundingClientRect().top < 20;
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.target === mark) return;
    if (link && !above) {
      const p = parts.find((q) => q.link === link);
      e.preventDefault();
      history.replaceState(history.state, "", link.hash);
      go(p.scroll, true);
      // the keyboard goes on from the section
      p.target.setAttribute("tabindex", "-1");
      p.target.focus({ preventScroll: true });
    } else if (e.detail) {
      e.preventDefault();
      go(toScroll(snap(place(e))), true);
    }
  });
  mark.addEventListener("keydown", (e) => {
    const next = { ArrowRight: scrollY + step, ArrowDown: scrollY + step, ArrowLeft: scrollY - step, ArrowUp: scrollY - step, Home: 0, End: finish,
      PageDown: parts.find((p) => p.scroll > scrollY + 4)?.scroll ?? finish, PageUp: parts.findLast((p) => p.scroll < scrollY - 4)?.scroll ?? 0 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    go(next, !e.key.startsWith("Arrow"));
  });

  let queued = 0, measured = 0;
  addEventListener("scroll", () => { queued ||= requestAnimationFrame(() => { queued = 0; update(); }); }, { passive: true });
  let later;
  const now = () => { measure(); measured = root.scrollHeight; }, again = () => { clearTimeout(later); later = setTimeout(now, 60); };
  // the first call comes in any case: only a page that has another length by then is measured anew
  let first = true;
  new ResizeObserver(() => { if (!first || Math.abs(root.scrollHeight - measured) > 1) again(); first = false; }).observe(document.body);
  addEventListener("resize", again);
  document.fonts?.ready.then(again);
  now();
}
