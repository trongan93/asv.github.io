// What the craft over the picture are doing: beams that point at the ground, the line they scan, the pictures they bring back, the targets found in them, and the data on its way.
// The idea and most of its forms are those of the first opening of this site by Ted-Hsu0630 (_scripts/hero.js in the history, 5906920), which drew them on a flat Earth; here they lie over the live scene.
//
//   const w = work(canvas);   w.begin(W, H)     clears it and moves its clock on; then in pixels of the picture:
//   w.t                       seconds that it has run. It stands while the visitor wants no motion
//   w.beam(from, quad, tone, k, name)   a cone from a lens to a piece of ground (four corners) with the line it reads out
//   w.tile(quad, tone, k)     a picture taken: a wash, a hairline and brackets at the corners
//   w.area(points, tone, a)  w.line(points, tone, k, width, dash)  w.box(x, y, half, tone, k)  w.arc(x, y, r, from, to, tone, k)
//   w.sight(x, y, tone, k)  w.spark(x, y, tone, k)  w.path(a, b, tone, k)  w.packets(a, b, tone, k, n, pace)  w.ring(x, y, r, tone, k)  w.label(x, y, zh, en, tone, k, side)
// k is a strength from 0 to 1. Tones: beam, radar, heat, target, result, bad, cloud, ink.
const TAU = Math.PI * 2, root = document.documentElement;
const TONES = { dark: { beam: "126,190,255", radar: "255,190,92", heat: "255,128,96", target: "255,196,84", result: "128,232,190", bad: "255,98,92", ink: "236,238,241", cloud: "240,244,250", ground: "5,6,8" }, light: { beam: "20,98,170", radar: "168,92,0", heat: "190,58,22", target: "176,86,0", result: "0,118,78", bad: "196,30,34", ink: "14,18,24", cloud: "255,255,255", ground: "244,246,248" } };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const quiet = matchMedia("(prefers-reduced-motion: reduce)");

