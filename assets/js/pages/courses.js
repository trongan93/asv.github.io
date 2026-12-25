// Courses: the player. YouTube (youtube-nocookie.com) is asked only after a click; until then the page shows its own picture.
// A click on the ruler plays that lecture from the minute under the pointer; ?lecture=3 chooses one without playing it.

const HOST = "https://www.youtube-nocookie.com";
const params = () => new URLSearchParams(location.search);

for (const set of document.querySelectorAll(".lecture-set")) {
  const player = set.querySelector(".player"), start = set.querySelector(".player-start"), scale = set.querySelector(".lecture-scale");
  const lectures = [...set.querySelectorAll("[data-video]")];
  if (!lectures.length) continue;
  const rows = matchMedia("(max-width: 700px)"), longest = Math.max(...lectures.map((a) => +a.dataset.minutes));
  let current = 0, frame = null;

  // the marks on the ruler: where it plays, and what a click would choose
  const make = (name) => { const e = document.createElement("span"); e.className = name; e.setAttribute("aria-hidden", "true"); scale.append(e); return e; };
  const now = make("lecture-now"), aim = make("lecture-aim");
  const stand = (mark, i, minute) => {
    const li = lectures[i].parentElement, part = Math.min(1, minute / lectures[i].dataset.minutes);
    // on a phone the lectures stand under each other, all on the scale of the longest
    const width = li.offsetWidth * (rows.matches ? lectures[i].dataset.minutes / longest : 1);
    mark.style.transform = `translate(${li.offsetLeft + width * part}px, ${li.offsetTop}px)`;
  };
  const clock = (minute) => `${Math.floor(minute)}:${String(Math.floor(minute % 1 * 60)).padStart(2, "0")}`;
  const name = (i) => lectures[i].querySelector(".lecture-name").textContent;
  let minute = 0;
  const choose = (i, at = 0) => {
    current = i; minute = at;
    lectures.forEach((a, k) => (k === i ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
    start?.setAttribute("aria-label", `播放 Play: ${name(i)}`);
    stand(now, i, at);
  };
  const play = (i, at = 0) => {
    choose(i, at);
    const a = lectures[i].dataset.video;
    frame?.remove();
    frame = Object.assign(document.createElement("iframe"), {
      src: `${HOST}/embed/${a}?${new URLSearchParams({ list: set.dataset.playlist, autoplay: 1, start: Math.floor(at * 60), enablejsapi: 1, origin: location.origin })}`,
      title: `${set.dataset.title}, ${name(i)}`, allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share", referrerPolicy: "strict-origin-when-cross-origin", allowFullscreen: true,
    });
    // the player tells where it is once it has been greeted
    frame.addEventListener("load", () => frame.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), HOST));
    player.append(frame);
    if (start) start.hidden = true;
    const url = new URL(location); url.searchParams.set("lecture", i + 1); history.replaceState(history.state, "", url);
  };
  addEventListener("message", (e) => {
    if (e.origin !== HOST || !frame || e.source !== frame.contentWindow) return;
    let info; try { info = JSON.parse(e.data).info; } catch { return; }
    if (!info) return;
    const i = info.videoData?.video_id ? lectures.findIndex((a) => a.dataset.video === info.videoData.video_id) : current;
    if (i >= 0 && (i !== current || info.currentTime !== undefined)) { if (i !== current) choose(i); if (info.currentTime !== undefined) stand(now, current, (minute = info.currentTime / 60)); }
  });

  const plain = (e) => !(e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey);
  const at = (a, e) => { const r = a.parentElement.getBoundingClientRect(); return e.detail && !rows.matches ? Math.max(0, Math.min(.98, (e.clientX - r.left) / r.width)) * a.dataset.minutes : 0; };
  start?.addEventListener("click", (e) => { if (!plain(e)) return; e.preventDefault(); play(current, minute); frame.focus(); });
  lectures.forEach((a, i) => {
    a.addEventListener("click", (e) => {
      if (!plain(e)) return;
      e.preventDefault(); play(i, at(a, e));
      const box = player.getBoundingClientRect();
      if (box.top < 60 || box.bottom > innerHeight) player.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    });
    a.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse") return; const m = at(a, { ...e, clientX: e.clientX, detail: 1 }); stand(aim, i, m); aim.dataset.time = clock(m); scale.dataset.aim = ""; });
  });
  scale.addEventListener("pointerleave", () => delete scale.dataset.aim);
  new ResizeObserver(() => stand(now, current, minute)).observe(scale);
  choose(Math.max(0, Math.min(lectures.length - 1, (parseInt(params().get("lecture")) || 1) - 1)));
}
