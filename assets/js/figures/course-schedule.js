// Course drawing "space software": four periodic tasks on one processor, and a command that finds its way through them.
//
// The schedule is computed in steps of 1 ms: fixed priorities, the upper row goes first and interrupts the lower ones; a job is due
// when the next one of its task begins. A job works on what was there when its turn came: the command waits for the next turn of the
// radio task, is carried out by the next turn of attitude control after that, and the next turn of telemetry reports it. Two things can be moved: when the command comes, and how long the
// picture task computes. The periods are examples.

import { sheet, svg, tag, two, foot, hand, opening, wide, soon, clamp, round, abs, one } from "./course-parts.js";

const TASKS = [
  { zh: "姿態", en: "Attitude", every: 50, ms: 8 },
  { zh: "通訊", en: "Radio", every: 100, ms: 10 },
  { zh: "影像", en: "Imaging", every: 200, ms: 40 },
  { zh: "遙測", en: "Telemetry", every: 100, ms: 12 },
];
const END = 400, START = { come: 34, ms: 40 }, LOW = 12, TOP = 120;
// narrow: more room for the two languages of a name, as letters keep their size
const W = 400, HIGH = 17, LINE = 27, WIDE = { h: 256, x: 86, row: 43 }, TALL = { h: 308, x: 100, row: 56 };

function simulate(ms) {
  const jobs = TASKS.map(() => []), last = 700;
  for (let t = 0; t < last; t++) {
    TASKS.forEach((task, i) => { if (t % task.every === 0) jobs[i].push({ from: t, due: t + task.every, left: i === 2 ? ms : task.ms, runs: [] }); });
    for (const list of jobs) {
      const job = list.find((j) => j.left > 0);
      if (!job) continue;
      const run = job.runs.at(-1);
      if (run && run[1] === t) run[1]++; else job.runs.push([t, t + 1]);
      job.start ??= t;
      if (!--job.left) job.end = t + 1;
      break;
    }
  }
  return jobs;
}
const route = (jobs, come) => {
  let t = come; const way = [];
  for (const i of [1, 0, 3]) { const job = jobs[i].find((j) => j.from >= t && j.end); if (!job) return null; way.push([i, job]); t = job.end; }
  return way;
};

