// /persist/: a click on a time of the transcript plays the video from there.

const video = document.querySelector("#video video");
document.addEventListener("click", (e) => {
  const button = e.target.closest("[data-at]");
  if (!button) return;
  video.currentTime = +button.dataset.at;
  video.play().catch(() => {});      // the browser may refuse; the video then stands at the right place
  video.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  video.focus({ preventScroll: true });
});
