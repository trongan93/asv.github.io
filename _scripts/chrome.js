/*
  page-level motion shared by every page:
  - marks the site bar once the reader has scrolled (data-scrolled)
  - fades blocks in as they enter the viewport (data-reveal)
  - counts figures up from zero the first time they are seen (data-count)
  - lights a block of text up word by word as it is read (data-scroll-text)

  all of them are progressive: without scripts, or with reduced motion on,
  the page simply shows everything in its final state.
*/

{
  const reduceMotion =
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  // ------------------------------------------------------------- site bar

  const watchHeader = () => {
    const header = document.querySelector(".site-header");
    if (!header) return;
    const update = () => {
      if (window.scrollY > 24) header.setAttribute("data-scrolled", "");
      else header.removeAttribute("data-scrolled");
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
  };

  // --------------------------------------------------------------- reveal

  // containers whose children should arrive one after another rather than
  // as a single block
  const GROUPS = [
    ".area-grid",
    ".stat-grid",
    ".news-strip",
    ".grid",
    ".team-container",
    ".metrics",
    ".profile-links",
    ".partner-grid",
    ".funder-split",
  ].join(",");

  const REVEAL_MS = 700;
  const STAGGER_MS = 70;

  const reveal = () => {
    if (reduceMotion || !("IntersectionObserver" in window)) return;

    const targets = [];
    for (const block of document.querySelectorAll("main section > *")) {
      // the news timeline brings its own entries in (see timeline.js)
      if (block.matches("[data-timeline]")) continue;
      if (block.matches(GROUPS) && block.children.length > 1) {
        [...block.children].forEach((child, index) => {
          // stagger within a row, but never keep the reader waiting long
          child.style.setProperty("--reveal-delay", `${(index % 4) * STAGGER_MS}ms`);
          targets.push(child);
        });
      } else {
        targets.push(block);
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          observer.unobserve(target);
          target.setAttribute("data-reveal", "in");
          // once it has arrived, hand the element back to its own styles so
          // hover transitions and transforms behave exactly as before
          const delay = parseFloat(target.style.getPropertyValue("--reveal-delay")) || 0;
          window.setTimeout(() => {
            target.removeAttribute("data-reveal");
            target.style.removeProperty("--reveal-delay");
          }, REVEAL_MS + delay + 100);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
    );

    for (const target of targets) {
      // anything hidden by a filter or collapsed panel is left alone
      if (target.offsetParent === null) continue;
      target.setAttribute("data-reveal", "");
      observer.observe(target);
    }
  };

  // ------------------------------------------------------------- count-up

  const countUp = () => {
    const figures = document.querySelectorAll("[data-count]");
    if (reduceMotion || !("IntersectionObserver" in window)) return;

    const run = (figure) => {
      const end = Number(figure.dataset.count);
      if (!Number.isFinite(end)) return;
      const duration = 1500;
      let start = null;
      const step = (now) => {
        start ??= now;
        const t = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        figure.textContent = Math.round(end * eased);
        if (t < 1) window.requestAnimationFrame(step);
      };
      window.requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          observer.unobserve(target);
          run(target);
        }
      },
      { threshold: 0.6 }
    );

    for (const figure of figures) {
      figure.textContent = "0";
      observer.observe(figure);
    }
  };

  // ---------------------------------------------------------- scroll text

  // splits the paragraphs of a [data-scroll-text] block into words (single
  // characters for Chinese, which has no spaces) and brightens them in
  // reading order as the block travels up the screen
  const scrollText = () => {
    if (reduceMotion) return;
    const CJK = "\\u3000-\\u9fff\\uff00-\\uffef";
    const pieces = new RegExp(`[${CJK}]|[^\\s${CJK}]+|\\s+`, "g");

    const blocks = [];
    for (const block of document.querySelectorAll("[data-scroll-text]")) {
      const units = [];
      for (const paragraph of block.querySelectorAll("p")) {
        // only plain text is split; a paragraph with links or emphasis in it
        // is left exactly as written
        if (paragraph.children.length) continue;
        const text = paragraph.textContent.trim();
        paragraph.textContent = "";
        const cjk = new RegExp(`^[${CJK}]$`);
        const parts = text.match(pieces) ?? [];
        parts.forEach((piece, index) => {
          if (!piece.trim()) {
            // a line break in the source between two Chinese sentences is
            // not a word space, and would show as a gap
            const between = cjk.test(parts[index - 1]) && cjk.test(parts[index + 1]);
            if (!between) paragraph.append(" ");
            return;
          }
          const unit = document.createElement("span");
          unit.textContent = piece;
          paragraph.append(unit);
          units.push({ element: unit, level: -1 });
        });
      }
      if (!units.length) continue;
      block.setAttribute("data-scroll-text", "on");
      blocks.push({ block, units });
    }
    if (!blocks.length) return;

    const DIM = 0.14;
    const SPREAD = 8; // how many units the leading edge fades across

    const update = () => {
      const view = window.innerHeight;
      for (const { block, units } of blocks) {
        const rect = block.getBoundingClientRect();
        if (rect.bottom < -view || rect.top > view * 2) continue;
        // starts as the block's top passes 80% down the screen, and is fully
        // lit by the time its bottom has risen to the middle
        const from = view * 0.8;
        const to = view * 0.5;
        const read = Math.min(Math.max((from - rect.top) / (rect.height + from - to), 0), 1);
        const lit = read * (units.length + SPREAD);
        units.forEach((unit, index) => {
          const amount = Math.min(Math.max((lit - index) / SPREAD, 0), 1);
          const level = Math.round((DIM + (1 - DIM) * amount) * 20) / 20;
          if (level === unit.level) return;
          unit.level = level;
          unit.element.style.opacity = level;
        });
      }
    };

    let queued = false;
    const onScroll = () => {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(() => {
        queued = false;
        update();
      });
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
  };

  const init = () => {
    watchHeader();
    scrollText();
    reveal();
    countUp();
  };

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
}
