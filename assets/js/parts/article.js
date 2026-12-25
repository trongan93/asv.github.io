// Reading an article: which languages are shown, the list of contents, the folded description.

import { hashId, quiet } from "../site.js";

const root = document.documentElement;

export default function (article) {
  const text = article.querySelector(".text");
  languages(article, text);
  contents(article.querySelector(".toc"), text);
  article.querySelectorAll(".fold-button").forEach(fold);
}

// ---- 中文 / 雙語 / English. The page sets data-read before it is painted; the style does the rest.
function languages(article, text) {
  const buttons = [...article.querySelectorAll("button[data-read]")];
  if (!buttons.length) return;
  const show = () => buttons.forEach((b) => b.setAttribute("aria-pressed", b.dataset.read === (root.dataset.read || "both")));
  buttons.forEach((b) => b.addEventListener("click", () => {
    // whatever is being read stays where it is on the screen
    const seen = [...text.children].find((e) => e.getBoundingClientRect().bottom > 120);
    const before = seen?.getBoundingClientRect().top;
    root.dataset.read = b.dataset.read;
    try { sessionStorage.setItem("read", b.dataset.read); } catch {}
    if (seen && before < 120) scrollBy({ top: seen.getBoundingClientRect().top - before, behavior: "instant" });
    show();
  }));
  show();
}

// ---- contents: a bar beside the current entry grows as its part of the text is read
function contents(toc, text) {
  if (!toc) return;
  const list = toc.querySelector("ol"), bar = toc.querySelector(".toc-now"), here = toc.querySelector(".toc-here"), rail = toc.closest(".rail-stick");
  const links = [...list.querySelectorAll("a")];
  const heads = links.map((a) => document.getElementById(hashId(a.hash)));
  const mark = Object.assign(document.createElement("span"), { className: "toc-mark" });
  list.append(mark);

  let tops = [], rows = [], end = 1, now = -1;
  const measure = () => {
    const y = scrollY;
    tops = heads.map((h) => h.getBoundingClientRect().top + y);
    const first = links[0].parentNode.offsetTop;
    rows = links.map((a) => [a.parentNode.offsetTop - first, a.parentNode.offsetHeight]);
    end = text.getBoundingClientRect().bottom + y;
    move();
  };
  const move = () => {
    const line = scrollY + innerHeight * .3;
    let i = tops.findLastIndex((t) => t <= line);
    const from = i < 0 ? 0 : tops[i], to = tops[i + 1] ?? end;
    const part = i < 0 ? 0 : Math.min(1, (line - from) / Math.max(1, to - from));
    if (i < 0) i = 0;
    mark.style.transform = `translateY(${rows[i][0]}px) scaleY(${Math.max(3, rows[i][1] * part)})`;
    toc.style.setProperty("--read", Math.min(1, Math.max(0, (line - tops[0]) / Math.max(1, end - tops[0]))));
    if (i === now) return;
    now = i;
    links.forEach((a, n) => (n === i ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
    const name = heads[i].querySelector(root.dataset.read === "en" ? "[lang=en]" : "[lang|=zh]") || heads[i];
    here.textContent = [...name.childNodes].filter((n) => !n.classList?.contains("anchor")).map((n) => n.textContent).join("");
    if (rail.scrollHeight > rail.clientHeight) rail.scrollTo({ top: list.offsetTop + rows[i][0] - rail.clientHeight / 2 });
  };
  let waiting;
  addEventListener("scroll", () => { waiting ??= requestAnimationFrame(() => { waiting = null; move(); }); }, { passive: true });
  new ResizeObserver(measure).observe(text);
  addEventListener("resize", measure);

  // the switch of the languages at the end of the list takes over when the one under the title is out of sight
  const first = text.closest(".article").querySelector(".article-bar .article-lang");
  if (first) new IntersectionObserver(([e]) => toc.toggleAttribute("data-far", !e.isIntersecting), { rootMargin: "-70px 0px 0px" }).observe(first);

  // on a phone the list hangs from a bar
  const open = (on) => { toc.toggleAttribute("data-open", on); bar.setAttribute("aria-expanded", on); if (on) measure(); };
  bar.addEventListener("click", () => open(!toc.hasAttribute("data-open")));
  list.addEventListener("click", (e) => e.target.closest("a") && open(false));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && toc.hasAttribute("data-open")) { open(false); bar.focus(); } });
  document.addEventListener("pointerdown", (e) => toc.contains(e.target) || open(false));
}

// ---- a long description shows its beginning; the button opens the rest
function fold(button) {
  const box = document.getElementById(button.getAttribute("aria-controls"));
  const set = (closed) => { box.toggleAttribute("data-closed", closed); button.setAttribute("aria-expanded", !closed); };
  button.addEventListener("click", () => {
    const closed = !box.hasAttribute("data-closed");
    set(closed);
    if (closed) box.scrollIntoView({ block: "start", behavior: quiet.matches ? "instant" : "smooth" });
  });
  box.addEventListener("focusin", () => set(false));
}
