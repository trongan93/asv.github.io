// A sideways row of pictures (_sass/_strip.scss): drag, wheel, arrow keys, two buttons, and a ruler that shows how much there is and where one is.
// <div class="strip" aria-label="..."><ul> <li>...</li> </ul></div>. Without this script it scrolls by itself.

const quiet = matchMedia("(prefers-reduced-motion: reduce)");
const arrow = { "-1": "M16 10H4m5-5l-5 5 5 5", 1: "M4 10h12m-5-5l5 5-5 5" };

export default function strip(box) {
  const list = box.querySelector("ul, ol"), cells = [...list.children];
  const smooth = () => (quiet.matches ? "instant" : "smooth");
  list.tabIndex = 0;
  list.setAttribute("role", "list");
  if (box.getAttribute("aria-label")) list.setAttribute("aria-label", box.getAttribute("aria-label"));

  const bar = document.createElement("div");
  bar.className = "strip-bar";
  const ruler = Object.assign(document.createElement("span"), { className: "strip-rule" }), window_ = document.createElement("i");
  ruler.style.setProperty("--n", cells.length);
  ruler.append(window_);
  let from = null, speed = 0, last = 0, moved = false, glide;
  const step = (by) => {
    cancelAnimationFrame(glide);
    box.removeAttribute("data-drag");
    const at = list.getBoundingClientRect().left + parseFloat(getComputedStyle(list).scrollPaddingLeft || 0), starts = cells.map((c) => c.getBoundingClientRect().left - at);
    const next = by > 0 ? starts.find((x) => x > 4) : starts.findLast((x) => x < -4);
    list.scrollBy({ left: next ?? by * list.clientWidth, behavior: smooth() });
  };
  const buttons = [-1, 1].map((by) => {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "tool", innerHTML: `<svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><path d="${arrow[by]}"/></svg>` });
    b.setAttribute("aria-label", by < 0 ? "往前 Previous" : "往後 Next");
    b.addEventListener("click", () => step(by));
    return b;
  });
  bar.append(ruler, ...buttons);
  box.append(bar);

  const show = () => {
    const all = list.scrollWidth, room = list.clientWidth, x = list.scrollLeft;
    bar.hidden = all <= room + 1;
    window_.style.left = `${x / all * 100}%`;
    window_.style.width = `${room / all * 100}%`;
    buttons[0].disabled = x < 2;
    buttons[1].disabled = x > all - room - 2;
  };
  list.addEventListener("scroll", show, { passive: true });
  new ResizeObserver(show).observe(list);
  show();

  list.addEventListener("keydown", (e) => {
    if (e.target !== list) return;
    if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "Home" || e.key === "End") list.scrollTo({ left: e.key === "Home" ? 0 : list.scrollWidth, behavior: smooth() });
    else return;
    e.preventDefault();
  });
  // the ruler: press or drag to travel
  const travel = (e) => { const r = ruler.getBoundingClientRect(); list.scrollTo({ left: (e.clientX - r.left) / r.width * list.scrollWidth - list.clientWidth / 2, behavior: "instant" }); };
  ruler.addEventListener("pointerdown", (e) => { ruler.setPointerCapture(e.pointerId); list.style.scrollSnapType = "none"; travel(e); });
  ruler.addEventListener("pointermove", (e) => ruler.hasPointerCapture(e.pointerId) && travel(e));
  for (const type of ["pointerup", "pointercancel"]) ruler.addEventListener(type, () => (list.style.scrollSnapType = ""));

  // drag with the mouse; fingers scroll by themselves. A drag is not a click
  list.addEventListener("dragstart", (e) => e.preventDefault());
  list.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button) return;
    cancelAnimationFrame(glide);
    from = { x: e.clientX, left: list.scrollLeft }; last = e.clientX; speed = 0; moved = false;
  });
  addEventListener("pointermove", (e) => {
    if (!from || e.pointerType !== "mouse") return;
    if (!e.buttons) return stop();
    if (!moved && Math.abs(e.clientX - from.x) < 6) return;
    if (!moved) { moved = true; box.setAttribute("data-drag", ""); }
    speed = speed * .6 + (last - e.clientX) * .4; last = e.clientX;
    list.scrollLeft = from.left + from.x - e.clientX;
  });
  const stop = () => {
    if (!from) return;
    from = null;
    if (!moved) return;
    const roll = () => { speed *= .94; const x = list.scrollLeft; list.scrollLeft += speed; if (Math.abs(speed) > .6 && list.scrollLeft !== x) glide = requestAnimationFrame(roll); else box.removeAttribute("data-drag"); };
    quiet.matches ? box.removeAttribute("data-drag") : roll();
    setTimeout(() => (moved = false));
  };
  addEventListener("pointerup", stop);
  list.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
}
