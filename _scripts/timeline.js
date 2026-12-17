/*
  the Lab News timeline (news/index.md, _styles/timeline.scss).

  - lights the line down as far as the reader has scrolled, and with it the
    marker of every post, and every year, that the light has passed
  - brings each post in from its own side as it comes into view
  - deals the posts out to the left and right of the line by turns, and
    again whenever a category filter or a search hides some of them, so the
    ones that are left still alternate, and each year counts only those
  - keeps the "jump to" links in step with the year on screen

  without this script the page shows every post, alternating by plain css.
*/

{
  const init = () => {
    const timeline = document.querySelector("[data-timeline]");
    if (!timeline) return;

    const lists = [...timeline.querySelectorAll(".timeline-list")];
    const entries = [...timeline.querySelectorAll(".timeline-entry")];
    const years = [...timeline.querySelectorAll(".timeline-year")];
    const links = [...timeline.querySelectorAll(".timeline-jump a")];
    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    // _scripts/search.js hides what does not match by setting display
    const shown = (element) => element.style.display !== "none";

    // the light on the line stops this far down the window
    const reach = () => window.innerHeight * 0.58;

    const update = () => {
      const box = timeline.getBoundingClientRect();
      const light = reach();
      const lit = Math.min(Math.max(light - box.top, 0), box.height - 40);
      timeline.style.setProperty("--progress", `${lit}px`);

      for (const entry of entries) {
        if (!shown(entry)) continue;
        const top = entry.getBoundingClientRect().top;
        if (top < window.innerHeight * 0.9) entry.classList.add("is-in");
        entry.classList.toggle("is-reached", top + 16 < light);
      }

      let current = null;
      for (const year of years) {
        if (!shown(year)) continue;
        const { top, height } = year.getBoundingClientRect();
        const reached = top + height / 2 < light;
        year.classList.toggle("is-reached", reached);
        if (reached) current = year;
      }
      for (const link of links) {
        if (current && link.hash === `#${current.id}`) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      }
    };

    // left, right, left… down the whole page, counting only what is shown
    const deal = () => {
      let count = 0;
      for (const list of lists) {
        let inYear = 0;
        for (const entry of list.children) {
          if (!shown(entry)) continue;
          entry.dataset.side = count++ % 2 ? "right" : "left";
          if (inYear++) delete entry.dataset.first;
          else entry.dataset.first = "";
        }
        // the year says how many of its posts are on show
        const label = list.previousElementSibling?.querySelector(".timeline-year-count");
        if (label) label.textContent = `${inYear} ${inYear === 1 ? "post" : "posts"}`;
      }
      // a year with nothing left in it is folded away: so is its link
      for (const link of links) {
        const year = years.find((heading) => link.hash === `#${heading.id}`);
        link.hidden = year ? !shown(year) : false;
      }
      update();
    };

    let queued = false;
    const soon = (task) => () => {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(() => {
        queued = false;
        task();
      });
    };

    timeline.dataset.live = "";
    deal();

    window.addEventListener("scroll", soon(update), { passive: true });
    window.addEventListener("resize", soon(update));
    // images above arrive and push everything down
    window.addEventListener("load", update);

    // a filter or a search has shown or hidden posts
    const refilter = soon(deal);
    const watcher = new MutationObserver(refilter);
    for (const list of lists)
      watcher.observe(list, { attributes: true, attributeFilter: ["style"], subtree: true });

    for (const link of links) {
      link.addEventListener("click", (event) => {
        const target = document.getElementById(link.hash.slice(1));
        if (!target) return;
        event.preventDefault();
        target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
        window.history.replaceState(null, "", link.hash);
      });
    }
  };

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
}
