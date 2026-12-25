// Every picture of an article opens large. Arrow keys, a swipe or the overview lead to the others;
// on closing, the page stands at the picture last seen. The Back button of the browser closes it too, as it does in Explore.
import { quiet } from "../site.js";

const icon = (path) => `<svg class="icon" viewBox="0 0 20 20" aria-hidden="true">${path}</svg>`;
const ICONS = {
  left: icon('<path d="M12.5 4.5 7 10l5.5 5.5"/>'), right: icon('<path d="M7.5 4.5 13 10l-5.5 5.5"/>'), close: icon('<path d="m5 5 10 10M15 5 5 15"/>'),
  sheet: icon('<path d="M3.5 3.5h5v5h-5zM11.5 3.5h5v5h-5zM3.5 11.5h5v5h-5zM11.5 11.5h5v5h-5z"/>'), out: icon('<path d="M7.5 5H4v11h11v-3.5M11 3.5h5.5V9M16.5 3.5 9 11"/>'),
};
const copies = (img) => (img.srcset ? img.srcset.split(",").map((s) => s.trim().split(" ")[0]) : [img.src]);
const small = (img) => copies(img)[0];
const best = (img) => new URL(copies(img).at(-1), location).href;

export default function (article) {
  const cover = article.querySelector(".article-top .cover img");
  const inside = [...article.querySelectorAll(".shot-row img")].filter((img) => !img.closest("a"));
  // the cover counts too, unless the text shows it again
  const pictures = cover && !inside.some((i) => i.getAttribute("src") === cover.getAttribute("src")) ? [cover, ...inside] : inside;
  if (!pictures.length) return;

  pictures.forEach((img, i) => {
    img.dataset.open = "";
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    img.setAttribute("aria-label", `放大 Enlarge: ${img.alt || i + 1}`);
    img.addEventListener("click", () => open(i));
    img.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(i); } });
  });

  // the button beside the text that shows them all
  const all = article.querySelector(".all-pictures");
  if (all) {
    all.querySelector(".num").textContent = pictures.length;
    all.addEventListener("click", () => open(0, true));
  }

  let box, stage, large, words, count, sheet, out, now = 0;
  function build() {
    box = document.createElement("dialog");
    box.tabIndex = -1;
    box.className = "lightbox";
    box.setAttribute("aria-label", "圖片 Pictures");
    box.innerHTML = `
      <div class="lightbox-bar"><p class="lightbox-count" aria-live="polite"></p>
        ${pictures.length > 1 ? `<button class="tool" type="button" data-do="sheet" aria-pressed="false" aria-label="總覽 Overview" data-tooltip="總覽 Overview">${ICONS.sheet}</button>` : ""}
        <a class="tool" target="_blank" rel="noopener" aria-label="開啟原圖 Open the file" data-tooltip="開啟原圖 Open the file">${ICONS.out}</a>
        <button class="tool" type="button" data-do="close" aria-label="關閉 Close" autofocus>${ICONS.close}</button></div>
      <div class="lightbox-stage"><img alt="">
        <button class="lightbox-step" type="button" data-step="-1" aria-label="上一張 Previous">${ICONS.left}</button>
        <button class="lightbox-step" type="button" data-step="1" aria-label="下一張 Next">${ICONS.right}</button></div>
      <div class="lightbox-text"></div>
      <div class="lightbox-sheet"></div>`;
    [stage, words, count, sheet, out] = [".lightbox-stage", ".lightbox-text", ".lightbox-count", ".lightbox-sheet", "a.tool"].map((s) => box.querySelector(s));
    large = stage.querySelector("img");
    article.append(box);

    box.addEventListener("click", (e) => {
      const button = e.target.closest("button");
      if (button?.dataset.do === "close") close();
      else if (button?.dataset.do === "sheet") overview(!box.hasAttribute("data-sheet"));
      else if (button?.dataset.step) go(now + +button.dataset.step);
      else if (button?.dataset.to) { overview(false); go(+button.dataset.to); }
      else if (e.target === large) zoom(e);
      else if (e.target === stage && !stage.hasAttribute("data-big")) close();
    });
    box.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
    box.addEventListener("keydown", (e) => {
      if (box.hasAttribute("data-sheet") || stage.hasAttribute("data-big")) return;
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (step) go(now + step);
      if (e.key === "Home") go(0);
      if (e.key === "End") go(pictures.length - 1);
    });
    // a swipe
    let from = null, swiped = -1e3;
    stage.addEventListener("pointerdown", (e) => { from = e.pointerType === "mouse" || !e.isPrimary || stage.hasAttribute("data-big") ? null : [e.clientX, e.clientY]; });
    stage.addEventListener("pointerup", (e) => {
      if (!from) return;
      const x = e.clientX - from[0], y = e.clientY - from[1];
      from = null;
      if (Math.abs(x) > 44 && Math.abs(x) > Math.abs(y) * 1.4) { go(now + (x < 0 ? 1 : -1)); swiped = e.timeStamp; }
    });
    // some browsers send a click after a swipe: it is not meant for the picture
    stage.addEventListener("click", (e) => { if (e.timeStamp - swiped < 60) e.stopPropagation(); }, true);
  }

  function overview(on) {
    if (on && !sheet.children.length) {
      sheet.innerHTML = pictures.map((p, i) => `<button type="button" data-to="${i}"><img src="${small(p)}" alt="" loading="lazy"></button>`).join("");
      [...sheet.children].forEach((b, i) => b.setAttribute("aria-label", pictures[i].alt || `${i + 1}`));
    }
    [...sheet.children].forEach((b, i) => (i === now ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
    box.toggleAttribute("data-sheet", on);
    box.querySelector("[data-do=sheet]")?.setAttribute("aria-pressed", on);
    if (on) { sheet.querySelector("[aria-current]").focus({ preventScroll: true }); sheet.querySelector("[aria-current]").scrollIntoView({ block: "nearest" }); count.innerHTML = `<b>${pictures.length}</b>`; }
    else say();
  }

  const say = () => (count.innerHTML = `<b>${now + 1}</b> / ${pictures.length}`);
  function go(i) {
    if (i < 0 || i >= pictures.length) return;
    now = i;
    const img = pictures[i];
    stage.removeAttribute("data-big");
    large.removeAttribute("style");
    large.className = img.closest(".shot--plate") ? "on-white" : "";
    // the picture of the page stands in until the large one has come
    large.src = img.currentSrc || img.src;
    if (large.src !== best(img)) { const full = new Image(); full.onload = () => now === i && (large.src = full.src); full.src = best(img); }
    // as large as the window, but never more than its own size on a fine screen
    large.width = img.naturalWidth && img.getAttribute("width") || img.naturalWidth || 1200;
    large.height = img.getAttribute("height") || img.naturalHeight || 800;
    large.alt = img.alt;
    out.href = img.src;
    const caption = img.closest("figure")?.querySelector("figcaption");
    words.innerHTML = caption ? caption.innerHTML : "";
    if (!caption && img.alt) words.textContent = img.alt;
    const steps = stage.querySelectorAll(".lightbox-step");
    steps[0].disabled = i === 0;
    steps[1].disabled = i === pictures.length - 1;
    // a button that is hidden or switched off loses the focus: the window takes it, so that the arrow keys go on
    if (box.open && !document.activeElement?.closest(".lightbox button:enabled:not(.lightbox-sheet *), .lightbox a")) box.focus({ preventScroll: true });
    say();
    for (const n of [i + 1, i - 1]) if (pictures[n]) new Image().src = best(pictures[n]);
  }

  // full size, at the place that was clicked
  function zoom(e) {
    const full = +large.getAttribute("width"), seen = large.getBoundingClientRect();
    if (stage.hasAttribute("data-big")) { stage.removeAttribute("data-big"); large.removeAttribute("style"); return; }
    const width = Math.max(full, seen.width * 1.8), x = (e.clientX - seen.left) / seen.width, y = (e.clientY - seen.top) / seen.height;
    stage.setAttribute("data-big", "");
    large.style.width = `${width}px`;
    stage.scrollTo(width * x - stage.clientWidth / 2, (width * seen.height) / seen.width * y - stage.clientHeight / 2);
  }

  // the picture grows out of its place and goes back to it
  function travel(from, to, change) {
    if (!document.startViewTransition || quiet.matches || !from) return change();
    from.style.viewTransitionName = "shot";
    const t = document.startViewTransition(() => { from.style.viewTransitionName = ""; change(); if (to()) to().style.viewTransitionName = "shot"; });
    t.finished.finally(() => { if (to()) to().style.viewTransitionName = ""; });
    t.ready.catch(() => {});
  }
  function open(i, all) {
    if (!box) build();
    history.scrollRestoration = "manual";                    // the page stands at the picture last seen, not where it was
    history.pushState({ picture: true }, "");
    if (all) { go(i); box.showModal(); overview(true); return; }
    travel(pictures[i], () => large, () => { overview(false); go(i); box.showModal(); });
  }
  // closing is a step back; the picture folds away when it arrives
  const close = () => (history.state?.picture ? history.back() : fold());
  addEventListener("popstate", () => { if (!box?.open || history.state?.picture) return; fold(); history.scrollRestoration = "auto"; });
  if (history.state?.picture) history.replaceState(null, "");      // loaded anew while a picture was open
  function fold() {
    const img = pictures[now], sheetOpen = box.hasAttribute("data-sheet");
    travel(sheetOpen ? null : large, () => img, () => {
      box.close();
      if (!sheetOpen) {
        const r = img.getBoundingClientRect();
        if (r.bottom < 80 || r.top > innerHeight - 80) img.scrollIntoView({ block: "center", behavior: "instant" });
        img.focus({ preventScroll: true });
      }
    });
  }
}
