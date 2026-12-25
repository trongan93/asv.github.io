// Course drawing "mission and system design": the V. Down the left side a need becomes a system and a part, at the bottom
// it is built, up the right side each step is checked against its partner at the same height.
//
// The example is a telescope that has to show things of 2 m on the ground. All numbers are computed here (textbook optics):
//   need      2.0 m on the ground, also when it looks 20 degrees to the side
//   system    seen from 500 km that is an angle of 2.0 / 500 km = 4.0 microradian
//   part      a mirror is that sharp from 1.22 x 550 nm / 4.0 microradian = 168 mm
// and upwards, for the mirror that was made: its own sharpness, then with 1.5 microradian of shaking, then on the ground at 20 degrees.
// So a good part is not yet a good system, and a good system not yet what was needed.

import { sheet, svg, tag, two, opening, clamp, round, sqrt, cos, PI } from "./course-parts.js";

const NEED = 2, HIGH = 500, WAVE = .55, SHAKE = 1.5, SIDE = 20 * PI / 180, START = 192, LOW = 150, TOP = 240;
const ANGLE = NEED / HIGH * 1000, MIRROR = 1.22 * WAVE / ANGLE * 1000;                         // microradian, mm
const system = (mm) => sqrt((1.22 * WAVE / mm * 1000) ** 2 + SHAKE ** 2);
const ground = (mm) => system(mm) * HIGH / 1000 / cos(SIDE) ** 2;
const STEPS = [
  { y: 32, left: ["任務", "Mission", `≤ ${NEED.toFixed(1)} m`], right: ["確認", "Validation"], read: (mm) => `${ground(mm).toFixed(1)} m`, good: (mm) => ground(mm) <= NEED },
  { y: 93, left: ["系統", "System", `≤ ${ANGLE.toFixed(1)} µrad`], right: ["驗證", "Verification"], read: (mm) => `${system(mm).toFixed(1)} µrad`, good: (mm) => system(mm) <= ANGLE },
  { y: 154, left: ["零件", "Part", `≥ ${Math.ceil(MIRROR)} mm`], right: ["測試", "Test"], read: (mm) => `${mm} mm`, good: (mm) => mm >= MIRROR },
];
const W = 400, H = 256, FOOT = 222, half = (y) => 14 + (FOOT - y) * .36;                         // half width of the V at a height

export function mount(el, { reduced, state, save }) {
  let mm = clamp(+state || START, LOW, TOP), chosen = -1;
  const s = sheet(el, W, H), rows = STEPS.map((step, i) => {
    const l = 200 - half(step.y), r = 200 + half(step.y), row = { ...step, l, r };
    row.trace = s.line(`M${l + 9} ${step.y}H${r - 9}`, "trace");
    row.want = s.word(l - 16, step.y, `${two(step.left[0], step.left[1])}<b>${step.left[2]}</b>`, "word--mid word--end step");
    row.have = s.word(r + 16, step.y, `${two(...step.right)}<b></b>`, "word--mid word--start step");
    // the whole height of a step answers, on both sides
    row.area = tag("button", "vee-step", "", s.box);
    row.area.type = "button"; row.area.style.top = `${(step.y - 28) / H * 100}%`; row.area.style.height = `${56 / H * 100}%`;
    row.area.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && choose(i));
    row.area.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && choose(-1));
    row.area.addEventListener("focus", () => choose(i)); row.area.addEventListener("blur", () => choose(-1));
    return row;
  });
  // the two legs, with an arrow each
  const at = (y, side) => 200 + side * half(y), leg = (a, b, side) => `M${at(a, side)} ${a}L${at(b, side)} ${b}`;
  const cuts = [12, ...STEPS.flatMap(({ y }) => [y - 8, y + 8]), FOOT - 24];
  for (const side of [-1, 1]) { let d = ""; for (let i = 0; i < cuts.length; i += 2) d += leg(cuts[i], cuts[i + 1], side); s.line(d); }
  const tip = (x, y, a) => s.line([-.45, .45].map((d) => `M${x} ${y}L${x + 8 * Math.cos(a + d)} ${y + 8 * Math.sin(a + d)}`).join(""));
  tip(at(FOOT - 24, -1), FOOT - 24, -Math.atan2(1, .36) - Math.atan2(0, 1) - PI + 2 * Math.atan2(1, .36)); tip(at(12, 1), 12, PI - Math.atan2(1, .36));
  for (const r of rows) { r.a = svg("circle", { cx: r.l, cy: r.y, r: 6.5, class: "node" }, s.svg); r.b = svg("circle", { cx: r.r, cy: r.y, r: 6.5, class: "node" }, s.svg); }
  for (const r of rows) r.mark = s.line("", "mark");
  // what is built: the mirror, seen from the front
  const mirror = svg("g", { transform: `translate(200 ${FOOT})` }, s.svg), rim = svg("circle", { class: "node" }, mirror), hole = svg("circle", { class: "quiet" }, mirror), size = s.line("", "ac", mirror);
  s.word(200 - 40, FOOT + 6, two("製造", "Build"), "word--mid word--end");
  const made = s.word(200 + 40, FOOT + 6, "", "word--mid word--start num ac-word");

  const line = el.querySelector(".machine-foot");
  line.innerHTML = `<label class="machine-range"><span>${two("鏡片口徑", "Mirror")}</span><input class="range" type="range" min="${LOW}" max="${TOP}" step="1" style="--n: 18"></label>`;
  const input = line.querySelector("input");
  const paint = () => {
    const r = 7 + (mm - LOW) * .13 + 6;
    rim.setAttribute("r", r); hole.setAttribute("r", r * .3); size.setAttribute("d", `M${-r} 0H${r}M${-r} -5V5M${r} -5V5`);
    made.innerHTML = `<b>${mm} mm</b>`;
    rows.forEach((row, i) => {
      const good = row.good(mm), on = i === chosen;
      row.have.querySelector("b").textContent = row.read(mm);
      row.have.toggleAttribute("data-bad", !good);
      for (const e of [row.want, row.have]) e.toggleAttribute("data-on", on);
      row.trace.setAttribute("class", `trace${good ? " is-good" : ""}${on ? " is-on" : ""}`);
      row.b.setAttribute("class", good ? "node is-good" : "node is-bad"); row.a.setAttribute("class", on ? "node is-on" : "node");
      row.mark.setAttribute("class", good ? "mark" : "mark bad");
      row.mark.setAttribute("d", good ? `M${row.r - 3} ${row.y + .2}l2.2 2.4l4 -4.8` : `M${row.r - 2.4} ${row.y - 2.4}l4.8 4.8m0 -4.8l-4.8 4.8`);
      row.area.setAttribute("aria-label", `${row.left.join(" ")}, ${row.right.join(" ")} ${row.read(mm)}: ${good ? "符合 met" : "不符 not met"}`);
    });
    input.value = mm; input.setAttribute("aria-valuetext", `${mm} mm`);
  };
  const choose = (i) => { chosen = i; paint(); };
  const set = (v) => { v = clamp(round(v), LOW, TOP); if (v !== mm) { mm = v; paint(); } };
  input.addEventListener("input", () => { set(+input.value); save(mm === START ? "" : String(mm)); });
  paint();
  if (!reduced && !state) opening(el, 1900, (t) => set(154 + (START - 154) * t));
  return { reset() { set(START); } };
}