export function mount(el, { reduced, state, save }) {
  const told = /^(\d+)-(\d+)$/.exec(state);
  let come = told ? clamp(+told[1], 0, 100) : START.come, ms = told ? clamp(+told[2], LOW, TOP) : START.ms;
  const { out } = foot(el, two("拖曳記號", "Drag the marks"), "");
  let paint;

  function build(narrow) {
    const g = narrow ? TALL : WIDE, H = g.h, X = g.x, K = (W - 4 - X) / END, ROW = (i) => 74 + i * g.row, px = (t) => one(X + t * K), s = sheet(el, W, H);
    // ---- rows, time
    let ticks = "", edge = "";
    TASKS.forEach((t, i) => {
      s.word(0, ROW(i) - HIGH / 2, `${t.zh}<span lang="en">${t.en}</span>`, "word--mid word--pile");
      edge += `M${X} ${ROW(i)}H${W - 4}`;
      for (let k = 0; k <= END; k += t.every) ticks += `M${px(k)} ${ROW(i)}v4`;
    });
    s.line(edge, "thin"); s.line(ticks, "quiet");
    let rule = ""; for (let t = 0; t <= END; t += 10) rule += `M${px(t)} ${H - 32}v${t % 100 ? t % 50 ? 3 : 5 : 8}`;
    s.line(rule, "quiet");
    if (narrow) s.word(0, H, "ms", "word--low");
    for (let t = 0; t <= END; t += 100) s.word(px(t), H, t === END && !narrow ? `${t} ms` : t, `word--low num ${t === END ? "word--end" : t ? "word--centre" : ""}`);
    const plain = s.line("", "job"), late = s.line("", "job is-late"), taken = s.line("", "job is-taken"), way = s.line("", "ac way"), span = s.line("", "ac"), flag = s.line("M-5 -7H5L0 1z", "ac-fill"), dots = s.line("", "ac-fill"), bar = s.line(`M0 ${-HIGH - 5}V0`, "ac"), knob = s.line(`M-5 ${-HIGH - 13}H5L0 ${-HIGH - 5}z`, "ac-fill");
    const answer = s.word(0, 10, "", "word--mid word--centre num on-sheet"), long = s.word(0, 0, "", "word--mid num ac-word");

    paint = () => {
      const jobs = simulate(ms), found = route(jobs, come), used = new Set(found?.map(([, j]) => j));
      const boxes = (test) => jobs.map((list, i) => list.filter(test).map((j) => j.runs.filter((r) => r[0] < END).map(([a, b]) => `M${px(a)} ${ROW(i)}V${ROW(i) - HIGH}H${px(Math.min(b, END))}V${ROW(i)}z`).join("")).join("")).join("");
      const over = (j) => (j.end ?? 1e9) > j.due;
      plain.setAttribute("d", boxes((j) => !used.has(j) && !over(j)));
      late.setAttribute("d", boxes((j) => over(j)));
      taken.setAttribute("d", boxes((j) => used.has(j) && !over(j)));
      // ---- the way of the command
      let d = `M${px(come)} ${LINE + 3}`, stops = "";
      const done = found?.at(-1)[1].end ?? 1e9;
      for (const [i, j] of found ?? []) { const y = ROW(i) - HIGH / 2; d += `V${y}H${px(Math.min(j.end, END + 6))}`; stops += `M${px(j.end) - 2.6} ${y}a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0z`; if (j.end > END) break; }
      if (done <= END) d += `V${LINE + 3}`;
      way.setAttribute("d", d); dots.setAttribute("d", stops);
      const right = px(Math.min(done, END));
      span.setAttribute("d", `M${px(come)} ${LINE - 6}H${right}${done <= END ? `M${right} ${LINE - 11}V${LINE - 1}` : ""}`);
      flag.setAttribute("transform", `translate(${px(come)} ${LINE + 1})`);
      s.place(answer, (px(come) + right) / 2, 9); answer.innerHTML = `<b>${done - come} ms</b>`;
      // ---- the two marks
      const at = jobs[2][0].end;
      for (const e of [bar, knob]) e.setAttribute("transform", `translate(${px(at)} ${ROW(2)})`);
      s.place(long, px(at) + 9, ROW(2) - HIGH - 8); long.textContent = `${ms} ms`;
      s.place(gripA, px(come), LINE + 2); s.place(gripB, px(at), ROW(2) - HIGH / 2 - 4);
      gripA.setAttribute("aria-valuenow", come); gripA.setAttribute("aria-valuetext", `${come} ms, 回報 reply ${done - come} ms`);
      gripB.setAttribute("aria-valuenow", ms); gripB.setAttribute("aria-valuetext", `${ms} ms, 回報 reply ${done - come} ms`);
      const load = TASKS.reduce((sum, t, i) => sum + (i === 2 ? ms : t.ms) / t.every, 0);
      out.innerHTML = `${two("處理器", "Processor")} <b>${round(load * 100)}%</b>`;
      out.toggleAttribute("data-bad", jobs.some((list) => list.some((j) => j.from < END && over(j))));
    };
    const tell = () => save(come === START.come && ms === START.ms ? "" : `${come}-${ms}`);
    const setCome = (t) => { come = clamp(round(t), 0, 100); update(); };
    // the end of the first run follows the finger: the length that ends nearest to it
    const setEnd = (t) => { let best = ms, d = 1e9; for (let c = LOW; c <= TOP; c++) { const e = simulate(c)[2][0].end, off = abs(e - t); if (off < d) { d = off; best = c; } } ms = best; update(); };
    const gripA = s.grip("指令到達的時間 When the command comes", null, { axis: "x", from: () => ({ x: come * K, y: 0 }), to: (x) => setCome(x / K), step: 2 * K, end: tell });
    const gripB = s.grip("影像處理的時間 Time for imaging", null, { axis: "x", from: () => ({ x: simulate(ms)[2][0].end * K, y: 0 }), to: (x) => setEnd(x / K), end: tell });
    gripB.addEventListener("keydown", (k) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[k.key]; if (!d) return; k.preventDefault(); k.stopImmediatePropagation(); ms = clamp(ms + 2 * d, LOW, TOP); update(); tell(); }, true);
    for (const [g, a, b] of [[gripA, 0, 100], [gripB, LOW, TOP]]) { g.setAttribute("aria-valuemin", a); g.setAttribute("aria-valuemax", b); }
    paint();
  }

  const update = soon(() => paint());
  wide(el, 360, build);
  if (!reduced && !told) opening(el, 2200, (t) => { come = round(START.come * t); ms = round(96 - (96 - START.ms) * t); paint(); });
  return { reset() { come = START.come; ms = START.ms; update(); } };
}
