// city-mesh.js: turns the data of the city (city.bin, everlight.bin) into arrays for the graphics chip. Used by city.js only. Units: metres, x east, y north, z up, origin LAB.
export const R = 6371000;
/** reads one container `CTY1`: { name: typed array, …, meta } */
export function unpack(buf) {
  const v = new DataView(buf); if (v.getUint32(0) !== 0x43545931) throw new Error("city: no CTY1");
  const n = v.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)).trim()), at = 8 + n, o = { meta: h.meta || {} };
  const T = { i16: Int16Array, u16: Uint16Array, i8: Int8Array, u8: Uint8Array, u32: Uint32Array, f32: Float32Array };
  for (const k in h.chunks) { const c = h.chunks[k], A = T[c.type], p = at + c.at; o[k] = p % A.BYTES_PER_ELEMENT ? new A(buf.slice(p, p + c.n * A.BYTES_PER_ELEMENT)) : new A(buf, p, c.n); }
  return o;
}
export const rand = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const inside = (x, y, r, a, b) => { let c = false; for (let i = a, j = b - 1; i < b; j = i++) { const xi = r[i * 2], yi = r[i * 2 + 1], xj = r[j * 2], yj = r[j * 2 + 1]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
class Grow { constructor(A, n) { this.a = new A(n); this.n = 0; } push(...v) { if (this.n + v.length > this.a.length) { const b = new this.a.constructor(this.a.length * 2 + v.length); b.set(this.a); this.a = b; } for (const x of v) this.a[this.n++] = x; } get out() { return this.a.subarray(0, this.n); } }

// ---------------------------------------------------------------- roads
/** joins the ways into long lines, gives viaducts their height, cuts streets at the crossings */
export function roads(d) {
  const { road: P, rfirst: F, rclass: C, rwidth: W, rlevel: L, rone: O } = d, n = C.length, key = (i) => P[i * 2] * 65536 + P[i * 2 + 1], at = new Map();
  for (let i = 0; i < n; i++) for (let k = F[i]; k < F[i + 1]; k++) { const q = key(k); let a = at.get(q); if (!a) at.set(q, (a = [])); a.push(i, k); }
  const dir = (i, end) => { const a = end ? F[i + 1] - 2 : F[i], x = P[a * 2 + 2] - P[a * 2], y = P[a * 2 + 3] - P[a * 2 + 1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const used = new Uint8Array(n), chains = [];
  const next = (i, fwd) => { // the way that goes on most straight from the end (or the start) of this one
    const e = fwd ? F[i + 1] - 1 : F[i], a = at.get(key(e)), t = dir(i, fwd); let best = -1, bc = 0.8;
    for (let j = 0; j < a.length; j += 2) { const o = a[j], k = a[j + 1]; if (o === i || used[o] || O[o] !== O[i] || Math.abs(C[o] - C[i]) > 0 || (fwd ? k !== F[o] : k !== F[o + 1] - 1)) continue; const u = dir(o, !fwd), c = t[0] * u[0] + t[1] * u[1]; if (c > bc) { bc = c; best = o; } }
    return best;
  };
  for (let i = 0; i < n; i++) {
    if (used[i]) continue; used[i] = 1; const c = [i]; let k; while ((k = next(c[c.length - 1], true)) >= 0) { used[k] = 1; c.push(k); } while ((k = next(c[0], false)) >= 0) { used[k] = 1; c.unshift(k); }
    const x = [], y = [], w = [], v = [], id = []; c.forEach((q, j) => { for (let p = F[q] + (j ? 1 : 0); p < F[q + 1]; p++) { x.push(P[p * 2] / 10); y.push(P[p * 2 + 1] / 10); w.push(W[q] / 5); v.push(L[q]); id.push(p); } });
    if (x.length < 2) continue; const s = [0]; for (let p = 1; p < x.length; p++) s.push(s[p - 1] + Math.hypot(x[p] - x[p - 1], y[p] - y[p - 1]));
    chains.push({ x, y, w, v, id, s, len: s[s.length - 1], cls: C[i], one: O[i] });
  }
  // heights: decks lie 9 m (15 m) high; where a deck ends or meets the ground, the road comes down over 150 m
  const H = [0, 9, 14.5], high = new Map();
  for (const c of chains) for (let p = 0; p < c.x.length; p++) if (c.v[p]) { const q = key(c.id[p]); high.set(q, Math.max(high.get(q) || 0, H[c.v[p]])); }
  for (const c of chains) {
    const m = c.x.length; if (!c.v.some((v) => v)) { c.up = false; continue; } c.up = true;
    // a finer line, so that ramps bend softly
    const x = [], y = [], w = [], v = [], s = []; for (let p = 0; p < m - 1; p++) { const l = c.s[p + 1] - c.s[p], k = Math.max(1, Math.ceil(l / 12)); for (let j = 0; j < k; j++) { const t = j / k; x.push(c.x[p] + (c.x[p + 1] - c.x[p]) * t); y.push(c.y[p] + (c.y[p + 1] - c.y[p]) * t); w.push(c.w[p]); v.push(H[c.v[p]]); s.push(c.s[p] + l * t); } }
    x.push(c.x[m - 1]); y.push(c.y[m - 1]); w.push(c.w[m - 1]); v.push(H[c.v[m - 1]]); s.push(c.len);
    const free = (p) => { const a = at.get(key(c.id[p])); for (let j = 0; j < a.length; j += 2) if (L[a[j]]) { const k = a[j]; if (!c.id.includes(a[j + 1])) return false; } return true; }; // nothing else that is high goes on from here
    const edge = (p) => Math.max(Math.abs(c.x[p]), Math.abs(c.y[p])) > 2300, z0 = free(0) && !edge(0) ? 0 : high.get(key(c.id[0])) || 0, z1 = free(m - 1) && !edge(m - 1) ? 0 : high.get(key(c.id[m - 1])) || 0, G = 0.062;
    v[0] = z0; v[v.length - 1] = z1; for (let p = 1; p < v.length; p++) v[p] = Math.min(v[p], v[p - 1] + (s[p] - s[p - 1]) * G); for (let p = v.length - 2; p >= 0; p--) v[p] = Math.min(v[p], v[p + 1] + (s[p + 1] - s[p]) * G);
    for (let r = 0; r < 3; r++) for (let p = 1; p < v.length - 1; p++) v[p] = (v[p - 1] + 2 * v[p] + v[p + 1]) / 4;
    c.x = x; c.y = y; c.w = w; c.z = v; c.s = s;
  }
  // junctions of streets on the ground: where two named streets share a point
  const J = new Map(); for (const [q, a] of at) { const s = new Set(); let w = 0, c = 9; for (let j = 0; j < a.length; j += 2) { const i = a[j]; if (L[i]) continue; const end = a[j + 1] === F[i] || a[j + 1] === F[i + 1] - 1; s.add(i); if (!end) s.add(-i - 1); w = Math.max(w, W[i] / 5); c = Math.min(c, C[i]); } if (s.size > 2) J.set(q, { w, c }); }
  return { chains, J, key };
}

/** flat strips for the streets near the building: x y | across, half width, along, class | cut at the start, cut at the end, length, one way */
export function ribbons(net, reach) {
  const v = new Grow(Float32Array, 60000), id = new Grow(Uint32Array, 60000), jobs = [];
  for (const c of net.chains) {
    if (c.up && !c.v.some((l) => !l)) continue; const m = c.id ? c.id.length : 0; if (c.up) continue; let a = 0;
    for (let p = 1; p < m; p++) { const j = net.J.get(net.key(c.id[p])); if (p < m - 1 && !(j && j.c <= 3)) continue; jobs.push([c, a, p]); a = p; }
  }
  const strip = (c, a, b, extra, cls) => {
    const L = c.s[b] - c.s[a]; if (L < 0.5) return; let near = 1e9; for (let p = a; p <= b; p++) near = Math.min(near, Math.hypot(c.x[p], c.y[p])); if (near > reach) return;
    const ja = net.J.get(net.key(c.id[a])), jb = net.J.get(net.key(c.id[b])), w = c.w[a], ca = ja ? ja.w / 2 + 2.5 : a ? 0 : -1, cb = jb ? jb.w / 2 + 2.5 : b < c.x.length - 1 ? 0 : -1, h = w / 2 + extra + 0.5;
    let k = v.n / 10; for (let p = a; p <= b; p++) {
      const q = Math.max(p - 1, 0), r = Math.min(p + 1, c.x.length - 1); let tx = c.x[r] - c.x[q], ty = c.y[r] - c.y[q]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      const d1 = Math.hypot(c.x[p] - c.x[q], c.y[p] - c.y[q]) || 1, co = p > 0 ? Math.max(0.5, (tx * (c.x[p] - c.x[q]) + ty * (c.y[p] - c.y[q])) / d1) : 1, g = h / co;
      v.push(c.x[p] + ty * g, c.y[p] - tx * g, h, w / 2 + extra, c.s[p] - c.s[a], cls, ca, cb, L, c.one, c.x[p] - ty * g, c.y[p] + tx * g, -h, w / 2 + extra, c.s[p] - c.s[a], cls, ca, cb, L, c.one);
      if (p > a) { id.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); k += 2; }
    }
  };
  for (const [c, a, b] of jobs) if (c.cls > 0 && c.cls < 4) strip(c, a, b, 3.4, 9); // pavements first, then lanes, then avenues over them
  for (let k = 4; k >= 0; k--) for (const [c, a, b] of jobs) if (c.cls === k) strip(c, a, b, 0, k);
  return { v: v.out, id: id.out };
}

// a plain mesh: pos 3, normal 3, uv 2, material 1
export class Solid {
  constructor() { this.v = new Grow(Float32Array, 90000); this.i = new Grow(Uint32Array, 60000); }
  quad(a, b, c, d, m, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], e = d[0] - a[0], f = d[1] - a[1], g = d[2] - a[2]; let nx = y * g - z * f, ny = z * e - x * g, nz = x * f - y * e; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = this.v.n / 9; this.v.push(...a, nx, ny, nz, u0, v0, m, ...b, nx, ny, nz, u1, v0, m, ...c, nx, ny, nz, u1, v1, m, ...d, nx, ny, nz, u0, v1, m); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** four-sided prism between two squares (half widths a, b), turned by yaw */
  prism(x, y, z0, z1, a, b, m, yaw = 0, ay = a, by = b, cap = true) {
    const c = Math.cos(yaw), s = Math.sin(yaw), p = (u, v, z) => [x + u * c - v * s, y + u * s + v * c, z], A = [p(-a, -ay, z0), p(a, -ay, z0), p(a, ay, z0), p(-a, ay, z0)], B = [p(-b, -by, z1), p(b, -by, z1), p(b, by, z1), p(-b, by, z1)];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, w = i % 2 ? ay : a; this.quad(A[i], A[j], B[j], B[i], m, -w, z0, w, z1); } if (cap) this.quad(B[0], B[1], B[2], B[3], m, -b, -by, b, by);
  }
}
/** decks, edge walls, pillars. Materials: 0 concrete, 1 road surface of a deck (u across, v along), 2 light wall, 3 tower 101 */
export function viaduct(net, S, reach) {
  let piers = 0; for (const c of net.chains) {
    if (!c.up) continue; const n = c.x.length, A = [], B = [], N = [];
    for (let p = 0; p < n; p++) { const q = Math.max(p - 1, 0), r = Math.min(p + 1, n - 1), tx = c.x[r] - c.x[q], ty = c.y[r] - c.y[q], l = Math.hypot(tx, ty) || 1; N.push([ty / l, -tx / l]); }
    let d = 1e9; for (let p = 0; p < n; p++) d = Math.min(d, Math.hypot(c.x[p], c.y[p])); if (d > reach) continue;
    const P = (p, o, z) => [c.x[p] + N[p][0] * o, c.y[p] + N[p][1] * o, c.z[p] + z];
    for (let p = 0; p < n - 1; p++) {
      const h = c.w[p] / 2 + 0.4, g = c.w[p + 1] / 2 + 0.4, s0 = c.s[p], s1 = c.s[p + 1], low = c.z[p] + c.z[p + 1] < 0.3; if (low) continue; // on the ground the street strip shows it
      S.quad(P(p, h, 0.02), P(p + 1, g, 0.02), P(p + 1, -g, 0.02), P(p, -h, 0.02), 1, 0, 0, 0, 0);
      { const a = S.v.a, k = S.v.n - 36; a[k + 6] = h; a[k + 7] = s0; a[k + 15] = g; a[k + 16] = s1; a[k + 24] = -g; a[k + 25] = s1; a[k + 33] = -h; a[k + 34] = s0; }
      const T = 1.7, D = Math.min(1.7, 0.4 + c.z[p] * 0.2), W = 1.0; // depth of the girder, height of the edge wall
      for (const e of [1, -1]) {
        const o = e > 0 ? [p, p + 1] : [p + 1, p], q = (i, off, z) => P(i, e * ((i === p ? h : g) + off), z), u = e > 0 ? [s0, s1] : [s1, s0];
        S.quad(q(o[0], 0.25, -0.55), q(o[1], 0.25, -0.55), q(o[1], 0.25, W), q(o[0], 0.25, W), 2, u[0], -0.55, u[1], W); // outside
        S.quad(q(o[1], 0, 0), q(o[0], 0, 0), q(o[0], 0, W), q(o[1], 0, W), 2, u[1], 0, u[0], W); S.quad(q(o[0], 0.25, W), q(o[1], 0.25, W), q(o[1], 0, W), q(o[0], 0, W), 2, u[0], 0, u[1], 0.25);
        S.quad(q(o[0], -T, -D), q(o[1], -T, -D), q(o[1], 0.25, -0.55), q(o[0], 0.25, -0.55), 0, u[0], 0, u[1], 1); // the slanting side of the box girder
      }
      S.quad(P(p + 1, g - T, -D), P(p, h - T, -D), P(p, -h + T, -D), P(p + 1, -g + T, -D), 0);
    }
    for (let s = 14; s < c.len - 8; s += 32) { let p = 0; while (c.s[p + 1] < s) p++; const t = (s - c.s[p]) / (c.s[p + 1] - c.s[p]), z = c.z[p] + (c.z[p + 1] - c.z[p]) * t - 1.6; if (z < 2.2) continue; const x = c.x[p] + (c.x[p + 1] - c.x[p]) * t, y = c.y[p] + (c.y[p + 1] - c.y[p]) * t, a = Math.atan2(N[p][1], N[p][0]), w = c.w[p] / 2;
      S.prism(x, y, 0, z - 1.5, Math.min(1.6, w * 0.32), Math.min(1.6, w * 0.32), 0, a, 1, 1, false); S.prism(x, y, z - 1.5, z, Math.min(1.6, w * 0.32), w * 0.8, 0, a, 1, 1.05, false); piers++; }
  }
  return piers;
}
/** Taipei 101, 2.8 km to the south-east: the landmark that tells everybody which city this is */
export function landmark(S) {
  const x = 2656, y = -923, m = 3; S.prism(x, y, 0, 118, 31, 24, m); let z = 118; for (let i = 0; i < 8; i++) { S.prism(x, y, z, z + 32.6, 22.5, 27, m); z += 32.6; S.prism(x, y, z, z + 1.4, 27.6, 27.6, m); z += 1.4; }
  S.prism(x, y, z, z + 22, 17, 15, m); S.prism(x, y, z + 22, z + 46, 11, 9, m); S.prism(x, y, z + 46, 508, 3.4, 0.7, m);
}

// ---------------------------------------------------------------- houses
/** walls as instances (one per edge, 16 bytes), roofs as triangles. far: more houses further out, as plain blocks; free(x, y) says whether something may stand there */
export async function houses(d, o, pause) {
  const { ring: P, first: F, tri: T, tfirst: G, height: H, base: B, kind: K, seed: Q } = d, all = K.length; let n = all; if (o.max && n > o.max) n = o.max;
  const E = F[n], wall = new ArrayBuffer(E * 16), wi = new Int16Array(wall), wu = new Uint16Array(wall), wb = new Uint8Array(wall), roof = new ArrayBuffer(E * 12), ri = new Int16Array(roof), ru = new Uint16Array(roof), rb = new Uint8Array(roof), idx = new Uint32Array(G[n]); let e = 0, boxes = new Grow(Float32Array, 40000);
  // which walls stand on a larger street: a coarse grid of street points
  const grid = new Map(), cell = (x, y) => Math.floor(x / 12) * 4096 + Math.floor(y / 12); for (const c of o.net.chains) if (c.cls > 0 && c.cls < 4 && !c.up) for (let p = 1; p < c.x.length; p++) { const l = c.s[p] - c.s[p - 1], m = Math.ceil(l / 6); for (let j = 0; j < m; j++) { const t = j / m; grid.set(cell(c.x[p - 1] + (c.x[p] - c.x[p - 1]) * t, c.y[p - 1] + (c.y[p] - c.y[p - 1]) * t), c.cls); } }
  const onStreet = (x, y, nx, ny) => { for (let s = 5; s < 24; s += 6) if (grid.has(cell(x + nx * s, y + ny * s))) return true; return false; };
  // what stands under a viaduct (markets, car parks) stays under it
  const deck = new Map(), under = (x, y) => deck.get(cell(x, y)) || 0; for (const c of o.net.chains) if (c.up) for (let p = 0; p < c.x.length; p++) if (c.z[p] > 3) for (const s of [-1, 1]) { const q = Math.min(p + 1, c.x.length - 1), r = Math.max(p - 1, 0), l = Math.hypot(c.x[q] - c.x[r], c.y[q] - c.y[r]) || 1, w = (s * c.w[p]) / 4; const k = cell(c.x[p] + ((c.y[q] - c.y[r]) / l) * w, c.y[p] - ((c.x[q] - c.x[r]) / l) * w); deck.set(k, Math.min(deck.get(k) || 99, c.z[p])); }
  let t0 = performance.now(); for (let i = 0; i < n; i++) {
    if ((i & 63) === 0 && performance.now() - t0 > 7) { await pause(); t0 = performance.now(); }
    const a = F[i], b = F[i + 1]; let h = H[i]; { let mx = 0, my = 0; for (let p = a; p < b; p++) { mx += P[p * 2]; my += P[p * 2 + 1]; } mx /= (b - a) * 10; my /= (b - a) * 10; const z = under(mx, my); if (z && h > z * 10 - 25) h = Math.max(25, z * 10 - 28); } const k = K[i], q = Q[i], r = rand(q * 7919 + i), lo = k === 5 ? Math.max(B[i], h - 6) : B[i]; let long = 0, lx = 1, ly = 0, area = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let p = a; p < b; p++) {
      const j = p + 1 < b ? p + 1 : a, xa = P[p * 2], ya = P[p * 2 + 1], xb = P[j * 2], yb = P[j * 2 + 1], l = Math.hypot(xb - xa, yb - ya); area += xa * yb - xb * ya; if (l > long) { long = l; lx = (xb - xa) / l; ly = (yb - ya) / l; }
      const w = p * 8, nx = (yb - ya) / (l || 1), ny = -(xb - xa) / (l || 1); wi[w] = xa; wi[w + 1] = ya; wi[w + 2] = xb; wi[w + 3] = yb; wu[w + 4] = lo; wu[w + 5] = h; const c = p * 16; wb[c + 12] = k; wb[c + 13] = q;
      const f = l > 25 && onStreet((xa + xb) / 20, (ya + yb) / 20, nx, ny); wb[c + 14] = (f ? 1 : 0) | (k < 2 && !f && l > 70 && r() < 0.34 ? 2 : 0) | (k === 5 ? 4 : 0); wb[c + 15] = Math.floor(r() * 256);
      const v = p * 6; ri[v] = xa; ri[v + 1] = ya; ru[v + 2] = h; rb[p * 12 + 6] = k; rb[p * 12 + 7] = q; rb[p * 12 + 8] = d.roof ? d.roof[i] : 255; x0 = Math.min(x0, xa); x1 = Math.max(x1, xa); y0 = Math.min(y0, ya); y1 = Math.max(y1, ya);
    }
    for (let j = G[i]; j < G[i + 1]; j++) idx[e++] = T[j] + a; area /= 200;
    // ---- what stands on the roof. box: x y z yaw | sx sy sz kind | colour seed: kind 0 stair house, 1 tank, 2 shed of corrugated iron, 3 machine
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; if (k === 5 || area < 45 || Math.hypot(mx, my) > o.furn * 10 || h < 60) continue;
    const yaw = Math.atan2(ly, lx), z = h / 10, ok = (x, y, u, v) => { for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1]]) if (!inside(x + (lx * u * s - ly * v * t) * 10, y + (ly * u * s + lx * v * t) * 10, P, a, b)) return false; return true; };
    const spot = (u, v) => { for (let g = 0; g < 7; g++) { const w = G[i] + 3 * Math.floor((r() * (G[i + 1] - G[i])) / 3), A = r(), D = r() * (1 - A), x = P[(T[w] + a) * 2] * A + P[(T[w + 1] + a) * 2] * D + P[(T[w + 2] + a) * 2] * (1 - A - D), y = P[(T[w] + a) * 2 + 1] * A + P[(T[w + 1] + a) * 2 + 1] * D + P[(T[w + 2] + a) * 2 + 1] * (1 - A - D); if (ok(x, y, u, v)) return [x / 10, y / 10]; } return null; };
    const put = (s, zz, u, v, w, kind, col) => boxes.push(s[0], s[1], zz, yaw, u, v, w, kind, col, r()); const old = k < 2 || k === 4, H1 = z;
    if (old && z < 26 && r() < 0.62) { // a shed over part of the roof: the largest that fits around some point
      for (let g = 0; g < 5; g++) { const f = 0.5 - g * 0.07, u = Math.min(9, Math.max(2.2, (long / 10) * f * (0.6 + 0.5 * r()))), v = Math.min(5.5, Math.max(1.8, (area / (long / 10)) * f)), s = spot(u, v); if (s) { put(s, H1, u, v, 2.3 + r() * 0.7, 2, r()); break; } }
    }
    const cores = Math.min(4, 1 + Math.floor(area / 420)); for (let g = 0; g < cores; g++) { const u = 1.7 + r() * 0.8, v = 2.2 + r(), s = spot(u, v); if (s) { put(s, H1, u, v, 2.7 + r() * 0.8, 0, q / 255); if (old && r() < 0.6) put(s, H1 + 3.1, 0.85, 0.85, 1.7, 1, r()); } }
    if (old) { const m = Math.min(5, Math.floor(area / 70 + r() * 2)); for (let g = 0; g < m; g++) { const s = spot(1, 1); if (s) put(s, H1 + 0.5, 0.75 + 0.3 * r(), 0.8, 1.5 + r() * 0.6, 1, r()); } }
    else { const m = Math.min(10, Math.floor(area / 110)); for (let g = 0; g < m; g++) { const u = 0.9 + r() * 1.6, s = spot(u, 1.1); if (s) put(s, H1, u, 0.8 + 0.5 * r(), 1.1 + r(), 3, r()); } }
  }
  return { n, wall, edges: E, roof, idx, boxes: boxes.out };
}
/** plain blocks from 2.4 to 8 km, in units of 0.4 m: only so that the city does not end where the data ends */
export async function farHouses(count, taken, green, pause) {
  const r = rand(77), e = count * 4, wall = new ArrayBuffer(e * 16), wi = new Int16Array(wall), wu = new Uint16Array(wall), wb = new Uint8Array(wall), roof = new ArrayBuffer(e * 12), ri = new Int16Array(roof), ru = new Uint16Array(roof), rb = new Uint8Array(roof), idx = new Uint32Array(count * 6); let n = 0, t0 = performance.now();
  for (let g = 0; g < count * 4 && n < count; g++) {
    if ((g & 255) === 0 && performance.now() - t0 > 7) { await pause(); t0 = performance.now(); }
    const D = 1450 + 5600 * r() ** 0.8, a = r() * 6.2832, x = Math.cos(a) * D, y = Math.sin(a) * D; if (green(x, y) || taken(x, y)) continue;
    const dens = 1 - D / 9000, tall = r(), h = tall > 0.985 ? 60 + r() * 60 : tall > 0.86 ? 34 + r() * 22 : 11 + r() * 13, u = 6 + r() * 10, v = 5 + r() * 6, yaw = Math.round(r() * 1.3) * 1.5708 + (Math.sin(x / 900) + Math.sin(y / 1100)) * 0.12, c = Math.cos(yaw), s = Math.sin(yaw), q = Math.floor(r() * 256), k = h > 33 ? 2 : r() < 0.7 ? 1 : 0; if (r() > dens + 0.25) continue;
    const p = [[-u, -v], [u, -v], [u, v], [-u, v]].map(([m, w]) => [Math.round((x + m * c - w * s) * 2.5), Math.round((y + m * s + w * c) * 2.5)]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, z = n * 4 + i; wi[z * 8] = p[i][0]; wi[z * 8 + 1] = p[i][1]; wi[z * 8 + 2] = p[j][0]; wi[z * 8 + 3] = p[j][1]; wu[z * 8 + 4] = 0; wu[z * 8 + 5] = h * 10; wb[z * 16 + 12] = k; wb[z * 16 + 13] = q; wb[z * 16 + 15] = r() * 256; ri[z * 6] = p[i][0]; ri[z * 6 + 1] = p[i][1]; ru[z * 6 + 2] = h * 10; rb[z * 12 + 6] = k; rb[z * 12 + 7] = q; rb[z * 12 + 8] = 255; }
    const z = n * 4; idx.set([z, z + 1, z + 2, z, z + 2, z + 3], n * 6); n++;
  }
  return { edges: n * 4, wall, roof, idx: idx.subarray(0, n * 6) };
}

