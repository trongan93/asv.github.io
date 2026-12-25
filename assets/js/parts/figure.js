// Interactive figures: <figure class="fig" data-figure="name"> gets assets/js/figures/<name>.js when it comes near the screen.
// Frame and classes: _sass/_figure.scss. Caption: _includes/figures/caption.html.
//
//   export function mount(el, { dark, reduced, state, save }) {
//     return {
//       theme(dark)   the site changed its version; called on every frame while the colours fade. CSS follows by itself
//       show(on)      the figure came on the screen or left it: stop loops here
//       reset()       back to the first state. A button with data-reset calls it; it can be pressed once save() got some text
//     };                                                                                          // each of them only if needed
//   }
//   state      what stands in the address after ?name=        save(text)  writes it there; "" takes it away
//              letters, digits and - _ . * need no escaping
//
// For the modules: import { canvas, soon, tokens } from "../parts/figure.js"

const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const isDark = () => root.dataset.dark === "true";

export default async function figure(el) {
  const name = el.dataset.figure, resets = [...el.querySelectorAll("[data-reset]")];
  const changed = (on) => resets.forEach((button) => (button.disabled = !on));
  const state = new URLSearchParams(location.search).get(name) ?? "";
  let wait, made = {};
  const save = (text) => {
    changed(!!text);
    clearTimeout(wait);
    wait = setTimeout(() => {
      const url = new URL(location);
      if (text) url.searchParams.set(name, text); else url.searchParams.delete(name);
      if (url.href !== location.href) history.replaceState(history.state, "", url);
    }, 250);
  };
  changed(!!state);
  try {
    const { mount } = await import(`../figures/${name}.js`);
    made = (await mount(el, { dark: isDark(), reduced: reduced.matches || root.dataset.motion === "off", state, save })) ?? {};
  } catch (error) {
    // the still picture and the caption are there already
    console.error("figure", name, error);
    el.dataset.failed = "";
    return;
  }
  el.dataset.live = "";
  // the button switches itself off: the keyboard goes on from the first control of the figure
  resets.forEach((button) => button.addEventListener("click", () => { made.reset?.(); save(""); el.querySelector("button:enabled, input:enabled, [tabindex='0']")?.focus({ preventScroll: true, focusVisible: button.matches(":focus-visible") }); }));

  if (made.theme) {
    let until = 0, running = false;
    const follow = () => { made.theme(isDark()); running = performance.now() < until; if (running) requestAnimationFrame(follow); };
    let was = isDark();
    document.addEventListener("sky", () => { if (was === (was = isDark())) return; until = performance.now() + 560; if (!running) { running = true; follow(); } });
  }
  if (made.show) {
    new IntersectionObserver(([e]) => made.show(e.isIntersecting && !document.hidden)).observe(el);
    document.addEventListener("visibilitychange", () => { const r = el.getBoundingClientRect(); made.show(!document.hidden && r.bottom > 0 && r.top < innerHeight); });
  }
}

// many calls, one drawing in the next frame
export const soon = (draw) => { let asked = 0; return () => { asked ||= requestAnimationFrame(() => { asked = 0; draw(); }); }; };

// the colours of the page at this place, for a canvas: tokens(el).ink, .mid, .low, .hl, .hl2, .ac, .bg, .p1, .p2
export const tokens = (el) => { const css = getComputedStyle(el); return new Proxy({}, { get: (_, name) => css.getPropertyValue(`--${name}`).trim() }); };

// a canvas that is as sharp as the screen: draw(context, width, height) in CSS pixels, called again when the size changes.
// Returns a function that asks for a new drawing.
export function canvas(element, draw) {
  const context = element.getContext("2d");
  let w = 0, h = 0;
  const paint = soon(() => {
    if (!w || !h) return;
    const sharp = Math.min(devicePixelRatio || 1, 3), W = Math.round(w * sharp), H = Math.round(h * sharp);
    if (element.width !== W || element.height !== H) { element.width = W; element.height = H; }
    context.setTransform(W / w, 0, 0, H / h, 0, 0);
    context.clearRect(0, 0, w, h);
    draw(context, w, h);
  });
  new ResizeObserver(([e]) => { ({ width: w, height: h } = e.contentRect); paint(); }).observe(element);
  return paint;
}
