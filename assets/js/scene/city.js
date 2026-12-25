// city.js: Taipei around the Everlight Building in real time, from 5 m to 260 km. Raw WebGL2, no library. Interface, tiers and traps: S/build/city/CITY.md
import { PROGRAMS } from "./city-glsl.js";
import { VS, F_NOISE, F_CITY } from "./glsl.js";
import { unpack, roads, ribbons, viaduct, landmark, Solid, houses, farHouses, lamps, traffic } from "./city-mesh.js";
const D = Math.PI / 180, R = 6371, LAT = 25.0419817, LON = 121.5381609;
export const LAB = { lat: LAT, lon: LON };
const TIERS = {
  phone: { dpr: 2, px: 1.3e6, houses: 3400, far: 2600, furn: 260, trees: [110, 500, 1800], clumps: [18, 6, 3], shadow: [1024, 1024], map: 1024, tex: 1024, aniso: 4, ribs: 1500, cars: 900, posts: 0, lamps: 1600 },
  laptop: { dpr: 1.5, px: 3.4e6, houses: 5000, far: 3500, furn: 550, trees: [260, 1500, 6000], clumps: [15, 7, 4], shadow: [2048, 1536], map: 2048, tex: 2048, aniso: 8, ribs: 1500, cars: 2000, posts: 350, lamps: 1600 },
  desktop: { dpr: 2, px: 8.4e6, houses: 1e9, far: 6000, furn: 900, trees: [300, 2600, 20000], clumps: [40, 13, 5], shadow: [2048, 2048], map: 2048, tex: 2048, aniso: 12, ribs: 2700, cars: 3500, posts: 500, lamps: 2400 },
};
function tierOf(name) {
  if (matchMedia("(pointer:coarse)").matches && !matchMedia("(any-pointer:fine)").matches) return Math.min(screen.width, screen.height) < 700 ? "phone" : "laptop";
  if (/adreno|mali|powervr|xclipse|videocore/i.test(name)) return "phone";
  if ((navigator.deviceMemory || 8) < 8 || /\bMX ?\d|GeForce (GT )?\d{3}M?\b|\bGT \d/i.test(name)) return "laptop";
  return /RTX|GTX|Quadro|Tesla|Radeon (RX|Pro|VII|R9)|\bArc\b.*\b[AB]\d{3}|Apple M\d+ (Pro|Max|Ultra)/i.test(name) ? "desktop" : "laptop";
}
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const lsm = (a, b, x) => sm(Math.log(a), Math.log(b), Math.log(Math.max(x, 1e-6)));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const pause = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((r) => setTimeout(r)));
const basis = (lat, lon) => { const a = lat * D, o = lon * D, s = Math.sin(a), c = Math.cos(a); return { E: [-Math.sin(o), Math.cos(o), 0], N: [-s * Math.cos(o), -s * Math.sin(o), c], U: [c * Math.cos(o), c * Math.sin(o), s] }; };
const L0 = basis(LAT, LON);