export function work(canvas) {
  const c = canvas.getContext("2d"), w = { t: 0, moving: true }; let last = 0, tone = TONES.dark, font = "";
  const ink = (name, a) => `rgba(${tone[name]},${clamp(a).toFixed(3)})`;
  const trace = (points) => { c.beginPath(); points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); };
  const middle = (q) => ({ x: q.reduce((s, p) => s + p.x, 0) / q.length, y: q.reduce((s, p) => s + p.y, 0) / q.length });
  w.begin = (W, H) => {
    const r = Math.min(devicePixelRatio || 1, 2), now = performance.now(), a = Math.round(W * r), b = Math.round(H * r); if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; }
    c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, W, H); w.moving = !quiet.matches && root.dataset.motion !== "off"; w.t += w.moving ? Math.min(0.08, (now - last) / 1000) : 0; last = now;
    tone = TONES[root.dataset.dark === "false" ? "light" : "dark"]; font ||= getComputedStyle(document.body).fontFamily;
  };
  w.tile = (q, name, k) => {
    if (k < 0.01) return; trace(q); c.closePath(); c.fillStyle = ink(name, 0.13 * k); c.fill(); c.strokeStyle = ink(name, 0.4 * k); c.lineWidth = 0.8; c.stroke();
    c.strokeStyle = ink(name, k); c.lineWidth = 1.5; c.beginPath();
    q.forEach((p, i) => { const a = q[(i + 3) % 4], b = q[(i + 1) % 4], s = (e) => { const l = Math.hypot(e.x - p.x, e.y - p.y) || 1, f = Math.min(0.28, 14 / l); return [mix(p.x, e.x, f), mix(p.y, e.y, f)]; }; c.moveTo(...s(a)); c.lineTo(p.x, p.y); c.lineTo(...s(b)); }); c.stroke();
  };
  w.beam = (from, q, name, k) => {
    if (k < 0.01) return; const m = middle(q), g = c.createLinearGradient(from.x, from.y, m.x, m.y); g.addColorStop(0, ink(name, 0.5 * k)); g.addColorStop(1, ink(name, 0.1 * k));
    // the outline of the cone: the two corners that lie furthest to its sides
    const dir = Math.atan2(m.y - from.y, m.x - from.x), side = q.map((p) => { let a = Math.atan2(p.y - from.y, p.x - from.x) - dir; a = Math.atan2(Math.sin(a), Math.cos(a)); return [a, p]; }).sort((a, b) => a[0] - b[0]), one = side[0][1], two = side[side.length - 1][1];
    trace([from, one, two]); c.closePath(); c.fillStyle = g; c.fill(); c.strokeStyle = ink(name, 0.55 * k); c.lineWidth = 0.9; trace([one, from, two]); c.stroke();
    trace(q); c.closePath(); c.fillStyle = ink(name, 0.2 * k); c.fill();
    // the line goes to and fro over the ground and leaves an afterglow
    const f = w.t * 1.7, at = Math.sin(f), way = Math.cos(f) >= 0 ? 1 : -1;
    for (let i = 7; i >= 0; i--) { const v = (clamp(at - way * i * 0.07, -1, 1) + 1) / 2, a = { x: mix(q[0].x, q[3].x, v), y: mix(q[0].y, q[3].y, v) }, b = { x: mix(q[1].x, q[2].x, v), y: mix(q[1].y, q[2].y, v) }; c.strokeStyle = ink(name, 0.85 * k * (1 - i / 8) ** 2); c.lineWidth = i ? 1 : 1.8; trace([a, b]); c.stroke(); }
  };
  w.area = (points, name, a) => { if (a < 0.01) return; trace(points); c.closePath(); c.fillStyle = ink(name, a); c.fill(); };
  w.line = (points, name, k, wide = 1.2, dash = []) => { if (k < 0.01) return; c.save(); c.setLineDash(dash); c.strokeStyle = ink(name, k); c.lineWidth = wide; c.lineJoin = "round"; trace(points); c.stroke(); c.restore(); };
  w.box = (x, y, r, name, k) => { if (k < 0.01) return; c.strokeStyle = ink(name, k); c.lineWidth = 1.4; c.strokeRect(x - r, y - r, 2 * r, 2 * r); };
  w.arc = (x, y, r, a, b, name, k) => { if (k < 0.01) return; c.strokeStyle = ink(name, k); c.lineWidth = 1; c.beginPath(); c.arc(x, y, r, a, b); c.stroke(); };
  w.spark = (x, y, name, k, r = 2) => { if (k < 0.01) return; const g = c.createRadialGradient(x, y, 0, x, y, r * 4.5); g.addColorStop(0, ink(name, 0.65 * k)); g.addColorStop(1, ink(name, 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 4.5, 0, TAU); c.fill(); c.fillStyle = ink(name, k); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  w.sight = (x, y, name, k, r = 5) => { if (k < 0.01) return; const b = w.moving ? (w.t * 0.55) % 1 : 0.4; c.lineWidth = 1.4; c.strokeStyle = ink(name, 0.85 * k * (1 - b)); c.beginPath(); c.arc(x, y, r + b * 15, 0, TAU); c.stroke(); c.strokeStyle = ink(name, k); c.beginPath(); c.arc(x, y, r, 0, TAU); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + i * r * 1.3, y + j * r * 1.3); c.lineTo(x + i * r * 2.1, y + j * r * 2.1); } c.stroke(); c.fillStyle = ink(name, k); c.beginPath(); c.arc(x, y, 1.6, 0, TAU); c.fill(); };
  w.path = (a, b, name, k, dash = [3, 6]) => { if (k < 0.01) return; c.save(); c.setLineDash(dash); c.lineDashOffset = -w.t * 26; c.strokeStyle = ink(name, k); c.lineWidth = 1.1; trace([a, b]); c.stroke(); c.restore(); };
  w.packets = (a, b, name, k, n = 2, pace = 0.45) => { for (let i = 0; i < n; i++) { const t = (w.t * pace + i / n) % 1; w.spark(mix(a.x, b.x, t), mix(a.y, b.y, t), name, k * ease(0, 0.1, t) * (1 - ease(0.9, 1, t))); } };
  w.ring = (x, y, r, name, k, dash = [], wide = 1.2) => { if (k < 0.01) return; c.save(); c.setLineDash(dash); c.lineDashOffset = w.t * 8; c.strokeStyle = ink(name, k); c.lineWidth = wide; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); c.restore(); };
  /** a small plate with a point in its tone; side: which end stands at x, "left", "middle" or "right" */
  w.label = (x, y, zh, en, name, k, side = "left") => {
    if (k < 0.01) return; c.save(); c.font = `400 13px ${font}`; const text = [zh, en].filter(Boolean).join(" "), wide = c.measureText(text).width + 26; if (side === "right") x -= wide; if (side === "middle") x -= wide / 2; x = clamp(x, 6, canvas.clientWidth - wide - 6);
    c.fillStyle = ink("ground", 0.76 * k); c.beginPath(); c.rect(x, y - 12, wide, 24); c.fill(); c.strokeStyle = ink(name, 0.6 * k); c.lineWidth = 0.8; c.stroke(); c.fillStyle = ink(name, k); c.beginPath(); c.arc(x + 10, y, 2.6, 0, TAU); c.fill(); c.fillStyle = ink("ink", k); c.textBaseline = "middle"; c.fillText(text, x + 19, y + 0.5); c.restore();
  };
  return w;
}
