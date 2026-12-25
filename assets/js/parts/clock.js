// The clock in the footer (_includes/clock.html, _sass/_footer.scss): Taipei time, and today's way of the Sun.
// The curve is the real height of the Sun over Taipei through the day; window.sky (head-script.html) computes it.
// Dragging the Sun shows the site at that hour until "Now" is pressed.

const MIN = 6e4, DAY = 864e5, ZONE = 8 * 36e5;                       // Taiwan keeps UTC+8 all year
const pad = (n) => String(n).padStart(2, "0");
const hm = (ms, zone = ZONE) => { const d = new Date(+ms + zone); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };

export default function clock(el) {
  const out = Object.fromEntries([...el.querySelectorAll("[data-t]")].map((x) => [x.dataset.t, x]));
  const plot = el.querySelector(".clock-plot"), svg = plot.querySelector("svg"), sun = el.querySelector(".clock-sun"), back = el.querySelector(".clock-now");
  let W = 0, H = 0, base = 0, midnight = 0, x, y, live;

  // ---- the drawing, made anew when the size or the day changes
  const draw = () => {
    W = plot.clientWidth; H = plot.clientHeight;
    const small = W < 560, top = 16;
    base = H - 30;
    midnight = Math.floor((+sky.now() + ZONE) / DAY) * DAY - ZONE;
    x = (ms) => (ms - midnight) / DAY * W;
    y = (deg) => top + (90 - deg) / 180 * (base - 8 - top);
    const { rise, set } = sky.day(midnight + DAY / 2), zero = y(-.833);
    const curve = (from, to) => { let d = ""; for (let i = 0, n = Math.ceil((to - from) / (8 * MIN)); i <= n; i++) { const t = from + (to - from) * i / n; d += `${i ? "L" : "M"}${x(t).toFixed(1)} ${y(sky.sun(t).altitude).toFixed(1)}`; } return d; };
    let ticks = "", hours = "";
    const each = small ? 30 : 15;                                    // minutes between the small ticks
    for (let m = 0; m <= 1440; m += each) ticks += `M${Math.min(Math.round(m / 1440 * W), W - 1) + .5} ${base}v${m % 180 ? m % 60 ? 4 : 7 : 12}`;
    for (let h = 0; h <= 24; h += small ? 6 : 3) hours += `<text class="hour" x="${h / 24 * W}" y="${base + 27}" text-anchor="${h ? h < 24 ? "middle" : "end" : "start"}">${pad(h)}</text>`;
    // the names stand outside the day and above the horizon, where neither the curve nor the line of the Sun ever comes
    const event = (t, zh, en, side) => `<path class="drop" d="M${x(t).toFixed(1)} ${zero}V${base}"/><text class="event" x="${x(t) + side * (small ? 5 : 10)}" y="${zero - 9}" text-anchor="${side < 0 ? "end" : "start"}">${hm(t)} <tspan>${zh}${small ? "" : ` ${en}`}</tspan></text>`;
    // the longest and the shortest day of the year, for comparison, without a date: it moves between the 21st and the 22nd (not when it is about that time anyway)
    const year = new Date(midnight + DAY / 2).getUTCFullYear();
    const solstice = (month, name) => {
      const noon = Date.UTC(year, month, 21, 4), shift = midnight + DAY / 2 - noon, d = sky.day(noon);
      if (Math.abs(shift) < 14 * DAY) return "";
      let path = "";
      for (let i = 0; i <= 40; i++) { const t = d.rise + (d.set - d.rise) * i / 40; path += `${i ? "L" : "M"}${x(t + shift).toFixed(1)} ${y(sky.sun(t).altitude).toFixed(1)}`; }
      return `<path class="solstice" d="${path}"/><text class="hour" x="${x(d.noon + shift) + (month === 5 ? -14 : 0)}" y="${y(sky.sun(d.noon).altitude) + (month === 5 ? 4 : 20)}" text-anchor="${month === 5 ? "end" : "middle"}">${name}</text>`;
    };
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = `<rect class="ground" x="0" y="${zero}" width="${W}" height="${base - zero}"/><path class="horizon" d="M0 ${zero}H${W}"/>
      <path class="here"/>${solstice(5, "夏至 Longest day")}${solstice(11, "冬至 Shortest day")}
      <path class="night" d="${curve(midnight, rise)}"/><path class="night" d="${curve(set, midnight + DAY)}"/><path class="daylight" d="${curve(rise, set)}"/>
      ${event(rise, "日出", "Sunrise", -1)}${event(set, "日落", "Sunset", 1)}
      <path class="ticks" d="M0 ${base + .5}H${W}${ticks}"/>${hours}<circle class="was" r="5"/>`;
  };

  // ---- hands
  let last = "";
  const show = () => {
    const now = +sky.now(), local = new Date(now + ZONE);
    if (now < midnight || now >= midnight + DAY) draw();
    const height = sky.sun(now).altitude, up = height > -.833, deg = Math.abs(Math.round(height));
    const px = x(now), py = y(height);
    sun.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
    svg.querySelector(".here").setAttribute("d", `M${px.toFixed(1)} ${py.toFixed(1)}V${base + 12}`);
    el.toggleAttribute("data-night", !up);
    el.toggleAttribute("data-preview", sky.previewing);
    if (sky.previewing) { const t = Date.now(), c = svg.querySelector(".was"); c.setAttribute("cx", x(t)); c.setAttribute("cy", y(sky.sun(t).altitude)); }

    const text = hm(now), key = text + sky.mode + sky.previewing + sky.dark;
    if (key === last) return;
    last = key;
    const first = Date.UTC(local.getUTCFullYear(), 0, 1), number = Math.floor((+local - first) / DAY) + 1;
    out.time.textContent = text;
    out.utc.textContent = `UTC ${hm(now, 0)}`;
    out.date.textContent = local.toISOString().slice(0, 10).replaceAll("-", ".");
    out.day.textContent = `第 ${number} 日 Day ${number}`;
    const where = [`太陽在地平線${up ? "上" : "下"} ${deg}°`, `The Sun is ${deg}° ${up ? "above" : "below"} the horizon`];
    const why = sky.previewing ? [`預覽 ${text}：${where[0]}，網站是${up ? "淺色" : "深色"}版。`, `Preview of ${text}. ${where[1]}: the ${up ? "light" : "dark"} version of the site.`]
      : sky.mode === "auto" ? [`${where[0]}，所以網站現在是${up ? "淺色" : "深色"}版。拖曳太陽，看看別的時刻。`, `${where[1]}, so the site is in its ${up ? "light" : "dark"} version. Drag the Sun to see another hour.`]
      : [`${where[0]}。你選了${sky.dark ? "深色" : "淺色"}，網站就不跟著太陽。`, `${where[1]}. You chose ${sky.dark ? "dark" : "light"}, so the site does not follow it.`];
    [out.zh.textContent, out.en.textContent] = why;
    sun.setAttribute("aria-valuenow", local.getUTCHours() * 60 + local.getUTCMinutes());
    sun.setAttribute("aria-valuetext", `${text}, ${where[0]} ${where[1]}`);
  };

  // ---- drag, arrow keys, back to now
  let dragging = false, wanted = null, frame = 0;
  const to = (ms) => { wanted = Math.min(Math.max(ms, midnight), midnight + DAY - MIN); frame ||= requestAnimationFrame(() => { frame = 0; sky.preview(wanted); }); };
  const at = (e) => { const r = plot.getBoundingClientRect(); return midnight + (e.clientX - r.left) / r.width * DAY; };
  plot.addEventListener("pointerdown", (e) => { if (e.button || (e.pointerType === "touch" && e.target !== sun)) return; dragging = true; plot.setPointerCapture(e.pointerId); sun.focus({ preventScroll: true, focusVisible: false }); e.preventDefault(); to(at(e)); });
  plot.addEventListener("pointermove", (e) => dragging && to(at(e)));
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) plot.addEventListener(type, () => (dragging = false));
  // a finger may tap a place on the curve; only the Sun itself is dragged, so that the page can still be scrolled
  plot.addEventListener("click", (e) => e.pointerType === "touch" && e.target !== sun && to(at(e)));
  sun.addEventListener("keydown", (e) => {
    const t = +sky.now(), { rise, set } = sky.day(t);
    const next = { ArrowRight: t + 10 * MIN, ArrowUp: t + 10 * MIN, ArrowLeft: t - 10 * MIN, ArrowDown: t - 10 * MIN, PageUp: t + 60 * MIN, PageDown: t - 60 * MIN, Home: rise + 5 * MIN, End: set + 5 * MIN }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    to(next);
  });
  back.addEventListener("click", () => { cancelAnimationFrame(frame); frame = 0; sky.preview(null); sun.focus({ preventScroll: true, focusVisible: false }); });

  document.addEventListener("sky", show);
  new ResizeObserver(() => { if (plot.clientWidth !== W) { draw(); show(); } }).observe(plot);
  // once a second is enough, and only while it can be seen
  new IntersectionObserver(([e]) => { clearInterval(live); if (e.isIntersecting) { show(); live = setInterval(show, 1000); } }).observe(el);
  draw();
  show();
}