export async function createCity(canvas, opts = {}) {
  const base = new URL(opts.base || "../../city/", opts.base ? document.baseURI : import.meta.url), space = new URL(opts.space || "../../space/", opts.space ? document.baseURI : import.meta.url);
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: opts.antialias !== false, depth: true, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: !!opts.preserve });
  if (!gl) throw new Error("webgl2");
  const chip = (() => { try { const x = gl.getExtension("WEBGL_debug_renderer_info"); return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { return ""; } })();
  if (!opts.software && /swiftshader|llvmpipe|softpipe|basic render|software/i.test(chip)) throw new Error("slow");
  const tier = TIERS[opts.tier] ? opts.tier : tierOf(chip), T = TIERS[tier];
  const st = { cam: { lat: LAT, lon: LON, alt: 0.2, heading: 0, tilt: 45, roll: 0 }, fov: 38, sx: 0, sy: 0, day: 0, time: 0, exposure: 1.7, lights: 1, moonlight: 1, clouds: 1, mist: 0, lamps: 1, sun: { az: 222, el: 40 } };
  const stats = { tier, chip, got: 0, draws: 0, gpu: 0, scale: 1, load: {}, counts: {} };
  let W = 0, H = 0, cssW = 0, cssH = 0, dpr = 1, dirty = true, dead = false, live = false, sunKey = "", done, fail, scale = 1;
  const ready = new Promise((a, b) => { done = a; fail = b; }); ready.catch(() => {});

  // ---------------------------------------------------------------- camera: that of space.js, in double precision
  const v3 = () => [0, 0, 0], C = { E: v3(), N: v3(), U: v3(), F: v3(), X: v3(), Y: v3(), ro: R, tan: 1, asp: 1, km: 1, x: v3(), y: v3(), f: v3(), p: v3(), up: v3(), h: 200 };
  const loc = (a, o) => { const x = C.E[0] * a[0] + C.N[0] * a[1] + C.U[0] * a[2], y = C.E[1] * a[0] + C.N[1] * a[1] + C.U[1] * a[2], z = C.E[2] * a[0] + C.N[2] * a[1] + C.U[2] * a[2]; o[0] = x * L0.E[0] + y * L0.E[1] + z * L0.E[2]; o[1] = x * L0.N[0] + y * L0.N[1] + z * L0.N[2]; o[2] = x * L0.U[0] + y * L0.U[1] + z * L0.U[2]; }; // camera's own east-north-up -> frame of LAB
  const Z1 = [0, 0, 1];
  function camera() {
    const c = st.cam, la = c.lat * D, lo = c.lon * D, sl = Math.sin(la), cl = Math.cos(la), so = Math.sin(lo), co = Math.cos(lo);
    C.E[0] = -so; C.E[1] = co; C.E[2] = 0; C.N[0] = -sl * co; C.N[1] = -sl * so; C.N[2] = cl; C.U[0] = cl * co; C.U[1] = cl * so; C.U[2] = sl;
    C.km = Math.max(c.alt, 0.002); C.ro = R + C.km; C.h = C.km * 1000;
    const h = c.heading * D, t = c.tilt * D, r = (c.roll || 0) * D, sh = Math.sin(h), ch = Math.cos(h), s = Math.sin(t), k = Math.cos(t), cr = Math.cos(r), sr = Math.sin(r);
    C.F[0] = sh * s; C.F[1] = ch * s; C.F[2] = -k; const X0 = ch, X1 = -sh, Y0 = sh * k, Y1 = ch * k, Y2 = s;
    C.X[0] = X0 * cr + Y0 * sr; C.X[1] = X1 * cr + Y1 * sr; C.X[2] = Y2 * sr; C.Y[0] = Y0 * cr - X0 * sr; C.Y[1] = Y1 * cr - X1 * sr; C.Y[2] = Y2 * cr;
    loc(C.X, C.x); loc(C.Y, C.y); loc(C.F, C.f); loc(Z1, C.up); for (let i = 0; i < 3; i++) C.p[i] = C.up[i] * C.ro * 1000; C.p[2] -= R * 1000;
    C.tan = Math.tan((st.fov * D) / 2); C.asp = cssW / Math.max(cssH, 1);
  }
  function project(lat, lon, altKm = 0) {
    if (cssW < 1 || cssH < 1) return { x: 0, y: 0, visible: false, dist: 0 };
    camera(); const b = basis(lat, lon).U, r = R + altKm, l = [dot(b, C.E) * r, dot(b, C.N) * r, dot(b, C.U) * r - C.ro], dist = Math.hypot(l[0], l[1], l[2]), z = dot(l, C.F), q = (l[2] * C.ro) / dist, h2 = q * q - (C.ro * C.ro - R * R), t = h2 > 0 && q < 0 ? -q - Math.sqrt(h2) : Infinity;
    return { x: ((dot(l, C.X) / (z * C.tan * C.asp) + st.sx) * 0.5 + 0.5) * cssW, y: (0.5 - (dot(l, C.Y) / (z * C.tan) + st.sy) * 0.5) * cssH, visible: z > 0 && dist <= t + Math.max(5e-4, dist * 1e-4), dist };
  }

  // ---------------------------------------------------------------- small GL helpers
  const P = {}, texs = [], VA = {};
  const par = gl.getExtension("KHR_parallel_shader_compile"), anis = gl.getExtension("EXT_texture_filter_anisotropic"), timer = gl.getExtension("EXT_disjoint_timer_query_webgl2"); gl.getExtension("EXT_color_buffer_float"); gl.getExtension("EXT_color_buffer_half_float");
  function start(name, [vs, fs], attr) { const p = gl.createProgram(), s = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, x]) => { const o = gl.createShader(t); gl.shaderSource(o, x); gl.compileShader(o); gl.attachShader(p, o); return o; }); (attr || ["a0", "a1", "a2", "a3", "a4", "p", "n"]).forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); P[name] = { p, s, u: {} }; }
  async function linked(name) {
    const o = P[name]; if (par) while (!gl.isContextLost() && !gl.getProgramParameter(o.p, par.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 8)); else await pause(); if (gl.isContextLost() || dead) throw new Error("lost");
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error("shader " + name + ": " + o.s.map((s) => gl.getShaderInfoLog(s)).join("\n") + gl.getProgramInfoLog(o.p));
    o.s.forEach((s) => gl.deleteShader(s)); const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS), b = gl.getUniformBlockIndex(o.p, "U"); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(o.p, b, 0);
    gl.useProgram(o.p); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(o.p, i), k = a.name.replace("[0]", ""), l = gl.getUniformLocation(o.p, a.name); if (!l) continue; o.u[k] = l; if (k in UNIT) gl.uniform1i(l, UNIT[k]); }
  }
  // every texture has its own fixed unit, so that nothing is bound during a frame
  const UNIT = { uNear: 0, uTp: 1, uNo: 2, uTw: 3, uEa: 4, uWa: 5, uLt: 6, uLw: 7, uLe: 8, uCity: 9, uNoise: 10, uTop: 11, uS0: 12, uS1: 13, uLeaf: 14, uPath: 15, uA: 14, uLn: 16 };
  function tex(unit, w, h, fmt, o = {}) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, o.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, fmt, w, h); const near = o.near ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : near); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near); const wr = o.wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
    if (o.aniso && anis) gl.texParameterf(gl.TEXTURE_2D, anis.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(o.aniso, gl.getParameter(anis.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); if (o.cmp) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
    texs.push(t); return t;
  }
  const buffer = (data, target = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };
  // what _includes/scripts.html has asked for already is taken from there, once
  const get = async (u) => { const name = u.pathname.split("/").pop(); let first = globalThis.cityFiles?.get(name); globalThis.cityFiles?.delete(name); const go = () => { const r = first || fetch(u); first = null; return r.then((r) => { if (!r.ok) throw new Error(u.pathname + " " + r.status); return r; }); }; try { return await go(); } catch { await new Promise((r) => setTimeout(r, 800)); return go(); } };
  const have = [0, 0, 0, 0, 0], pal = new Float32Array(96); let gain = 1;
  async function picture(unit, url, srgb, slot, max = T.tex) { // a missing picture is only a coarser ground
    try {
      const b = await (await get(url)).blob(); let m = await createImageBitmap(b, { colorSpaceConversion: "none", premultiplyAlpha: "none" }); if (m.width > max) { const s = m; m = await createImageBitmap(s, { resizeWidth: max, resizeHeight: Math.round((s.height * max) / s.width), resizeQuality: "high", colorSpaceConversion: "none", premultiplyAlpha: "none" }); s.close(); }
      await pause(); if (dead) return; const n = Math.ceil((m.width * m.height) / 1.1e6); tex(unit, m.width, m.height, srgb ? gl.SRGB8_ALPHA8 : gl.R8, { mips: true, aniso: T.aniso }); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      const t = gl.getParameter(gl.TEXTURE_BINDING_2D); for (let i = 0; i < n; i++) { const y0 = Math.round((m.height * i) / n), y1 = Math.round((m.height * (i + 1)) / n); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, m.width, y1 - y0, srgb ? gl.RGBA : gl.RED, gl.UNSIGNED_BYTE, m); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); await pause(); if (dead) return; }
      gl.activeTexture(gl.TEXTURE0 + unit); gl.generateMipmap(gl.TEXTURE_2D); m.close(); if (slot >= 0) have[slot] = 1; return true;
    } catch (e) { if (dead) return; console.warn("city:", e.message); tex(unit, 1, 1, srgb ? gl.SRGB8_ALPHA8 : gl.R8); }
  }

  // ---------------------------------------------------------------- the numbers that change with every picture, in one buffer
  const U = new Float32Array(96), ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferData(gl.UNIFORM_BUFFER, U.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo);
  const send = () => { gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, U); };
  const put = (i, a, b, c, d) => { U[i] = a; U[i + 1] = b; U[i + 2] = c; U[i + 3] = d; };
  const S0 = new Float32Array(16), S1 = new Float32Array(16), sun = v3();
  function shadowMatrix(m, cx, cy, r, zr) { const s = sun, l = Math.hypot(s[0], s[1]) || 1, a = [-s[1] / l, s[0] / l, 0], b = [s[1] * a[2] - s[2] * a[1], s[2] * a[0] - s[0] * a[2], s[0] * a[1] - s[1] * a[0]], k = 0.5 / r, q = 0.5 / zr, z0 = 20; for (let i = 0; i < 3; i++) { m[i * 4] = a[i] * k; m[i * 4 + 1] = b[i] * k; m[i * 4 + 2] = -s[i] * q; m[i * 4 + 3] = 0; } m[12] = 0.5 - (a[0] * cx + a[1] * cy) * k; m[13] = 0.5 - (b[0] * cx + b[1] * cy + b[2] * z0) * k; m[14] = 0.5 + (s[0] * cx + s[1] * cy + s[2] * z0) * q; m[15] = 1; }
  function fill() {
    camera(); const n = C.h < 700 ? clamp(C.h * 0.04, 0.6, 12) : (C.h - 560) * 0.4, a = 1 / (C.tan * C.asp), b = 1 / C.tan, { x, y, f } = C;
    for (let i = 0; i < 3; i++) { U[i * 4] = x[i] * a + st.sx * f[i]; U[i * 4 + 1] = y[i] * b + st.sy * f[i]; U[i * 4 + 2] = f[i]; U[i * 4 + 3] = f[i]; } U[12] = U[13] = U[15] = 0; U[14] = -2 * n;
    const km = C.km, up = 1 - sm(8, 90, km), d = st.day; put(16, C.p[0], C.p[1], C.p[2], C.h);
    put(20, x[0], x[1], x[2], mix(1.3e-4, tier === "phone" ? 1.9e-4 + 1.3e-4 * (1 - sm(0.15, 0.6, km)) : 1.9e-4, d) * up); put(24, y[0], y[1], y[2], 1.15e-5 * up * mix(0.6, 1 + st.mist * lsm(1.2, 4, km) * (1 - lsm(9, 26, km)), d)); put(28, -f[0], -f[1], -f[2], st.lights);
    put(32, (2 * C.tan * C.asp) / W, (2 * C.tan) / H, (W * (1 + st.sx)) / 2, (H * (1 + st.sy)) / 2); put(36, C.up[0], C.up[1], C.up[2], C.ro); put(40, sun[0], sun[1], sun[2], d);
    put(44, st.time, (2 * C.tan) / H, lsm(20, 140, km), lsm(3, 120, km) * d); put(48, 1 - lsm(4.5, 10, km), 1 - lsm(2.6, 5, km), 1 - lsm(2.4, 6, km), 1 - lsm(2.5, 6, km));
    put(52, st.exposure, st.lights, st.moonlight, st.lamps); put(56, km * (C.ro + R), st.clouds, km, 1 / MAP); U.set(S0, 60); U.set(S1, 76); send();
  }
  const MAP = 2900;

  // ---------------------------------------------------------------- loading
  const cnt = {};
  function vao(name, parts, index) { const v = gl.createVertexArray(); gl.bindVertexArray(v); for (const [buf, list, stride, div] of parts) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (const [i, n, type, off, int] of list) { gl.enableVertexAttribArray(i); if (int) gl.vertexAttribIPointer(i, n, type, stride, off); else gl.vertexAttribPointer(i, n, type, false, stride, off); gl.vertexAttribDivisor(i, div || 0); } } if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bindVertexArray(null); VA[name] = v; }
  const wallList = [[0, 4, gl.SHORT, 0, 1], [1, 2, gl.UNSIGNED_SHORT, 8, 1], [2, 4, gl.UNSIGNED_BYTE, 12, 1]], roofList = [[0, 2, gl.SHORT, 0, 1], [1, 1, gl.UNSIGNED_SHORT, 4, 1], [2, 3, gl.UNSIGNED_BYTE, 6, 1]];
  function boxMesh() { const v = [], q = (a, b, c, d, f) => { for (const p of [a, b, c, a, c, d]) v.push(...p, f); }; q([-1, -1, 0], [1, -1, 0], [1, -1, 1], [-1, -1, 1], 0); q([1, -1, 0], [1, 1, 0], [1, 1, 1], [1, -1, 1], 1); q([1, 1, 0], [-1, 1, 0], [-1, 1, 1], [1, 1, 1], 2); q([-1, 1, 0], [-1, -1, 0], [-1, -1, 1], [-1, 1, 1], 3); q([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], 4); return new Float32Array(v); }
  function tankMesh() { const v = [], n = 12, p = (i, z, f) => [Math.cos((i * 2 * Math.PI) / n), Math.sin((i * 2 * Math.PI) / n), z, f]; for (let i = 0; i < n; i++) { v.push(...p(i, 0, 5), ...p(i + 1, 0, 5), ...p(i + 1, 1, 5), ...p(i, 0, 5), ...p(i + 1, 1, 5), ...p(i, 1, 5), 0, 0, 1, 4, ...p(i, 1, 4), ...p(i + 1, 1, 4)); } return new Float32Array(v); }
  function carMesh() {
    const v = [], face = (a, b, c, d, f) => { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(...n) || 1; for (const p of [a, b, c, a, c, d]) v.push(...p, f, n[0] / l, n[1] / l, n[2] / l); };
    const hull = (r, f) => { for (let i = 0; i + 1 < r.length; i++) for (let k = 0; k < 4; k++) { const p = (q, j) => [q[j === 0 || j === 3 ? 0 : 1], (j < 2 ? -1 : 1) * q[2], q[3]]; face(p(r[i], k), p(r[i], (k + 1) % 4), p(r[i + 1], (k + 1) % 4), p(r[i + 1], k), f); } const t = r[r.length - 1]; face([t[0], -t[2], t[3]], [t[1], -t[2], t[3]], [t[1], t[2], t[3]], [t[0], t[2], t[3]], f); };
    hull([[-0.94, 0.94, 0.9, 0.06], [-1, 1, 1, 0.14], [-1, 1, 1, 0.42], [-0.97, 0.93, 0.95, 0.58]], 0); hull([[-0.74, 0.44, 0.88, 0.58], [-0.52, 0.16, 0.74, 1]], 1); return new Float32Array(v);
  }
  function leafPicture() { // one clump of leaves, drawn: alpha = leaf, red = its shade
    const n = 256, c = new OffscreenCanvas(n, n), x = c.getContext("2d", { willReadFrequently: true }); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 1500; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.45 * n * (0.72 + 0.28 * Math.sin(a * 5 + 1) * Math.sin(a * 3)), l = 3.2 + 5 * r(), g = Math.round(70 + (185 * i) / 1500 * (0.6 + 0.4 * r())); x.save(); x.translate(n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d); x.rotate(r() * 6.283); x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); x.ellipse(0, 0, l, l * 0.42, 0, 0, 6.283); x.fill(); x.restore(); }
    tex(14, n, n, gl.RGBA8, { mips: true, aniso: 2 }); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, x.getImageData(0, 0, n, n)); gl.generateMipmap(gl.TEXTURE_2D);
  }
  let greenPixels = null; async function groundColours() { try { const m = await createImageBitmap(await (await get(new URL("taipei.avif", base))).blob(), { resizeWidth: 256, resizeHeight: 256 }), c = new OffscreenCanvas(256, 256), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(m, 0, 0); greenPixels = x.getImageData(0, 0, 256, 256).data; } catch { /* then houses stand everywhere */ } }
  const isGreen = (x, y) => { if (!greenPixels) return true; const i = (Math.min(255, Math.max(0, Math.floor((0.5 - y / 20480) * 256))) * 256 + Math.min(255, Math.max(0, Math.floor((x / 20480 + 0.5) * 256)))) * 4, r = greenPixels[i], g = greenPixels[i + 1], b = greenPixels[i + 2]; return g > r * 1.06 || r + g + b < 175 || b > r * 1.12; };

  const everU = { mat: new Float32Array(96), glow: new Float32Array(96), floor: [4.5, 4.32, 4.5] };
  async function load() {
    const t0 = performance.now(), mark = (k) => { stats.load[k] = Math.round(performance.now() - t0); }, consts = { lon: (LON * D).toFixed(9), lat: (LAT * D).toFixed(9), sin: Math.sin(LAT * D).toFixed(9), cos: Math.cos(LAT * D).toFixed(9), E: `vec3(${L0.E.map((v) => v.toFixed(8))})`, N: `vec3(${L0.N.map((v) => v.toFixed(8))})`, U: `vec3(${L0.U.map((v) => v.toFixed(8))})` };
    const src = PROGRAMS(consts); for (const k in src) { start(k, src[k]); if (!par) await pause(); } start("noise", [VS, F_NOISE], ["p"]); start("town", [VS, F_CITY.replace("vec2(SIZE)", "vec2(1024.)")], ["p"]); mark("compile sent");
    const got = [0, 0], bytes = async (r, n) => { const size = +r.headers.get("content-length"), rd = size && r.body?.getReader(), part = []; if (rd) for (;;) { const { done: end, value } = await rd.read(); if (end) break; part.push(value); got[n] += value.length / size; stats.got = Math.min(1, (got[0] + got[1]) / 2); } got[n] = 1; stats.got = Math.min(1, (got[0] + got[1]) / 2);
      const b = rd ? await new Blob(part).arrayBuffer() : await r.arrayBuffer(), h = new Uint8Array(b, 0, 2); return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : b; }; // the files may be stored gzipped under the same name
    const cityData = get(new URL("city.bin", base)).then((r) => bytes(r, 0)), ever = get(new URL(tier === "phone" ? "everlight-p.bin" : "everlight.bin", base)).then((r) => bytes(r, 1)).catch((e) => { console.warn("city:", e.message); return null; });
    const small = tier === "phone" ? "_1k" : "_2k", pics = Promise.all([picture(0, new URL("near.webp", base), true, 0), picture(1, new URL("taipei.avif", base), true, 1), picture(2, new URL("north.avif", base), true, 2, T.tex), picture(6, new URL("taipei_lights.webp", base), false, 3, 2048), picture(16, new URL("north_lights.avif", base), false, 4), picture(3, new URL(`tw_day${small}.avif`, space), true, -1), picture(7, new URL(`tw_lights${small}.avif`, space), false, -1), picture(5, new URL("tw_water_1k.avif", space), false, -1), picture(4, new URL("ea_day_2k.avif", space), true, -1, 1024), picture(8, new URL("ea_lights_2k.avif", space), false, -1, 1024), groundColours()]);
    const tri = buffer(new Float32Array([-1, -1, 3, -1, -1, 3])); vao("tri", [[tri, [[0, 2, gl.FLOAT, 0]], 8]]); VA.none = gl.createVertexArray();
    const d = unpack(await cityData); mark("data"); (d.meta.roofs || []).slice(0, 32).forEach((c, i) => pal.set(c, i * 3)); if (!d.meta.roofs) d.roof = null; gain = d.meta.taipei_lights?.gain || 1; await pause(); const net = roads(d); await pause();
    const h = await houses(d, { max: T.houses, furn: T.furn, net }, pause); mark("houses"); await pause();
    let L = lamps(net, T.lamps); const rb = ribbons(net, T.ribs); await pause(); const S = new Solid(); stats.counts.piers = viaduct(net, S, 2600); landmark(S); await pause(); const cars = traffic(net, T.cars); await pause();
    // ---- to the chip
    let bx = h.boxes; if (T.posts) { const add = []; for (let i = 0; i < L.length; i += 6) { if (Math.hypot(L[i], L[i + 1]) > T.posts) continue; const x = L[i], y = L[i + 1], z = L[i + 2], a = L[i + 4], t = L[i + 5]; add.push(x, y, z, a, 0.07, 0.07, t, 4, 0, 0, x - Math.cos(a) * -0.9, y + Math.sin(a) * 0.9, z + t, a, 0.95, 0.06, 0.12, 4, 0, 0); } const n = new Float32Array(bx.length + add.length); n.set(bx); n.set(add, bx.length); bx = n; }
    vao("wall", [[buffer(h.wall), wallList, 16, 1]]); cnt.wall = h.edges; vao("roof", [[buffer(h.roof), roofList, 12]], buffer(h.idx, gl.ELEMENT_ARRAY_BUFFER)); cnt.roof = h.idx.length; await pause();
    { const m = bx.length / 10, a = [], b = []; for (let i = 0; i < m; i++) (bx[i * 10 + 7] === 1 ? b : a).push(i); const pick = (l) => { const o = new Float32Array(l.length * 10); l.forEach((i, j) => o.set(bx.subarray(i * 10, i * 10 + 10), j * 10)); return buffer(o); }, il = [[0, 4, gl.FLOAT, 0], [1, 4, gl.FLOAT, 16], [2, 2, gl.FLOAT, 32]]; vao("box", [[buffer(boxMesh()), [[5, 4, gl.FLOAT, 0]], 16], [pick(a), il, 40, 1]]); cnt.box = a.length; const c = tankMesh(); vao("tank", [[buffer(c), [[5, 4, gl.FLOAT, 0]], 16], [pick(b), il, 40, 1]]); cnt.tank = b.length; cnt.tankV = c.length / 4; }
    vao("solid", [[buffer(S.v.out), [[0, 3, gl.FLOAT, 0], [1, 3, gl.FLOAT, 12], [2, 3, gl.FLOAT, 24]], 36]], buffer(S.i.out, gl.ELEMENT_ARRAY_BUFFER)); cnt.solid = S.i.n;
    vao("rib", [[buffer(rb.v), [[0, 2, gl.FLOAT, 0], [1, 4, gl.FLOAT, 8], [2, 4, gl.FLOAT, 24]], 40]], buffer(rb.id, gl.ELEMENT_ARRAY_BUFFER)); cnt.rib = rb.id.length; await pause();
    const cb = buffer(cars.cars), cl = [[0, 4, gl.FLOAT, 0], [1, 4, gl.FLOAT, 16]]; vao("car", [[buffer(carMesh()), [[5, 4, gl.FLOAT, 0], [6, 3, gl.FLOAT, 16]], 28], [cb, cl, 32, 1]]); vao("carI", [[cb, cl, 32, 1]]); cnt.car = cars.cars.length / 8; cnt.carV = carMesh().length / 7;
    { const rows = Math.ceil(cars.pts.length / 4096), a = new Float32Array(rows * 4096); a.set(cars.pts); tex(15, 1024, rows, gl.RGBA32F, { near: true }); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, rows, gl.RGBA, gl.FLOAT, a); }
    const eb = await ever, e = eb ? unpack(eb) : null, more = e?.meta.trees || []; const tr = new Int16Array((d.tree?.length || 0) + more.length * 3); if (d.tree) tr.set(d.tree); more.forEach((q, i) => tr.set(q.slice(0, 3).map((v) => v * 10), tr.length - (i + 1) * 3)); const tn = Math.min(tr.length / 3, T.trees[2]), far2 = (i) => tr[i * 3] ** 2 + tr[i * 3 + 1] ** 2; const all = Array.from({ length: tr.length / 3 }, (_, i) => i).sort((a, b) => far2(a) - far2(b)), tb = new Int16Array(tn * 4); for (let i = 0; i < tn; i++) for (let j = 0; j < 3; j++) tb[i * 4 + j] = tr[all[i] * 3 + j];
    cnt.tree = tn; cnt.treeB = buffer(tb); vao("tree", [[cnt.treeB, [[0, 3, gl.SHORT, 0]], 8, 1]]); leafPicture(); await pause();
    { // lamps, shop fronts and red lights
      const COL = [[1, 0.72, 0.42], [0.88, 0.94, 1], [1, 0.60, 0.26]], g = [], p = []; for (let i = 0; i < L.length; i += 6) { const c = COL[L[i + 3]], x = L[i], y = L[i + 1], z = L[i + 2], a = L[i + 4], t = L[i + 5], hx = x + Math.cos(a) * 1.7, hy = y + Math.sin(a) * 1.7; g.push(hx, hy, z + t, t > 8 ? 0.34 : 0.24, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5, 0); const f = t > 8 ? 0.42 : 0.28; p.push(hx, hy, 0, t > 8 ? 32 : 25, c[0] * f, c[1] * f, c[2] * f, 0); }
      // flood lights of the sports grounds beside the building, a few lamps on the campus
      for (const [x, y, rr, f, k] of [[-108, 137, 25, 0.62, 1], [-84, 137, 25, 0.62, 1], [-58, 137, 25, 0.62, 1], [-34, 137, 25, 0.55, 1], [0, 122, 24, 0.5, 1], [-82, 78, 34, 0.34, 1], [-55, 34, 34, 0.34, 1], [-68, 56, 30, 0.22, 1], [-28, 88, 30, 0.2, 0], [-24, 60, 30, 0.2, 0], [-22, 32, 28, 0.2, 0], [24, 56, 30, 0.18, 0], [6, 84, 32, 0.18, 0], [-10, -26, 16, 0.4, 0], [16, -26, 16, 0.4, 0]]) { const c = COL[k]; p.push(x, y, 0, rr, c[0] * f, c[1] * f, c[2] * f, 0); if (k === 0) g.push(x, y, 4.2, 0.2, c[0] * 1.3, c[1] * 1.3, c[2] * 1.3, 0); } for (const [x, y] of [[-113, 157], [-78.7, 157.6], [-40.8, 154], [-112.5, 116], [-59, 117.4], [-19, 119], [-99, 98], [-62, 0], [-42, 60], [18.4, 138]]) g.push(x, y, 11.5, 0.4, 1.6, 1.75, 1.8, 0);
      for (const q of e?.meta.lamps || []) g.push(q[0], q[1], q[2], 0.16, 1.2, 0.95, 0.62, 0);
      const wi = new Int16Array(h.wall), wb = new Uint8Array(h.wall); for (let i = 0; i < h.edges; i++) if (wb[i * 16 + 14] & 1) { const xa = wi[i * 8] / 10, ya = wi[i * 8 + 1] / 10, xb = wi[i * 8 + 2] / 10, yb = wi[i * 8 + 3] / 10, l = Math.hypot(xb - xa, yb - ya), nx = (yb - ya) / l, ny = -(xb - xa) / l, m = Math.max(1, Math.round(l / 7)); for (let j = 0; j < m; j++) { const t = (j + 0.5) / m, q = ((i * 37 + j * 91) % 17) / 17, k = 0.16 + 0.24 * q; p.push(xa + (xb - xa) * t + nx * 2.5, ya + (yb - ya) * t + ny * 2.5, 0, 9, k, k * (0.72 + 0.2 * q), k * (0.45 + 0.45 * q), 0); } }
      for (let i = 0; i < h.n; i++) if (d.height[i] > 550) { const a = d.first[i], b = d.first[i + 1], m = a + Math.floor((b - a) / 2); for (const q of [a, m]) g.push(d.ring[q * 2] / 10, d.ring[q * 2 + 1] / 10, d.height[i] / 10 + 2.2, 0.35, 1.3, 0.09, 0.05, 0.6 + (i % 7) / 9); } g.push(2656, -923, 509, 0.8, 1.6, 0.12, 0.06, 1);
      vao("glow", [[buffer(new Float32Array(g)), [[0, 4, gl.FLOAT, 0], [1, 4, gl.FLOAT, 16]], 32]]); cnt.glow = g.length / 8; vao("pool", [[buffer(new Float32Array(p)), [[0, 4, gl.FLOAT, 0], [1, 4, gl.FLOAT, 16]], 32, 1]]); cnt.pool = p.length / 8;
    }
    if (e) { vao("ever", [[buffer(e.pos), [[0, 3, gl.SHORT, 0, 1]], 6], [buffer(e.nrm), [[1, 4, gl.BYTE, 0]], 4], [buffer(e.uv), [[2, 2, gl.SHORT, 0, 1]], 4], [buffer(e.mat), [[3, 1, gl.UNSIGNED_BYTE, 0, 1]], 1], [buffer(new Float32Array(e.ao).map((v) => v / 255)), [[4, 1, gl.FLOAT, 0]], 4]], buffer(e.idx, gl.ELEMENT_ARRAY_BUFFER)); cnt.ever = e.idx.length; cnt.everT = e.idx instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
      (e.meta.materials || []).slice(0, 24).forEach((m, i) => { everU.mat.set([...m.color, m.rough ?? 0.8], i * 4); everU.glow.set([...(m.glow || [0, 0, 0]), (m.windows ? 1 : 0) + Math.min(m.metal || 0, 1) * 0.98], i * 4); }); const f = e.meta.floors; if (f && f.first > 0 && f.height > 0) everU.floor = [f.first, f.height, f.room || 4.5]; }
    mark("meshes"); await pics; mark("pictures"); await pause();
    { // houses beyond the data. Taken: where the data has its own larger ones
      const seen = new Set(); for (let i = 0; i < h.n; i++) { const a = d.first[i]; seen.add(Math.floor(d.ring[a * 2] / 450) * 1000 + Math.floor(d.ring[a * 2 + 1] / 450)); } const f = await farHouses(T.far, (x, y) => (Math.hypot(x, y) < 2400 && seen.has(Math.floor(x / 45) * 1000 + Math.floor(y / 45))), isGreen, pause); vao("wallF", [[buffer(f.wall), wallList, 16, 1]]); vao("roofF", [[buffer(f.roof), roofList, 12]], buffer(f.idx, gl.ELEMENT_ARRAY_BUFFER)); cnt.wallF = f.edges; cnt.roofF = f.idx.length;
    }
    greenPixels = null; for (const k in P) await linked(k); mark("shaders"); bake(); sunKey = ""; Object.assign(stats.counts, { houses: h.n, edges: h.edges, far: cnt.wallF / 4, boxes: cnt.box, trees: tn, lamps: cnt.glow, cars: cnt.car, pools: cnt.pool, ever: (cnt.ever || 0) / 3 });
    live = true; dirty = true; if (W > 1) { render(true); gl.finish(); } mark("ready"); done(api); canvas.dispatchEvent(new CustomEvent("city:ready"));
  }
  const use = (k) => { gl.useProgram(P[k].p); return P[k].u; };
  function bake() { // noise, town pattern, map of built-up ground and lamp light
    const fb = gl.createFramebuffer(), to = (t, w, h = w) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, w, h); };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.bindVertexArray(VA.tri);
    // the picture being drawn must not be bound for reading: its unit is taken by an empty one meanwhile
    let t = tex(10, 512, 512, gl.RGBA8, { mips: true, wrap: true }); gl.bindTexture(gl.TEXTURE_2D, null); to(t, 512); use("noise"); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D);
    t = tex(9, 1024, 1024, gl.RGBA8, { mips: true, wrap: true }); gl.bindTexture(gl.TEXTURE_2D, null); to(t, 1024); use("town"); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D);
    const n = T.map, half = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"), a = gl.createTexture(), leaf = gl.TEXTURE14; gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, a); gl.texStorage2D(gl.TEXTURE_2D, 1, half ? gl.RGBA16F : gl.RGBA8, n, n); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.bindTexture(gl.TEXTURE_2D, null);
    to(a, n); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); let u = use("occ"); gl.uniform1f(u.uQ, 0.1); gl.uniform1f(u.uMapS, 1 / MAP); gl.bindVertexArray(VA.roof); gl.drawElements(gl.TRIANGLES, cnt.roof, gl.UNSIGNED_INT, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); u = use("pool"); gl.uniform2f(u.uMap, 1 / MAP, 1); gl.bindVertexArray(VA.pool); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, cnt.pool); gl.disable(gl.BLEND);
    t = tex(11, n, n, gl.RGBA8, { mips: true }); gl.bindTexture(gl.TEXTURE_2D, null); to(t, n); u = use("sqrt_"); gl.uniform1i(u.uA, 11); gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, a); gl.bindVertexArray(VA.none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D);
    gl.deleteTexture(a); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
    shadowTex = [0, 1].map((i) => { const s = T.shadow[i]; return tex(12 + i, s, s, gl.DEPTH_COMPONENT24, { cmp: true }); }); shadowFb = shadowTex.map((x) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, x, 0); gl.drawBuffers([gl.NONE]); return f; }); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  let shadowTex = null, shadowFb = null;
  // the sun does not move during the flight: both shadow maps are drawn once
  function shadows() {
    const k = st.sun.az + "," + st.sun.el; if (k === sunKey || st.day <= 0) return; sunKey = k; const c = Math.cos(st.sun.el * D); sun[0] = Math.sin(st.sun.az * D) * c; sun[1] = Math.cos(st.sun.az * D) * c; sun[2] = Math.sin(st.sun.el * D);
    shadowMatrix(S0, -10, 0, 200, 420); shadowMatrix(S1, 0, 0, 1500, 1800); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.CULL_FACE);
    [S0, S1].forEach((m, i) => {
      gl.activeTexture(gl.TEXTURE12 + i); gl.bindTexture(gl.TEXTURE_2D, null); U.fill(0); for (let j = 0; j < 4; j++) { U[j * 4] = m[j * 4] * 2; U[j * 4 + 1] = m[j * 4 + 1] * 2; U[j * 4 + 2] = m[j * 4 + 2] * 2; U[j * 4 + 3] = 0; } U[12] -= 1; U[13] -= 1; U[14] -= 1; U[15] = 1; send(); // C stays 0: points are used as they are
      gl.polygonOffset(i ? 1.6 : 1.4, i ? 3 : 3); gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFb[i]); gl.viewport(0, 0, T.shadow[i], T.shadow[i]); gl.clear(gl.DEPTH_BUFFER_BIT); solids("D", i === 0);
      const u = use("treeD"), n = Math.min(cnt.tree, i ? cnt.tree : T.trees[1]); gl.uniformMatrix3fv(u.uFace, false, new Float32Array([m[0] / (0.5 / (i ? 1500 : 200)), m[4] / (0.5 / (i ? 1500 : 200)), 0, m[1] / (0.5 / (i ? 1500 : 200)), m[5] / (0.5 / (i ? 1500 : 200)), m[9] / (0.5 / (i ? 1500 : 200)), 0, 0, 1])); trees(u, 0, n, i ? 5 : T.clumps[0]);
      gl.activeTexture(gl.TEXTURE12 + i); gl.bindTexture(gl.TEXTURE_2D, shadowTex[i]);
    });
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  const trees = (u, from, n, k) => { if (n <= 0) return; gl.uniform2f(u.uN, k, 1 / k); gl.bindVertexArray(VA.tree); gl.bindBuffer(gl.ARRAY_BUFFER, cnt.treeB); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 8, from * 8); gl.drawArraysInstanced(gl.TRIANGLES, 0, (k + 1) * 6, n); };
  function solids(x, near = true) {
    let u; if (cnt.ever) { u = use("ever" + x); if (!x) { gl.uniform4fv(u.uMa, everU.mat); gl.uniform4fv(u.uMg, everU.glow); gl.uniform3f(u.uFl, everU.floor[0], everU.floor[1], everU.floor[2]); } gl.bindVertexArray(VA.ever); gl.drawElements(gl.TRIANGLES, cnt.ever, cnt.everT, 0); }
    if (near) { use("box" + x); gl.bindVertexArray(VA.box); gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, cnt.box); gl.bindVertexArray(VA.tank); gl.drawArraysInstanced(gl.TRIANGLES, 0, cnt.tankV, cnt.tank); }
    u = use("roof" + x); if (!x) gl.uniform3fv(u.uPal, pal); gl.uniform1f(u.uQ, 0.1); gl.bindVertexArray(VA.roof); gl.drawElements(gl.TRIANGLES, cnt.roof, gl.UNSIGNED_INT, 0); if (!x) { gl.uniform1f(u.uQ, 0.4); gl.bindVertexArray(VA.roofF); gl.drawElements(gl.TRIANGLES, cnt.roofF, gl.UNSIGNED_INT, 0); }
    u = use("wall" + x); gl.uniform1f(u.uQ, 0.1); gl.bindVertexArray(VA.wall); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, cnt.wall); if (!x) { gl.uniform1f(u.uQ, 0.4); gl.bindVertexArray(VA.wallF); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, cnt.wallF); }
    use("solid" + x); gl.bindVertexArray(VA.solid); gl.drawElements(gl.TRIANGLES, cnt.solid, gl.UNSIGNED_INT, 0);
  }

  // ---------------------------------------------------------------- one picture
  const m9 = new Float32Array(9), queries = []; let q0 = null;
  function groundPass() { const u = use("ground"); gl.uniform4f(u.uHave, have[0], have[1], have[2], have[3]); gl.uniform2f(u.uHave2, have[4], gain); gl.depthMask(false); gl.bindVertexArray(VA.none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true); }
  function render(force) {
    if (!live || dead || gl.isContextLost()) return false; if (!dirty && !force) return false; if (cssW < 1) return false; size(); dirty = false;
    if (st.day > 0) shadows(); fill(); poll();
    let q = null; if (timer && queries.length < 6) { q = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); }
    const h = C.h, km = C.km, fh = U[48], ft = U[49], fr = U[50], fc = U[51], first = fh < 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.clear(gl.DEPTH_BUFFER_BIT);
    if (first) groundPass(); // the houses fade into the map: then the map comes first
    if (fh > 0) { if (first) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } solids("", h < 6000);
      if (fc > 0 && h < 2600) { const u = use("car"); gl.bindVertexArray(VA.car); gl.drawArraysInstanced(gl.TRIANGLES, 0, cnt.carV, cnt.car); } gl.disable(gl.BLEND);
      if (ft > 0 && cnt.tree) { const u = use("tree"); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); for (let i = 0; i < 3; i++) { m9[i] = C.x[i]; m9[i + 3] = C.y[i]; m9[i + 6] = 0; } gl.uniformMatrix3fv(u.uFace, false, m9); const [a, b] = T.trees, [p, r, s] = T.clumps, n = cnt.tree, e = h < 380 ? 0 : h < 1100 ? 1 : 2; trees(u, 0, Math.min(a, n), e === 0 ? p : e === 1 ? r : s); trees(u, a, Math.min(b, n) - a, e < 2 ? r : s); trees(u, b, n - b, s); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); } }
    if (!first) groundPass();
    gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (fr > 0) { use("rib"); gl.bindVertexArray(VA.rib); gl.drawElements(gl.TRIANGLES, cnt.rib, gl.UNSIGNED_INT, 0); if (h < 2500) { use("yard"); gl.bindVertexArray(VA.none); gl.drawArrays(gl.TRIANGLES, 0, 6); } }
    if (st.day < 1 && fc > 0) { const px = H / (2 * C.tan), k = Math.max(1, H / 900); gl.blendFunc(gl.ONE, gl.ONE); if (h < 1500) { use("beam"); gl.bindVertexArray(VA.carI); gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, cnt.car); } let u = use("carlamp"); gl.uniform2f(u.uPix, px, k); gl.bindVertexArray(VA.carI); gl.drawArraysInstanced(gl.POINTS, 0, 4, cnt.car); u = use("glow"); gl.uniform2f(u.uPix, px, k); gl.bindVertexArray(VA.glow); gl.drawArrays(gl.POINTS, 0, cnt.glow); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    if (st.clouds > 0 && km < 60) { if (h > 1100) gl.disable(gl.DEPTH_TEST); use("cloud"); gl.bindVertexArray(VA.none); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null); if (q) { gl.endQuery(timer.TIME_ELAPSED_EXT); queries.push(q); } stats.draws++; return true;
  }
  let slow = 0;
  function poll() {
    while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) { const q = queries.shift(), bad = gl.getParameter(timer.GPU_DISJOINT_EXT), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); if (bad) continue; stats.last = ms; stats.gpu = stats.gpu ? stats.gpu * 0.8 + ms * 0.2 : ms; if (opts.auto !== false) { slow = ms > 12.5 ? slow + 1 : Math.max(0, slow - 1); if (slow > 7 && scale > 0.5) { slow = -10; scale *= 0.82; stats.scale = scale; dirty = true; } } }
  }
  function size() { const k = Math.min(dpr, T.dpr, Math.sqrt(T.px / Math.max(1, cssW * cssH))) * scale, w = Math.max(1, Math.round(cssW * k)), h = Math.max(1, Math.round(cssH * k)); if (w !== W || h !== H) { canvas.width = W = w; canvas.height = H = h; } }
  /** for a device that cannot keep up: fewer pixels */
  function ease() { if (scale > 0.45) { scale *= 0.8; stats.scale = scale; dirty = true; } }
  function resize(w, h, d = globalThis.devicePixelRatio || 1) { if (w === cssW && h === cssH && d === dpr) return; cssW = w; cssH = h; dpr = d; dirty = true; }
  function set(o) { for (const k in o) { const v = o[k]; if (v === undefined) continue; if (v && typeof v === "object") { const t = st[k] || (st[k] = {}); for (const j in v) if (v[j] !== undefined && t[j] !== v[j]) { t[j] = v[j]; dirty = true; } } else if (st[k] !== v) { st[k] = v; dirty = true; } } }
  function dispose() { if (dead) return; dead = true; live = false; fail(new Error("lost")); canvas.removeEventListener("webglcontextlost", onLost); gl.getExtension("WEBGL_lose_context")?.loseContext(); }
  const onLost = (e) => { e.preventDefault(); if (dead) return; live = false; fail(new Error("lost")); canvas.dispatchEvent(new CustomEvent("city:lost")); }; canvas.addEventListener("webglcontextlost", onLost);
  const api = { ready, set, render, resize, ease, project, dispose, state: st, stats, gl, LAB };
  load().catch((e) => { if (!dead) { fail(e); if (e.message !== "lost") console.error("city:", e); } });
  return api;
}
