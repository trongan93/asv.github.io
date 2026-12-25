// 「自由把玩 Explore」: the text folds away and the scene of the page gets the whole screen.
// Loaded by stage.js on the first use. Address: ?explore=earth|moon|optical|sar ; Esc, Back and the button lead back.
// It borrows the canvases of the page's stage, so the picture under the visitor's eyes does not even blink.

import { attachControls, lowest } from "./controls.js";
import { stage, first } from "./stage.js";

const D = Math.PI / 180, clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const QUIET = matchMedia("(prefers-reduced-motion: reduce)");
const icon = (d) => `<svg class="icon" viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
const ICON = {
  earth: icon('<circle cx="10" cy="10" r="7.25"/><path d="M2.75 10h14.5M10 2.75c2 1.9 3 4.4 3 7.25s-1 5.35-3 7.25c-2-1.9-3-4.4-3-7.25s1-5.35 3-7.25z"/>'),
  moon: icon('<path d="M16.5 12.1A7 7 0 1 1 7.9 3.5a5.6 5.6 0 0 0 8.6 8.6z"/>'),
  optical: icon('<path d="M8 6.5h4v5.5H8zM1.5 7.5h4.5v3.5H1.5zM14 7.5h4.5v3.5H14zM6 9.25h2M12 9.25h2M8.5 12v2.5h3V12M8.5 14.5l-1.5 2"/>'),
  sar: icon('<path d="M8.5 7.5h3v5.5h-3zM1.5 14.5h17M1.5 8.5H6v2.5H1.5zM14 8.5h4.5v2.5H14zM6 9.75h2.5M11.5 9.75H14M10 13v1.5"/>'),
  close: icon('<path d="m5 5 10 10M15 5 5 15"/>'), plus: icon('<path d="M10 4v12M4 10h12"/>'), minus: icon('<path d="M4 10h12"/>'),
  reset: icon('<path d="M3.4 7.5A7 7 0 1 1 3 10M3 3.75V7.5h3.75"/>'), tilt: icon('<path d="M2.5 14.5c2-3.4 4.6-5 7.5-5s5.500 1.600 7.500 5M10 3v3.500M10 6.500l-1.750-1.750M10 6.500l1.750-1.750"/>'),
};
const two = (zh, en) => `<span lang="zh-Hant">${zh}</span> <span lang="en">${en}</span>`;

// what one can do with each object. far: the height on a phone, whose maps are coarser. half: width in frame heights that a phone gives it, span: its real width, for the field between the panels; view: a picture and no place, so without a dot. y: degrees sideways that bring the part to the front, p: up and down, dist: metres
const OBJECTS = {
  earth: { zh: "地球", en: "Earth", half: 0.74, list: ["地點", "Places"],
    note: two("地面、夜光與雲：NASA Blue Marble、Black Marble、VIIRS，雲圖 <span class=\"ex-day\">2025-10-05</span>。臺灣地面：Sentinel-2。", "Ground, lights and clouds: NASA Blue Marble, Black Marble, VIIRS, clouds of 5 Oct 2025. Taiwan: contains modified Copernicus Sentinel data 2024–2026."),
    items: [
      { id: "taipei", zh: "臺北", en: "Taipei", at: [25.04, 121.54], alt: 420, sun: { az: 140, el: 46 } },
      { id: "taiwan", zh: "臺灣", en: "Taiwan", at: [23.7, 121], alt: 1100, sun: { az: 140, el: 46 } },
      { id: "typhoon", zh: "颱風", en: "Typhoon", at: [20.75, 110.76], alt: 2200, clouds: 1, sun: { az: 110, el: 30 } },
      { id: "night", zh: "東亞的夜晚", en: "East Asia at night", at: [30, 117], alt: 5200, clouds: 0.4, view: true, sun: { az: 300, el: -60 } },
      { id: "hcmc", zh: "胡志明市", en: "Ho Chi Minh City", at: [10.78, 106.7], alt: 1500, sun: { az: 140, el: 50 } },
      { id: "madrid", zh: "馬德里", en: "Madrid", at: [40.42, -3.7], alt: 5200, sun: { az: 160, el: 42 } },
      { id: "texas", zh: "大學城", en: "College Station", at: [30.63, -96.33], alt: 5200, clouds: 0.4, sun: { az: 160, el: 45 } },
    ] },
  moon: { zh: "月球", en: "Moon", half: 0.74, list: ["地點", "Places"],
    note: two("顏色與高度：NASA 月球勘測軌道飛行器（LRO）。近看時的小坑為示意。", "Colour and heights: NASA Lunar Reconnaissance Orbiter. The smallest craters are illustrative."),
    items: [
      { id: "tycho", zh: "第谷坑", en: "Tycho", at: [-43.3, -11.4], alt: 420, sun: { az: 80, el: 18 } },
      { id: "copernicus", zh: "哥白尼坑", en: "Copernicus", at: [9.62, -20.08], alt: 1200, far: 2100, sun: { az: 90, el: 16 } },
      { id: "tranquillity", zh: "寧靜海", en: "Mare Tranquillitatis", at: [8.5, 31.4], alt: 1900, sun: { az: 90, el: 22 } },
      { id: "orientale", zh: "東方海", en: "Mare Orientale", at: [-19.4, -92.8], alt: 2200, sun: { az: 90, el: 20 } },
      { id: "far", zh: "月球背面", en: "Far side", at: [0, 178], alt: 9600, sun: { az: 90, el: 35 } },
    ] },
  optical: { zh: "光學衛星", en: "Optical satellite", half: 1.36, span: 1.09, list: ["部位", "Parts"], note: two("示意模型。", "Illustrative model."), act: { key: "bay", open: ["打開側板", "Open the side door"], shut: ["關上側板", "Close the side door"] },
    items: [
      { id: "optical.telescope", zh: "望遠鏡", en: "Telescope", y: 12, p: -4, dist: 7, up: -0.62 },
      { id: "optical.aperture", zh: "鏡頭蓋", en: "Aperture cover", y: 20, p: -48, dist: 7.5, up: -0.9 },
      { id: "optical.wing", zh: "太陽能板", en: "Solar array", y: 14, p: 4, dist: 11, up: 0.3 },
      { id: "optical.radiator", zh: "散熱板", en: "Radiator", y: -34, p: 4, dist: 6.5, up: 0.6 },
      { id: "optical.startracker", zh: "恆星感測器", en: "Star tracker", y: 24, p: 24, dist: 5.5, up: 1.4 },
      { id: "optical.laser", zh: "雷射通訊", en: "Laser terminal", y: 52, p: 4, dist: 5.2, up: 0.3 },
      { id: "optical.antenna", zh: "天線", en: "Antenna", y: -14, p: -14, dist: 5.2, up: -0.3 },
      { id: "optical.bay", zh: "側板", en: "Side door", y: 14, p: 3, dist: 5.4, up: 0.56, act: 1 },
      { id: "optical.bay.fpga", zh: "機載電腦", en: "On-board computer", y: 10, p: 2, dist: 3.3, up: 0.6, act: 1 },
      { id: "optical.bay.memory", zh: "記憶體", en: "Memory", y: 4, p: 2, dist: 2.9, up: 0.6, act: 1 },
    ] },
  sar: { zh: "SAR 衛星", en: "SAR satellite", half: 1.24, span: 1.2, list: ["部位", "Parts"], note: two("示意模型。", "Illustrative model."), act: { key: "deploy", open: ["展開天線與太陽能板", "Unfold"], shut: ["收起天線與太陽能板", "Fold for launch"] },
    items: [
      { id: "sar.antenna", zh: "雷達天線", en: "Radar antenna", y: 18, p: -34, dist: 30, up: -0.1, act: 1 },
      { id: "sar.wing", zh: "太陽能板", en: "Solar array", y: 16, p: 4, dist: 30, up: 1.6, act: 1 },
      { id: "sar.bus", zh: "衛星本體", en: "Bus", y: 24, p: 6, dist: 17, up: 1.4 },
      { id: "sar.radiator", zh: "散熱板", en: "Radiator", y: 14, p: 4, dist: 14.5, up: 2.4 },
      { id: "sar.startracker", zh: "恆星感測器", en: "Star tracker", y: 26, p: 18, dist: 14.5, up: 1.6 },
    ] },
};
const NAMES = Object.keys(OBJECTS);

let dialog, ui, now = null;
function build() {
  dialog = document.createElement("dialog"); dialog.className = "explore"; dialog.dataset.dark = "true"; dialog.setAttribute("aria-label", "自由把玩 Explore");
  dialog.innerHTML = `
    <div class="ex-view" tabindex="0" role="application" aria-label="用拖曳或方向鍵轉動，加號與減號遠近 Drag or use the arrow keys to turn, plus and minus to zoom"></div>
    <div class="ex-marks" aria-hidden="true"><svg><path/></svg></div>
    <p class="ex-wait" role="status"></p>
    <button class="tool-btn ex-close" type="button">${ICON.close}${two("關閉", "Close")}</button>
    <section class="ex-side"><h2></h2><nav class="ex-list"><h3></h3><ul></ul></nav><p class="ex-note" id="ex-note"></p></section>
    <button class="tool-btn ex-info" type="button" aria-expanded="false" aria-controls="ex-note" aria-label="資料來源 Credits">i</button>
    <div class="ex-tools">
      <div class="ex-sun"><div class="ex-pad" tabindex="0" role="slider" aria-label="太陽的方向 Direction of the Sun" aria-valuemin="0" aria-valuemax="180"><i></i></div><p>${two("太陽", "Sun")}</p></div>
      <p class="ex-alt" hidden><span>${two("高度", "Altitude")}</span><b></b></p>
      <div class="ex-btns">
        <button class="tool-btn ex-act" type="button"></button>
        <button class="tool-btn ex-tilt" type="button" aria-pressed="false">${ICON.tilt}${two("斜看", "Tilt")}</button>
        <span class="ex-zoom"><button class="tool-btn" type="button" data-z="-.45" aria-label="拉近 Zoom in">${ICON.plus}</button><button class="tool-btn" type="button" data-z=".45" aria-label="拉遠 Zoom out">${ICON.minus}</button></span>
        <button class="tool-btn ex-reset" type="button" aria-label="重設 Reset">${ICON.reset}<span class="ex-word">${two("重設", "Reset")}</span></button>
      </div>
    </div>
    <div class="ex-objects" role="group" aria-label="看什麼 Object">${NAMES.map((k) => `<button type="button" data-o="${k}" aria-pressed="false">${ICON[k]}${two(OBJECTS[k].zh, OBJECTS[k].en)}</button>`).join("")}</div>`;
  document.body.append(dialog);
  const q = (s) => dialog.querySelector(s);
  ui = { view: q(".ex-view"), marks: q(".ex-marks"), line: q(".ex-marks path"), svg: q(".ex-marks svg"), wait: q(".ex-wait"), title: q("h2"), side: q(".ex-side"), tools: q(".ex-tools"), info: q(".ex-info"), note: q(".ex-note"), close: q(".ex-close"), listName: q(".ex-list h3"), list: q(".ex-list ul"), pad: q(".ex-pad"), dot: q(".ex-pad i"), alt: q(".ex-alt"), altB: q(".ex-alt b"), act: q(".ex-act"), tilt: q(".ex-tilt"), reset: q(".ex-reset"), objects: [...dialog.querySelectorAll("[data-o]")] };
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); now?.leave(); });
  ui.close.addEventListener("click", () => now?.leave());
  ui.info.addEventListener("click", () => ui.info.setAttribute("aria-expanded", ui.side.toggleAttribute("data-note")));
  ui.objects.forEach((b) => { b.addEventListener("click", () => now?.show(b.dataset.o)); for (const t of ["pointerenter", "focus"]) b.addEventListener(t, () => now?.warm(b.dataset.o)); });
  dialog.querySelectorAll("[data-z]").forEach((b) => b.addEventListener("click", () => now?.ctl.step(+b.dataset.z)));
  ui.reset.addEventListener("click", () => now?.reset());
  ui.act.addEventListener("click", () => now?.act());
  ui.tilt.addEventListener("click", () => now?.tilt());
  dialog.addEventListener("keydown", (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const n = +e.key; if (n >= 1 && n <= 4) now?.show(NAMES[n - 1]); });
  // the Sun: drag the light over the small disc. Middle = full light, rim = half, outside the rim there is only a thin edge left
  const put = (e) => { const r = ui.pad.getBoundingClientRect(), m = r.width / 2; now?.sun((e.clientX - r.left - m) / m, -(e.clientY - r.top - m) / m); };
  let on = false;
  ui.pad.addEventListener("pointerdown", (e) => { on = true; ui.pad.setPointerCapture(e.pointerId); put(e); });
  ui.pad.addEventListener("pointermove", (e) => on && put(e));
  for (const t of ["pointerup", "pointercancel"]) ui.pad.addEventListener(t, () => (on = false));
  ui.pad.addEventListener("keydown", (e) => { const a = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!a || !now) return; e.preventDefault(); e.stopPropagation(); const p = now.ctl.sunAt(); now.sun(p.x + a[0] * 0.05, p.y + a[1] * 0.05); });
}

const address = (what) => { const u = new URL(location.href); if (what) u.searchParams.set("explore", what); else u.searchParams.delete("explore"); return u; };

export async function explore(s, what = "earth") {
  if (!OBJECTS[what]) what = "earth";
  if (now) return now.show(what);
  if (!dialog) build();
  s ??= first() || spare();
  const from = document.activeElement, pushed = !new URLSearchParams(location.search).has("explore");
  if (pushed) history.pushState({ explore: 1 }, "", address(what)); else history.replaceState(history.state, "", address(what));

  const rect = () => s.box.getBoundingClientRect(), page = s.name, wasLive = s.live;
  let object = "", ctl = null, chosen = null, marks = [], untouched = true, spinning = 0, leaving = false, aim = 0, fit0 = null, fitT = 1, tilted = false, leaned = null, hot = null;
  let arrived = Promise.resolve();        // the flight to an object. What is asked for meanwhile waits for its end: else the light of the page would stay on the satellite
  const after = (f) => { const k = object; arrived.then(() => { if (object === k && !leaving) f(); }); };
  const me = (now = { get ctl() { return ctl; }, show, warm, leave, reset, act, tilt, sun });

  document.documentElement.dataset.exploring = "";
  dialog.showModal(); ui.view.focus({ preventScroll: true });
  ui.wait.textContent = ""; const slow = setTimeout(() => (ui.wait.innerHTML = two("載入中", "Loading")), 400);
  await s.make(true); if (!s.live) await Promise.race([s.ready, new Promise((r) => setTimeout(r, 12000))]);
  clearTimeout(slow);
  if (leaving) return;
  if (!s.live) { ui.wait.innerHTML = two("這個瀏覽器開不了 3D 畫面。", "This browser cannot show the 3D view."); return; }
  ui.wait.textContent = "";

  // the frame of the picture on the whole screen: first exactly where it was on the page, then its new place
  const place = () => {
    const W = innerWidth, H = innerHeight, o = OBJECTS[object || what];
    if (H < 520) { const top = 14, foot = 66; return { cx: W / 2, cy: (H - foot + top) / 2, h: Math.min((H - foot - top) * 1.16, (W - 330) / (o.span || o.half)) }; }                  // a phone held sideways: tools left and right, the full height for the object
    if (W >= 900) {                       // in the middle of the field between the two panels
      const l = ui.side.getBoundingClientRect().right, r = ui.tools.getBoundingClientRect().left, w = Math.max(r - l - 40, W * 0.455);
      return { cx: (l + r) / 2, cy: (H - 72) / 2, h: Math.min(H * 0.96, w / (o.span || o.half)) };
    }
    const foot = Math.min(H * 0.36, 292), top = 64; return { cx: W / 2, cy: (H - foot + top) / 2, h: Math.min((H - foot - top) * 1.12, W / (o.half * (object === "optical" ? 0.86 : 1))) };
  };
  const onPage = () => { const r = rect(), k = s.target.frame; return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, h: Math.max(r.height, r.width / k) }; };
  let fitTo = null;
  const fit = () => { const f = s.frame, e = fitT < 0.5 ? 4 * fitT ** 3 : 1 - (2 - 2 * fitT) ** 3 / 2; for (const k in f) f[k] = fit0[k] + (fitTo[k] - fit0[k]) * e; };
  const glide = (to) => { fit0 = { ...s.frame }; fitTo = to; fitT = QUIET.matches ? 1 : 0; };
  fit0 = fitTo = onPage();

  ui.view.append(s.layer); dialog.dataset.live = "";
  s.lend({ area: ui.view, fit, close: () => leave(true), tick,
    controls: (space, craft, view, change, wake) => (ctl = attachControls(ui.view, { space, craft, view, onChange: change, onWake: wake, reducedMotion: () => QUIET.matches, mode: "off",
      onGrab: () => { untouched = false; ui.view.dataset.touched = ""; }, onTap: tap })) });
  ctl.explore(true); s.resize(); const offFrame = s.on("frame", draw); let waiting = 0;
  const offWait = s.on("wait", (b) => { clearTimeout(waiting); ui.wait.textContent = ""; if (b) waiting = setTimeout(() => (ui.wait.innerHTML = `<span>${two("載入中", "Loading")}</span>`), 350); });
  const sized = () => { s.resize(); fitTo = place(); fit0 = { ...fitTo }; fitT = 1; fit(); s.compose(); };
  addEventListener("resize", sized); addEventListener("popstate", back);
  const hover = (e) => { if (e.pointerType !== "mouse" || e.buttons) return; const m = near(e.clientX, e.clientY, 22); if (m !== hot) { hot = m; ui.view.dataset.part = m ? "1" : ""; s.wake(); draw(); } };
  ui.view.addEventListener("pointermove", hover);
  show(what);
  return me;

  function show(k) {
    if (!OBJECTS[k] || !s.live) return; const o = OBJECTS[k], again = k === object; if (again) return reset();
    object = k; chosen = hot = null; untouched = true; spinning = 0; aim = 0; tilted = false; dialog.dataset.object = k;
    if (location.search.includes("explore")) history.replaceState(history.state, "", address(k));
    ui.title.innerHTML = two(o.zh, o.en); ui.note.innerHTML = o.note; ui.listName.innerHTML = two(...o.list);
    ui.objects.forEach((b) => b.setAttribute("aria-pressed", b.dataset.o === k));
    ui.list.replaceChildren(...o.items.map((i) => { const li = document.createElement("li"), b = document.createElement("button"); b.type = "button"; b.innerHTML = two(i.zh, i.en); b.dataset.id = i.id; b.setAttribute("aria-pressed", "false"); b.addEventListener("click", () => pick(i)); li.append(b); return li; })); ui.list.scrollLeft = 0;
    ui.act.hidden = !o.act; ui.tilt.hidden = ui.alt.hidden = k !== "earth" && k !== "moon"; ui.tilt.setAttribute("aria-pressed", "false");
    marks.forEach((m) => m.el.remove()); marks = o.items.map((i) => { const el = document.createElement("span"); el.innerHTML = `<b>${two(i.zh, i.en)}</b>`; ui.marks.append(el); return { ...i, el }; }); ui.line.setAttribute("d", "");
    ctl.mode(k === "earth" ? "globe" : k); glide(place());
    s.setDay(0);
    arrived = s.resolve(`explore-${k}`).then(async (v) => { if (object !== k || leaving) return; label(v[k]?.[o.act?.key]); if (o.act) await s.craftWanted(); if (object === k && !leaving) return s.move(v, 1150); }).catch((e) => console.warn("explore:", e.message));
  }
  // the maps of the other body, as soon as a pointer comes near its button
  function warm(k) { if (s.live && !navigator.connection?.saveData) { s.space.preload(k === "moon" ? "moon" : "earth").catch(() => {}); if (OBJECTS[k].act) s.craftWanted(); } }
  function pick(i, tapped) {
    untouched = false; chosen = i.id; ui.list.querySelectorAll("button").forEach((b) => { const on = b.dataset.id === i.id; b.setAttribute("aria-pressed", on); if (on && innerWidth < 900) b.parentElement.parentElement.scrollTo({ left: b.offsetLeft - 40, behavior: "smooth" }); });
    after(() => { if (chosen === i.id) fly(i, tapped); });
  }
  function fly(i, tapped) {
    if (i.at) { tilted = false; ui.tilt.setAttribute("aria-pressed", "false"); ctl.flyTo({ lat: i.at[0], lon: i.at[1], alt: i.far && small() ? i.far : i.alt, tilt: 0, heading: 0, sun: i.sun }, { ms: 1500 }); }
    else if (!tapped) { const c = s.state[object], base = c.yaw; if (i.act !== undefined && !on()) turn(); ctl.flyTo({ [object]: { y: i.y - base, p: i.p - c.pitch, dist: i.dist } }, { ms: 1100 }); aim = i.up; }
    s.wake();
  }
  function small() { return innerWidth < 900 || innerHeight < 520; }
  function on() { return s.target[object][OBJECTS[object].act.key] > 0.5; }
  function label(v) { const a = OBJECTS[object].act; if (a) { ui.act.innerHTML = two(...(v > 0.5 ? a.shut : a.open)); ui.act.setAttribute("aria-pressed", "false"); } }
  function act() { after(turn); }
  function turn() { const a = OBJECTS[object].act; if (!a) return; const v = on() ? 0 : 1; untouched = false; const n = structuredClone(s.state); n[object][a.key] = v; label(v); s.move(n, a.key === "bay" ? 1500 : 3200, (t) => t * t * (3 - 2 * t), true); }
  // the camera steps back to the south while it looks up, so that the place in the middle stays in the middle
  function tilt() { after(lean); }
  function lean() {
    untouched = false; tilted = !tilted; ui.tilt.setAttribute("aria-pressed", tilted);
    const c = here(), R = object === "moon" ? 1737.4 : 6371, fine = (s.space.tier || "desktop") === "desktop", q = (alt) => R / (R + alt), away = (t, alt) => Math.asin(clamp(Math.sin(t * D) / q(alt), 0, 1)) / D - t;
    const middle = c.lat + away(c.tilt, c.alt), south = (t, alt) => clamp(middle - away(t, alt), -84, 84), slope = (alt) => Math.asin(q(alt) * Math.sin(64 * D)) / D;
    let alt = c.alt, to = 0;
    if (tilted) { // the camera may have to stand higher where it goes: that height, and the step that belongs to it
      for (let i = 0; i < 4; i++) alt = Math.max(c.alt, lowest(object, south(slope(alt), alt), c.lon, fine));
      to = slope(alt); leaned = { from: c.alt, alt };
    } else if (leaned && Math.abs(Math.log(c.alt / leaned.alt)) < 0.05) alt = leaned.from;      // down again to where it was, unless the hand has changed the height
    ctl.flyTo({ tilt: to, lat: south(to, alt), alt, heading: 0 }, { ms: 900 });
  }
  function reset() { chosen = null; tilted = false; aim = 0; untouched = true; spinning = 0; ui.tilt.setAttribute("aria-pressed", "false"); ui.list.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", "false")); ctl.reset(); const k = object; s.resolve(`explore-${k}`).then((v) => { if (k === object && OBJECTS[k].act && v[k][OBJECTS[k].act.key] !== s.target[k][OBJECTS[k].act.key]) { label(v[k][OBJECTS[k].act.key]); s.move(v, 1200, undefined, true); } }); }
  function sun(x, y) { untouched = false; ctl.stop(); ctl.sunTo(x, y); s.wake(); }
  function here() { return s.space.state.cam; }

  function tick(dt) {
    if (fitT < 1) { fitT = Math.min(1, fitT + dt / 1000); fit(); s.compose(); s.wake(); }
    if (leaving) return;
    const h = ctl.state, sat = object === "optical" || object === "sar";
    if (untouched && spinning < 24000 && fitT >= 1 && !QUIET.matches && document.documentElement.dataset.motion !== "off") { spinning += dt; const v = dt * (1 - spinning / 24000); if (sat) h[object].y += v * 0.003; else h.lon += v * 0.0012; s.compose(); s.wake(); }
    if (sat) { // near the satellite the part one looks at comes to the middle
      const c = s.state[object], d = c.dist * Math.exp(h[object].zoom), y = -(aim || (object === "optical" ? 0.2 : 1.2)) / d / 0.2493 * (aim ? Math.cos(h[object].p * D) : 1); if (Math.abs(y - c.y) > 0.002) { c.y += (y - c.y) * (1 - Math.exp(-dt / 200)); s.compose(); s.wake(); }
    } else {
      const c = here(), R = object === "moon" ? 1737.4 : 6371, edge = Math.asin(R / (R + c.alt)) / D;
      if (h.tilt > edge) { h.tilt = edge; s.compose(); }
      if (object === "earth" && s.state.body === "earth") { const k = chosen && marks.find((m) => m.id === chosen)?.clouds || sm(500, 4500, c.alt); if (Math.abs(s.state.clouds - k) > 0.004) { s.state.clouds = k; s.compose(); s.wake(); } }    // under the clouds when one comes near
    }
  }

  // ---- names on their hairlines
  function where(m) { return m.at ? s.project(m.at[0], m.at[1]) : s.anchor(m.id); }
  function near(x, y, r) { let best = null, d0 = r; for (const m of marks) if (m.shown) { const d = Math.hypot(m.x - x, m.y - y); if (d < d0) { d0 = d; best = m; } } return best; }
  function tap(x, y) { const m = near(x, y, 32); if (m) pick(m, !m.at); else { chosen = null; ui.list.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", "false")); draw(); } s.wake(); }
  function draw() {
    if (leaving) return; let line = "";
    const busy = s.space.state.body !== s.target.body || fitT < 0.6;
    for (const m of marks) {
      const p = busy || m.view ? { visible: false } : where(m), open = m.id === chosen || m === hot; m.shown = p.visible && p.x > 0 && p.x < innerWidth && (open || !marks.some((o) => o !== m && o.shown && marks.indexOf(o) < marks.indexOf(m) && Math.hypot(o.x - p.x, o.y - p.y) < 13)); m.x = p.x; m.y = p.y; m.el.toggleAttribute("data-shown", m.shown); m.el.toggleAttribute("data-open", open && m.shown);
      if (!m.shown) continue; m.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
      if (!open) continue;
      const name = m.el.firstElementChild, left = p.x > innerWidth * 0.62;
      if (small()) {                      // on a small screen beside the part would be on the satellite: the name stands above it, or below where there is no room
        const w = name.offsetWidth, h = name.offsetHeight, x = clamp(p.x - w / 2, 8, innerWidth - w - 8), high = p.y - 58 - h, y = high > (innerHeight < 520 ? 12 : 150) ? high : p.y + 58;
        name.style.left = `${x - p.x}px`; name.style.right = "auto"; name.style.top = `${y - p.y}px`; line += `M${p.x.toFixed(1)} ${p.y.toFixed(1)}V${(y < p.y ? y + h : y).toFixed(1)}`;
      } else { name.style = ""; m.el.toggleAttribute("data-left", left); line += `M${p.x.toFixed(1)} ${p.y.toFixed(1)}l${left ? -64 : 64} ${-64 * 0.62}h${left ? -14 : 14}`; }
    }
    ui.line.setAttribute("d", line); ui.marks.toggleAttribute("data-chosen", !!line);
    const u = ctl.sunAt(), r = Math.hypot(u.x, u.y); ui.pad.style.setProperty("--x", `${(50 + u.x * 50).toFixed(1)}%`); ui.pad.style.setProperty("--y", `${(50 - u.y * 50).toFixed(1)}%`); ui.pad.style.setProperty("--l", (1 - sm(0.45, 1, r)).toFixed(2)); ui.pad.setAttribute("aria-valuenow", Math.round(r * 180)); ui.pad.setAttribute("aria-valuetext", `${Math.round(r * 180)}°`);
    if (!ui.alt.hidden) { const a = here().alt; ui.altB.textContent = `${Math.round(a > 2000 ? Math.round(a / 100) * 100 : a > 500 ? Math.round(a / 10) * 10 : a).toLocaleString("en")} km`; }
  }

  function back() { if (!new URLSearchParams(location.search).has("explore")) leave(true); }
  function leave(gone) {
    if (leaving) return; leaving = true;
    if (!gone) { if (pushed) history.back(); else history.replaceState(history.state, "", address(null)); }
    removeEventListener("popstate", back); if (!ctl) return done();
    removeEventListener("resize", sized); ui.view.removeEventListener("pointermove", hover); offFrame(); offWait(); clearTimeout(waiting); ui.wait.textContent = ""; marks.forEach((m) => m.el.remove()); ui.line.setAttribute("d", ""); dialog.dataset.leaving = "";
    s.setDay(document.documentElement.dataset.dark === "true" ? 0 : 1); ctl.mode("off");
    s.resolvePage().then((v) => { const ms = QUIET.matches ? 0 : 900; s.move(v, ms); glide(onPage()); setTimeout(() => { dialog.dataset.gone = ""; setTimeout(done, QUIET.matches ? 0 : 300); }, ms + 60); });
  }
  function done() {
    now = null; if (ctl) { s.box.append(s.layer); s.lend(null); s.resize(); s.space.render(true); s.craft?.render(true); }
    delete dialog.dataset.live; delete dialog.dataset.leaving; delete dialog.dataset.gone; delete document.documentElement.dataset.exploring; delete ui.view.dataset.touched; dialog.close(); if (from?.isConnected) from.focus({ preventScroll: true });
    if (s.spare) { s.dispose(); s.host.remove(); }
  }
}

// a page without a scene of its own gets one for the visit
function spare() { const d = document.createElement("div"); d.className = "ex-spare"; d.dataset.scene = "research"; d.innerHTML = '<div class="stage"><div class="stage-live"></div></div>'; document.body.append(d); const s = stage(d, "research", { manual: true }); s.spare = true; return s; }