// ---------------------------------------------------------------- lamps and traffic
/** street lamps: x y z | colour 0 warm, 1 white, 2 sodium | yaw of the arm */
export function lamps(net, reach) {
  const v = new Grow(Float32Array, 30000), r = rand(9); for (const c of net.chains) {
    const step = c.cls === 0 ? 34 : c.cls < 4 ? 29 : 25; for (let s = 6 + r() * 12, k = 0; s < c.len - 4; s += step, k++) {
      let p = 0; while (c.s[p + 1] < s) p++; const t = (s - c.s[p]) / (c.s[p + 1] - c.s[p]), x = c.x[p] + (c.x[p + 1] - c.x[p]) * t, y = c.y[p] + (c.y[p + 1] - c.y[p]) * t; if (Math.hypot(x, y) > reach || (c.cls === 4 && Math.hypot(x, y) > 900)) continue;
      const dx = (c.x[p + 1] - c.x[p]) / (c.s[p + 1] - c.s[p]), dy = (c.y[p + 1] - c.y[p]) / (c.s[p + 1] - c.s[p]), w = c.w[p] / 2 + 0.7, z = c.up ? c.z[p] + (c.z[p + 1] - c.z[p]) * t : 0, both = c.cls < 4 && c.cls > 0 && !c.one && c.w[p] > 13;
      for (const e of both ? [1, -1] : [k % 2 && c.cls !== 0 ? -1 : 1]) v.push(x + dy * w * e, y - dx * w * e, z, c.cls === 0 ? 2 : c.cls < 4 ? (r() < 0.8 ? 0 : 1) : r() < 0.55 ? 1 : 2, Math.atan2(dx * e, -dy * e), c.cls === 4 ? 6 : 9);
    }
  } return v.out;
}
/** lines for the cars, one point every 6 m in a texture; cars: start in the texture, points, lane offset, speed | phase, seed, kind (0 car, 1 taxi, 2 bus, 3 van), way */
export function traffic(net, max) {
  const pts = new Grow(Float32Array, 40000), cars = new Grow(Float32Array, 24000), r = rand(41); const L = net.chains.filter((c) => c.cls < 4 && c.len > 70).sort((a, b) => Math.min(...a.x.map((x, i) => Math.hypot(x, a.y[i]))) - Math.min(...b.x.map((x, i) => Math.hypot(x, b.y[i]))));
  for (const c of L) {
    const n = Math.floor(c.len / 6), at = pts.n / 4; for (let i = 0, p = 0; i <= n; i++) { const s = Math.min((i * c.len) / n, c.len - 1e-3); while (c.s[p + 1] < s) p++; const t = (s - c.s[p]) / (c.s[p + 1] - c.s[p]); pts.push(c.x[p] + (c.x[p + 1] - c.x[p]) * t, c.y[p] + (c.y[p + 1] - c.y[p]) * t, c.up ? c.z[p] + (c.z[p + 1] - c.z[p]) * t : 0, c.w[p]); }
    const w = c.w[Math.floor(c.w.length / 2)], ln = Math.max(1, Math.round((w - 1) / (c.one ? 3.3 : 6.6))), lw = Math.min(3.5, (w - 0.8) / ln / (c.one ? 1 : 2));
    for (let l = 0; l < ln; l++) for (const way of c.one ? [1] : [1, -1]) {
      const off = c.one ? (l - (ln - 1) / 2) * lw : (l + 0.5) * lw + 0.2, v = (c.cls === 0 ? 17.5 : c.cls === 1 ? 11.5 : 9.5) * (1 - 0.09 * l * (c.one ? -1 : 1)) + r() * 0.8, gap = c.cls === 0 ? 46 : c.cls === 1 ? 30 : c.cls === 2 ? 38 : 60; let m = Math.floor(c.len / gap); if (!m) m = r() < 0.5 ? 1 : 0;
      for (let k = 0; k < m && cars.n < max * 8; k++) { if (r() < 0.2) continue; const q = r(), kind = q < 0.17 ? 1 : q < (c.cls === 0 ? 0.18 : 0.23) && w > 9 ? 2 : q < 0.33 ? 3 : 0; cars.push(at, n, off, (v * way) / c.len, (k + 0.6 * r()) / m, r(), kind, c.len); }
    }
  }
  return { pts: pts.out, cars: cars.out };
}
