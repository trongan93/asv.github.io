// What a constellation is for, drawn on the ground of the first picture of the home page: a drawing for each entry of _data/home-tasks.yaml.
//   draw(w, id, quad, tone, found, done, k)     quad: the piece of ground, four corners from the north-west round; found, done: how far the first and the second satellite are, 0 to 1; k: strength
// These are drawings, no results. The idea to show the work of the lab as targets on the ground is that of Ted-Hsu0630, see work.js.
import { clamp, ease, mix } from "./work.js";

const on = (q) => (u, v) => ({ x: mix(mix(q[0].x, q[1].x, u), mix(q[3].x, q[2].x, u), v), y: mix(mix(q[0].y, q[1].y, u), mix(q[3].y, q[2].y, u), v) });
/** a round shape with an uneven edge */
const blob = (P, u, v, r, seed, n = 18) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, z = r * (1 + 0.16 * Math.sin(3 * a + seed) + 0.1 * Math.sin(5 * a + 2 * seed)); return P(clamp(u + z * Math.cos(a), 0, 1), clamp(v + z * Math.sin(a), 0, 1)); });
const CLOUDS = [[0.2, 0.3, 0.17], [0.42, 0.22, 0.14], [0.36, 0.62, 0.2], [0.62, 0.46, 0.19], [0.8, 0.26, 0.14], [0.82, 0.7, 0.16], [0.14, 0.76, 0.12]];
const SHIPS = [[0.16, 0.3], [0.34, 0.66], [0.46, 0.24], [0.6, 0.54], [0.74, 0.8], [0.84, 0.32]], CELLS = [2, 3, 8, 9, 10, 13, 14, 15, 16, 21];
const ROADS = [[[0, 0.3], [0.36, 0.4], [0.62, 0.26], [1, 0.34]], [[0.1, 1], [0.34, 0.72], [0.7, 0.66], [1, 0.8]], [[0.52, 0], [0.5, 0.42], [0.66, 0.7], [0.6, 1]]];
const along = (road, t) => { const f = clamp(t, 0, 0.9999) * (road.length - 1), i = Math.floor(f); return [mix(road[i][0], road[i + 1][0], f - i), mix(road[i][1], road[i + 1][1], f - i)]; };

const DRAW = {
  removal(w, P, tone, found, done, k) {
    CLOUDS.forEach(([u, v, r], i) => w.area(blob(P, u, v, r, i), "cloud", 0.8 * k * (1 - ease(u - 0.05, u + 0.12, done * 1.15))));
    if (done > 0.01 && done < 0.99) w.line([P(done, 0), P(done, 1)], "result", k, 2);
  },
  rebuild(w, P, tone, found, done, k) {
    const cell = (n) => { const x = (n % 6) / 6, y = Math.floor(n / 6) / 4; return [P(x, y), P(x + 1 / 6, y), P(x + 1 / 6, y + 0.25), P(x, y + 0.25)]; };
    CELLS.forEach((n, i) => { const a = ease(i * 0.07, i * 0.07 + 0.2, found), b = ease(i * 0.08, i * 0.08 + 0.2, done); w.area(cell(n), "cloud", 0.75 * a * (1 - b) * k); w.area(cell(n), "result", 0.4 * b * k); w.line([...cell(n), cell(n)[0]], b > 0.5 ? "result" : "cloud", 0.8 * a * k, 0.8); });
  },
  objects(w, P, tone, found, done, k) {
    SHIPS.forEach(([u, v], i) => { const p = P(u, v), a = ease(i * 0.12, i * 0.12 + 0.18, found), b = ease(i * 0.12, i * 0.12 + 0.18, done); w.spark(p.x, p.y, "ink", 0.8 * k, 1.1); w.box(p.x, p.y, 6 + 5 * (1 - a), b > 0.5 ? "result" : tone, a * k); });
  },
  vehicles(w, P, tone, found, done, k) {
    ROADS.forEach((road, i) => {
      w.line(road.map(([u, v]) => P(u, v)), "ink", 0.28 * k, 1); const t = 0.08 + 0.44 * found + 0.4 * done - 0.05 * i, trail = Array.from({ length: 10 }, (_, j) => P(...along(road, t - (0.36 * j) / 9))), p = trail[0], c = done > 0.02 ? "result" : tone;
      w.line(trail, c, 0.9 * k, 1.8); w.spark(p.x, p.y, c, k, 1.8); w.box(p.x, p.y, 6.5, c, ease(0.1, 0.3, found) * k);
    });
  },
  flood(w, P, tone, found, done, k) {
    const water = blob(P, 0.42, 0.58, 0.12 + 0.26 * found, 1.4, 26); w.area(water, "beam", 0.42 * k * ease(0, 0.2, found)); w.line([...water, water[0]], "beam", k * ease(0, 0.2, found), 1.3);
    for (const [u, v] of [[0.72, 0.2], [0.86, 0.36]]) { const slide = [P(u - 0.03, v - 0.12), P(u + 0.04, v - 0.1), P(u + 0.05, v + 0.14 * done), P(u - 0.08, v + 0.2 * done)]; w.area(slide, "radar", 0.6 * k * ease(0, 0.3, done)); w.line([...slide, slide[0]], "radar", k * ease(0, 0.3, done), 1.2); }
  },
  // the storm: rings round its eye, turning; then the places that it has hit
  disaster(w, P, tone, found, done, k) {
    for (let i = 0; i < 4; i++) { const a = ease(i * 0.2, i * 0.2 + 0.3, found), r = 0.1 + i * 0.115, turn = w.t * (0.7 - i * 0.12), arc = Array.from({ length: 28 }, (_, j) => { const t = turn + (j / 27) * Math.PI * 1.55; return P(0.5 + r * Math.cos(t), 0.5 + r * Math.sin(t)); }); w.line(arc, tone, a * k * (1 - 0.45 * done), 2 - i * 0.25); }
    [[0.16, 0.18], [0.36, 0.1], [0.62, 0.14], [0.84, 0.26], [0.12, 0.52]].forEach(([u, v], i) => { const a = ease(i * 0.14, i * 0.14 + 0.2, done), p = P(u, v); w.box(p.x, p.y, 6 + 5 * (1 - a), "target", a * k); w.spark(p.x, p.y, "target", a * k, 1.6); });
  },
};
export function draw(w, id, quad, tone, found, done, k) { if (k > 0.01) DRAW[id]?.(w, on(quad), tone, found, done, k); }
