// Team page: photos or bios. The radio buttons work by CSS alone; this keeps the choice in the address (?view=bios&person=hsi-kai-wang),
// and lets the portraits move from one view into the other.

const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
const views = $$('.views [name="view"]'), people = $$(".person");
const view = () => views.find((input) => input.checked).value;

const address = (to, person, push) => {
  const url = new URL(location);
  to === "bios" ? url.searchParams.set("view", to) : url.searchParams.delete("view");
  person ? url.searchParams.set("person", person) : url.searchParams.delete("person");
  if (push) url.hash = "";
  if (url.href !== location.href) history[push ? "pushState" : "replaceState"](null, "", url);
};
const asked = () => { const p = new URLSearchParams(location.search), person = people.find((x) => x.id === p.get("person"))?.id ?? ""; return [person || p.get("view") === "bios" ? "bios" : "photos", person]; };

// ---- from one view to the other. Portraits that can be seen before or after travel, off the screen if need be; the others just appear
const seen = (element) => { const r = element.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
const name = () => people.forEach((p) => { const face = $(".face", p); if (seen(face)) face.style.viewTransitionName = `face-${p.id}`; });
const unname = () => people.forEach((p) => ($(".face", p).style.viewTransitionName = ""));
const reach = (person) => document.getElementById(person).scrollIntoView({ block: "start", behavior: "instant" });
let turn = 0;
const show = (to, person = "", still = false) => {
  const change = () => {
    views.forEach((input) => (input.checked = input.value === to));
    if (person) reach(person);
  };
  if (still || !document.startViewTransition || quiet.matches) return change();
  const mine = ++turn;
  name();
  const move = document.startViewTransition(() => { change(); name(); });
  move.ready.catch(() => {});
  move.finished.finally(() => mine === turn && unname());
};
views.forEach((input) => input.addEventListener("change", () => {
  views.forEach((other) => (other.checked = other !== input));      // back for a moment, so that the old view is the picture the move starts from
  address(input.value, "", true);
  show(input.value);
  input.focus({ preventScroll: true });
}));
people.forEach((p) => $(".person-open", p).addEventListener("click", () => {
  address("bios", p.id, true);
  show("bios", p.id);
  $("h3 a", p).focus({ preventScroll: true, focusVisible: false });
}));
addEventListener("popstate", () => { const [to, person] = asked(); if (to !== view() || person) show(to, person); });
{
  const [to, person] = asked();
  if (to !== view()) show(to, person, true);
  // the letters come later and move everything a little
  if (person) document.fonts?.ready.then(() => scrollY && reach(person));
}
