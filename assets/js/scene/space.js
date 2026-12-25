// space.js: Earth, Moon, Sun and stars in one WebGL2 pass (AeroSat Vision Lab). Interface: README.md
import { HEAD, VS, F_TRANS, F_MS, F_STRIP, F_VIEW, F_NOISE, F_CITY, EARTH, EARTH_MAIN, MOONSKY, LW, LG, LL, F_FADE, F_PACK, V_STAR, F_STAR, MOON, V_CRATER, F_CRATER, F_HILLS, F_MOONH } from "./glsl.js";
const D = Math.PI / 180, R = 6371, RT = 6471, RM = 1737.4, TAU = Math.PI * 2;
const SUN = [5, 4.925, 4.775]; // the same sunlight as in craft.js
// the largest maps a machine may use; which of them are fetched is decided by what the camera sees (want())
const TIERS = {
  phone: { dpr: 1.5, world: { day: 4096, clouds: 4096, lights: 2048, water: 2048 }, region: 2048, taiwan: 1024, moon: 2048, aniso: 4, view: 1, shadow: 3, march: 0, q: 2 },
  laptop: { dpr: 1.5, world: { day: 4096, clouds: 4096, lights: 4096, water: 4096 }, region: 4096, taiwan: 2048, moon: 4096, aniso: 6, view: 2, shadow: 3, march: 1, q: 3 },
  desktop: { dpr: 2, world: { day: 8192, clouds: 8192, lights: 8192, water: 4096 }, region: 4096, taiwan: 2048, moon: 8192, aniso: 8, view: 2, shadow: 4, march: 2, q: 3 },
};
// the graphics chip decides, not the number of threads: a strong separate card gets everything, whatever is unknown gets the middle
function tierOf(name) {
  if (matchMedia("(pointer:coarse)").matches && !matchMedia("(any-pointer:fine)").matches) return Math.min(screen.width, screen.height) < 900 ? "phone" : "laptop";
  if (/adreno|mali|powervr|xclipse|videocore/i.test(name)) return "phone";
  if ((navigator.deviceMemory || 8) < 8 || /\bMX ?\d|GeForce (GT )?\d{3}M?\b|\bGT \d/i.test(name)) return "laptop";
  return /RTX|GTX|Quadro|Tesla|Radeon (RX|Pro|VII|R9)|\bArc\b.*\b[AB]\d{3}|Apple M\d+ (Pro|Max|Ultra)/i.test(name) ? "desktop" : "laptop";
}
const SCALE = [0.6, 0.8, 1, 1]; // resolution for quality 0..3
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), mix = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
const pause = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((r) => setTimeout(r)));

// ---- the same air as in glsl.js, on the CPU: how much sunlight reaches the camera
const BR = [7e-3, 13.6e-3, 27.5e-3], BO = [2.2e-3, 1.7e-3, 0.18e-3], BX = 3.2e-3;
function rayT(ro, cosz, out) { // transmittance from the camera to space, 0 when the ground is in the way
  out[0] = out[1] = out[2] = 1;
  if (cosz >= 0 && ro > RT) return out;
  const p = ro * Math.sqrt(Math.max(0, 1 - cosz * cosz)), h = p - R;
  if (h > 100) return out;
  if (h < 0) { out[0] = out[1] = out[2] = 0; return out; }
  const S = Math.sqrt(RT * RT - p * p); let a = 0, m = 0, o = 0;
  for (let i = 0; i < 40; i++) { const x0 = i / 40, x1 = (i + 1) / 40, s = (S * (x0 * x0 + x1 * x1)) / 2, ds = S * (x1 * x1 - x0 * x0), k = Math.sqrt(p * p + s * s) - R;
    a += Math.exp(-k / 8) * ds; m += (Math.exp(-k / 1.2) + 0.0022 * Math.exp(-(((k - 19) / 6) ** 2))) * ds; o += Math.max(0, 1 - Math.abs(k - 25) / 15) * ds; }
  for (let i = 0; i < 3; i++) out[i] = Math.exp(-2 * (BR[i] * a + BX * m + BO[i] * o));
  return out;
}
const bendA = (h) => 0.0204 * Math.exp(-Math.max(h, -1) / 7.4);

export async function createSpace(canvas, opts = {}) {
  const base = new URL(opts.base || "./tex/", opts.base ? document.baseURI : import.meta.url);
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: !!opts.preserve });
  if (!gl) throw new Error("webgl2");
  const chip = (() => { try { const x = gl.getExtension("WEBGL_debug_renderer_info"); return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { return ""; } })();
  if (!opts.software && /swiftshader|llvmpipe|softpipe|basic render|software/i.test(chip)) throw new Error("slow"); // drawn by the processor: the still picture is better
  const tier = TIERS[opts.tier] ? opts.tier : tierOf(chip), T = TIERS[tier], MAXT = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
  const st = {
    body: "earth", cam: { lat: 23.7, lon: 121, alt: 700, heading: 0, tilt: 0, roll: 0 }, fov: 28, sx: 0, sy: 0, sun: { az: 140, el: 45 }, day: 0, exposure: 1,
    clouds: 1, cloudDrift: 0, lights: 1, stars: 1, starFade: 0, moonlight: 1, glint: 1, airglow: 1, moonInSky: { on: false, az: 0, el: 20, size: 1 }, drape: [],
  };
  const stats = { tier, chip, draws: 0, gpu: 0, scale: 1, luts: 0, compile: 0, textures: {} };
  let q = opts.quality ?? T.q, W = 0, H = 0, cssW = 0, cssH = 0, dpr = 1, dirty = true, lost = false, dead = false, key = "", res = null, gen = 0, camOld = true, nextW = 0, nextH = 0, readyDone, readyFail;
  const ready = new Promise((a, b) => { readyDone = a; readyFail = b; }); ready.catch(() => {});

  // ---------------------------------------------------------------- camera and light, all in double precision
  const v3 = () => [0, 0, 0];
  const C = { E: v3(), N: v3(), U: v3(), F: v3(), X: v3(), Y: v3(), ro: 7000, sun: v3(), sunT: v3(), moon: v3(), moonN: v3(), gmst: 0, vis: 1, sc: v3(), sc0: v3(), glare: v3(), tan: 1, asp: 1 };
  const frm = { zenithV: v3(), northV: v3(), eastV: v3(), sunV: v3(), sunColor: v3(), moonV: null, earthDay: 1, alt: 700, fov: 28, sx: 0, sy: 0, exposure: 1, night: 1 }, moonV = v3();
  const tmp = v3(), tr = v3();
  const azel = (az, el, o) => { const c = Math.cos(el * D); o[0] = Math.sin(az * D) * c; o[1] = Math.cos(az * D) * c; o[2] = Math.sin(el * D); return o; };
  const toV = (l, o) => { const x = dot(l, C.X), y = dot(l, C.Y), z = -dot(l, C.F); o[0] = x; o[1] = y; o[2] = z; return o; };
  const toE = (l, o) => { const a = l[0], b = l[1], c = l[2]; for (let i = 0; i < 3; i++) o[i] = C.E[i] * a + C.N[i] * b + C.U[i] * c; return o; };
  const toL = (e, o) => { const a = dot(e, C.E), b = dot(e, C.N), c = dot(e, C.U); o[0] = a; o[1] = b; o[2] = c; return o; };
  function sunAt(ms) { // low-precision almanac: right ascension, declination, sidereal time (radians)
    const n = ms / 864e5 + 2440587.5 - 2451545, g = (357.528 + 0.9856003 * n) * D, L = 280.46 + 0.9856474 * n, l = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D, e = (23.439 - 4e-7 * n) * D;
    return { ra: Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec: Math.asin(Math.sin(e) * Math.sin(l)), gmst: ((280.46061837 + 360.98564736629 * n) % 360) * D };
  }
  const EPOCH = sunAt(Date.UTC(2025, 9, 5, 4)); // the day of the cloud pictures; the stars follow it when the sun is given by direction
  function camera() {
    if (!camOld) return; camOld = false;
    const c = st.cam, moon = st.body === "moon", la = c.lat * D, lo = c.lon * D, sl = Math.sin(la), cl = Math.cos(la), so = Math.sin(lo), co = Math.cos(lo);
    C.E[0] = -so; C.E[1] = co; C.E[2] = 0; C.N[0] = -sl * co; C.N[1] = -sl * so; C.N[2] = cl; C.U[0] = cl * co; C.U[1] = cl * so; C.U[2] = sl;
    C.rb = moon ? RM : R; C.alt = Math.max(c.alt, moon ? 15 : 120); C.ro = C.rb + C.alt;
    const h = c.heading * D, t = c.tilt * D, r = (c.roll || 0) * D, sh = Math.sin(h), ch = Math.cos(h), s = Math.sin(t), k = Math.cos(t), X = [ch, -sh, 0], Y = [sh * k, ch * k, s];
    C.F[0] = sh * s; C.F[1] = ch * s; C.F[2] = -k;
    for (let i = 0; i < 3; i++) { C.X[i] = X[i] * Math.cos(r) + Y[i] * Math.sin(r); C.Y[i] = Y[i] * Math.cos(r) - X[i] * Math.sin(r); }
    // sun
    if (st.sun.date != null) { const a = sunAt(+st.sun.date), g = a.ra - a.gmst; C.gmst = a.gmst; tmp[0] = Math.cos(a.dec) * Math.cos(g); tmp[1] = Math.cos(a.dec) * Math.sin(g); tmp[2] = Math.sin(a.dec); toL(tmp, C.sunT); }
    else { azel(st.sun.az, st.sun.el, C.sunT); toE(C.sunT, tmp); C.gmst = EPOCH.ra - Math.atan2(tmp[1], tmp[0]); }
    nrm(C.sunT);
    // light version: the sun climbs to a good height behind the shoulder, so that going from night to day is a real sunrise
    const d = st.day;
    if (d > 0) {
      const el0 = Math.asin(clamp(C.sunT[2], -1, 1)) / D, az = Math.atan2(C.sunT[0], C.sunT[1]) / D, e = sm(0.14, 0.85, d), el = moon ? el0 : mix(el0, Math.max(el0, -Math.acos(C.rb / C.ro) / D - 1), sm(0.1, 0.35, d)); // first the glare goes out (common()), then the sun begins to move
      let rel = (((az - c.heading) % 360) + 540) % 360 - 180; const side = rel < 0 ? -1 : 1, want = moon ? rel : side * clamp(Math.abs(rel), 110, 150);
      azel(c.heading + mix(rel, want, e), mix(el, Math.max(el, moon ? Math.min(35, Math.abs(el)) : 38), e), C.sun);
    } else { C.sun[0] = C.sunT[0]; C.sun[1] = C.sunT[1]; C.sun[2] = C.sunT[2]; }
    // how much of the sun the camera sees: nine points down the middle of the disc, with refraction
    // a sun that comes from below the horizon would pour orange light over clouds and sea for a moment: held back while it climbs
    C.dim = d > 0 && d < 0.5 && !moon ? 1 - 0.9 * sm(0.16, 0.26, d) * (1 - sm(0.36, 0.5, d)) * sm(12, -2, Math.asin(clamp(C.sunT[2], -1, 1)) / D) : 1;
    let w = 0, vis = 0, up = 0; const z = clamp(C.sun[2], -1, 1), a0 = Math.asin(z), sc = C.sc; sc[0] = sc[1] = sc[2] = 0;
    for (let i = -4; i <= 4; i++) {
      const y = i / 4.5, k = Math.sqrt(1 - y * y), tr1 = a0 + y * 0.004652; let el = tr1;
      if (!moon) for (let j = 0; j < 5; j++) { const p = C.ro * Math.cos(Math.min(el, 0)); el = tr1 + (el < 0 ? bendA(p - R) : 0); }
      let hid = false; if (moon) hid = el < 0 && C.ro * Math.cos(el) < C.rb; else rayT(C.ro, Math.sin(el), tr);
      if (moon) tr[0] = tr[1] = tr[2] = hid ? 0 : 1;
      w += k; const l = (tr[0] + tr[1] + tr[2]) / 3; vis += k * l; up += k * l * el; for (let j = 0; j < 3; j++) sc[j] += k * tr[j];
    }
    for (let j = 0; j < 3; j++) sc[j] /= w; C.vis = vis / w;
    if (d > 0) { const e = Math.asin(clamp(C.sunT[2], -1, 1)); if (moon) C.sc0.fill(e < 0 && C.ro * Math.cos(e) < C.rb ? 0 : 1); else rayT(C.ro, Math.sin(e + (e < 0 ? bendA(C.ro * Math.cos(e) - R) : 0)), C.sc0); } else for (let j = 0; j < 3; j++) C.sc0[j] = sc[j];
    const el = vis > 1e-6 ? up / vis : a0, hz = Math.hypot(C.sun[0], C.sun[1]) || 1; C.glare[0] = (C.sun[0] / hz) * Math.cos(el); C.glare[1] = (C.sun[1] / hz) * Math.cos(el); C.glare[2] = Math.sin(el);
    const m = st.moonInSky; azel(m.az, m.el, C.moon); toL([0, 0, 1], C.moonN);
    C.tan = Math.tan((st.fov * D) / 2); C.asp = cssW / Math.max(cssH, 1);
  }
  let filterFor = -1;
  function frame() {
    camera(); const f = frm, d = st.day, moon = st.body === "moon";
    toV([0, 0, 1], f.zenithV); toV([0, 1, 0], f.northV); toV([1, 0, 0], f.eastV); toV(C.sun, f.sunV);
    for (let i = 0; i < 3; i++) f.sunColor[i] = mix(C.sc0[i], 1, sm(0, 0.5, d)); // never darker on the way than at either end
    f.moonV = st.moonInSky.on ? toV(C.moon, moonV) : null;
    // brightness of the ground the craft looks at: sun height averaged over the visible cap
    const cap = Math.acos(C.rb / C.ro) / D, el = Math.asin(clamp(C.sun[2], -1, 1)) / D; f.earthDay = Math.max(sm(-cap * 0.75, 25, el) * (moon ? 0.35 : 1), sm(0, 0.55, d) * 0.9);
    f.alt = C.alt; f.fov = st.fov; f.sx = st.sx; f.sy = st.sy; f.exposure = expo() * mix(1, 1.35, sm(0.3, 0.9, d)); f.night = 1 - d; if (d !== filterFor) { filterFor = d; const k = sm(0.3, 1, d); f.filter = k > 0 ? `contrast(${(1 - 0.2 * k).toFixed(3)}) brightness(${(1 + 0.18 * k).toFixed(3)})` : "none"; } return f; // filter: for the canvas of the satellites, so that their blacks belong to the pale world
  }
  const expo = () => st.exposure ** (1 - sm(0, 0.45, st.day)); // the light version has its own fixed exposure
  /** colour of the sky (0..1, sRGB) `up` degrees above the horizon at this moment of the change between night and day: the page can choose dark or light letters from it */
  function sky(up = 20) {
    const D1 = st.day, wide = limbView(), h = mix(0.45, clamp(0.1 + up / 30), wide); let w = clamp(D1 * 1.42 - 0.42 * h); w = w * w * (3 - 2 * w); const a = mix(0.62, clamp(up / 22), wide) ** 0.75;
    return [[0.858, 0.769, 1.45, 2.9], [0.886, 0.808, 1.06, 1.7], [0.914, 0.851, 0.74, 1.12]].map(([x, y, v, p]) => mix(x, y, a) ** mix(p, 1, w) * w ** v);
  }
  /** the sky behind a point of the page, in CSS pixels: { color: [r, g, b], ink: "light" | "dark" } = which letters are readable there now; null on the ground */
  function skyAt(x, y) {
    if (cssW < 1 || cssH < 1) return null; camera(); const vx = ((x / cssW) * 2 - 1 - st.sx) * C.tan * C.asp, vy = (1 - (y / cssH) * 2 - st.sy) * C.tan, dz = (C.X[2] * vx + C.Y[2] * vy + C.F[2]) / Math.hypot(vx, vy, 1), p = Math.sqrt(1 - dz * dz), a = Math.asin(clamp(p)) / D, b = Math.asin(C.rb / C.ro) / D, up = dz > 0 ? 180 - a - b : a - b;
    if (dz < 0 && up < 0) return null; const color = sky(up), l = color.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return { color, ink: 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] > 0.179 ? "dark" : "light" };
  }
  const limbView = () => (st.body === "moon" ? 0 : sm(9000, 3000, st.cam.alt)); // 1 = a horizon in the picture, 0 = a whole disc
  function project(lat, lon, altKm = 0) {
    if (cssW < 1 || cssH < 1) return { x: 0, y: 0, visible: false, dist: 0 };
    camera(); const la = lat * D, lo = lon * D, r = C.rb + altKm, c = Math.cos(la), e = [c * Math.cos(lo), c * Math.sin(lo), Math.sin(la)], l = toL(e, v3()); l[0] *= r; l[1] *= r; l[2] = l[2] * r - C.ro;
    const dist = Math.hypot(...l), v = toV(l, v3()), z = -v[2], b = (l[2] * C.ro) / dist, h2 = b * b - (C.ro * C.ro - C.rb * C.rb), t = h2 > 0 && b < 0 ? -b - Math.sqrt(h2) : Infinity;
    const x = (v[0] / (z * C.tan * C.asp) + st.sx) * 0.5 + 0.5, y = 0.5 - (v[1] / (z * C.tan) + st.sy) * 0.5;
    return { x: x * cssW, y: y * cssH, visible: z > 0 && dist <= t + Math.max(0.5, dist * 1e-4), dist };
  }
  function unproject(x, y) {
    if (cssW < 1 || cssH < 1) return null;
    camera(); const vx = ((x / cssW) * 2 - 1 - st.sx) * C.tan * C.asp, vy = (1 - (y / cssH) * 2 - st.sy) * C.tan, d = v3(); for (let i = 0; i < 3; i++) d[i] = C.X[i] * vx + C.Y[i] * vy + C.F[i]; nrm(d);
    const b = C.ro * d[2], h2 = b * b - (C.ro * C.ro - C.rb * C.rb); if (h2 < 0 || b > 0) return null; const t = -b - Math.sqrt(h2), p = [d[0] * t, d[1] * t, d[2] * t + C.ro], e = nrm(toE(p, v3()));
    return { lat: Math.asin(clamp(e[2], -1, 1)) / D, lon: Math.atan2(e[1], e[0]) / D };
  }

  // ---------------------------------------------------------------- GL objects (all of them are made again after a lost context)
  const par = () => gl.getExtension("KHR_parallel_shader_compile");
  function program(vs, fs, attr) {
    const p = gl.createProgram(), s = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, x]) => { const o = gl.createShader(t); gl.shaderSource(o, x); gl.compileShader(o); gl.attachShader(p, o); return o; });
    (attr || ["p"]).forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); return { p, s, u: null, fs };
  }
  async function linked(o) {
    const x = par(); if (x) while (!gl.isContextLost() && !gl.getProgramParameter(o.p, x.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 6)); else await pause();
    if (gl.isContextLost()) throw new Error("lost");
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error("shader: " + o.s.map((s) => gl.getShaderInfoLog(s)).join("\n") + gl.getProgramInfoLog(o.p));
    o.s.forEach((s) => gl.deleteShader(s)); o.u = {}; const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(o.p, i), k = a.name.replace("[0]", ""); o.u[k] = gl.getUniformLocation(o.p, a.name); }
    return o;
  }
  function tex(w, h, fmt, o = {}) {
    const t = gl.createTexture(), g = o.layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, lv = o.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1; gl.activeTexture(gl.TEXTURE0 + 15); gl.bindTexture(g, t);
    if (o.layers) gl.texStorage3D(g, 1, fmt, w, h, o.layers); else gl.texStorage2D(g, lv, fmt, w, h);
    gl.texParameteri(g, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(g, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(g, gl.TEXTURE_WRAP_S, o.wrapS || gl.CLAMP_TO_EDGE); gl.texParameteri(g, gl.TEXTURE_WRAP_T, o.wrapT || gl.CLAMP_TO_EDGE);
    if (o.aniso) { const x = gl.getExtension("EXT_texture_filter_anisotropic"); if (x) gl.texParameterf(g, x.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(o.aniso, gl.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); }
    return { t, g, w, h, mips: o.mips };
  }
  const bind = (P, name, unit, t) => { if (P.u[name] === undefined || !t) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(t.g, t.t); gl.uniform1i(P.u[name], unit); };
  const tri = () => { gl.bindVertexArray(res.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const into = (t, layer = -1, n = 1) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, res.fb);
    for (let i = 0; i < 3; i++) { if (i < n) { if (layer >= 0) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, t.t, 0, layer + i); else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.t, 0); } else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, null, 0); }
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, n > 1 ? gl.COLOR_ATTACHMENT1 : gl.NONE, n > 2 ? gl.COLOR_ATTACHMENT2 : gl.NONE]); gl.viewport(0, 0, t.w, t.h);
  };

  // ---------------------------------------------------------------- textures
  const files = new Map(); // decoded nothing: only the compressed bytes stay in memory, for a restored context
  const fetchOnce = (f) => fetch(new URL(f, base)).then((r) => { if (!r.ok) throw new Error(f + " " + r.status); return r.blob(); });
  const get = (f) => { if (!files.has(f)) files.set(f, fetchOnce(f).catch(() => new Promise((r) => setTimeout(r, 1000)).then(() => fetchOnce(f))).catch((e) => { files.delete(f); throw e; })); return files.get(f); }; // one second try
  const bitmap = async (f) => createImageBitmap(await get(f), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  // Large pictures go up in strips of about a megapixel, one per frame, and wait while a hand turns the scene or the page scrolls.
  let scrolled = -1e9, uploaded = -1e9; const onScroll = () => { scrolled = performance.now(); };
  const quiet = async (my) => { const t = performance.now(); do { await new Promise((r) => (document.hidden ? setTimeout(r, 30) : requestAnimationFrame(r))); if (my !== gen) throw new Error("lost"); } while ((api.hold || performance.now() - scrolled < 180) && performance.now() - t < 1500 && readyAt); uploaded = performance.now(); };
  async function upload(bm, ifmt, fmt, o) {
    const t = tex(bm.width, bm.height, ifmt, o), n = Math.max(1, Math.ceil((bm.width * bm.height) / 1.1e6)), my = gen;
    try {
      for (let i = 0; i < n; i++) {
        const y0 = Math.round((bm.height * i) / n), y1 = Math.round((bm.height * (i + 1)) / n); gl.activeTexture(gl.TEXTURE0 + 15); gl.bindTexture(t.g, t.t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0); gl.texSubImage2D(t.g, 0, 0, y0, bm.width, y1 - y0, fmt, gl.UNSIGNED_BYTE, bm); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
        if (n > 2 && (readyAt || i % 3 === 2)) await quiet(my);
      }
    } catch (e) { kill(t); throw e; }
    return t;
  }
  const mips = (t) => { gl.activeTexture(gl.TEXTURE0 + 15); gl.bindTexture(t.g, t.t); gl.generateMipmap(t.g); return t; };
  const kill = (t) => t && gl.deleteTexture(t.t);
  // two or three grey pictures (or channels) into one texture: P.a.rgb from the first, .a from the second ...
  async function pack(srcs, fmt, mode, o) {
    const src = [], my = gen;
    try {
      for (let i = 0; i < srcs.length; i++) { // only the first one is needed: without water or lights the picture is still a picture
        try { const bm = await bitmap(srcs[i]); try { src.push(await upload(bm, mode === 0 && i === 0 ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, {})); } finally { bm.close(); } } catch (e) { if (i === 0 || e.message === "lost") throw e; console.warn("space: map", e.message); }
      }
      if (src[0].w > 2048) await quiet(my);
      const P = res.pack, t = tex(src[0].w, src[0].h, fmt, { mips: true, ...o }); gl.useProgram(P.p); into(t);
      bind(P, "a", 0, src[0]); bind(P, "b", 1, src[1] || res.black); gl.uniform1i(P.u.mode, mode); gl.uniform1f(P.u.fl, manifest.cloudFloor || 0); tri(); if (t.w > 2048) { try { await quiet(my); } catch (e) { kill(t); throw e; } } return mips(t);
    } finally { src.forEach(kill); }
  }
  const slot = {}; // name -> {t, fade, from}: what the shader uses now
  const blank = () => { const t = tex(1, 1, gl.RGBA8); gl.bindTexture(t.g, t.t); gl.texSubImage2D(t.g, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0])); return t; };
  function put(name, t, info = {}) { const o = slot[name]; slot[name] = { t, time: performance.now(), lod: o ? Math.max(0, Math.log2(t.w / o.t.w)) : 0, first: !o, ...info }; if (o && o.t !== t) kill(o.t); stats.textures[name] = t.w + "x" + t.h; dirty = true; }
  // Some maps change the picture itself when they are exchanged (the relief of the Moon, the clouds of a phone). Then the old picture is drawn once more, into a texture, and fades over the new one.
  let veil = null, target = null;
  function keepOld() {
    if (!readyAt || shown !== st.body || !can(shown) || W < 2) return; dropVeil(); camera(); const t = tex(W, H, gl.RGBA8), now = performance.now(); target = t;
    try { if (shown === "moon") drawMoon(now); else drawEarth(now); drawStars(); } finally { target = null; } veil = { t, time: 0, k: 1, f: [...C.F], lat: st.cam.lat, lon: st.cam.lon, alt: C.alt };
  }
  function dropVeil() { if (veil) { kill(veil.t); veil = null; } }
  function drawVeil(now) {
    const v = veil; if (!v) return; if (v.t.w !== W || v.t.h !== H || shown !== st.body) return dropVeil(); v.time ||= v.last = now;
    // a camera on the move would show two pictures side by side: then it goes quickly
    const c = st.cam, px = (Math.hypot(c.lat - v.lat, (c.lon - v.lon) * Math.cos(c.lat * D)) * D * C.rb / C.alt + Math.hypot(C.F[0] - v.f[0], C.F[1] - v.f[1], C.F[2] - v.f[2]) + Math.abs(C.alt / v.alt - 1) * C.tan) * H / (2 * C.tan) / Math.max(stats.scale, 0.5);
    v.k -= Math.min(100, now - v.last) / (px > 6 ? 90 : 600); v.last = now; if (v.k <= 0) return dropVeil();
    const P = res.fadeP; gl.useProgram(P.p); bind(P, "a", 0, v.t); gl.uniform1f(P.u.k, v.k * v.k * (3 - 2 * v.k)); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); tri(); gl.disable(gl.BLEND); animating = true;
  }
  const onto = () => { if (target) into(target); else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); } };
  const fade = (s, now, ms = 700) => (s ? sm(0, 1, readyAt && s.time > readyAt ? (now - s.time) / ms : 1) : 0);
  let readyAt = 0, manifest = null, animating = false;

  const level = (list, w) => { if (!list || !list.length) return null; let r = list[list.length - 1]; w = Math.min(w, MAXT); for (const x of list) if (x.w <= w && x.w > r.w) r = x; return r; };
  const tell = (n) => canvas.dispatchEvent(new CustomEvent("space:" + n));
  const first = () => { if (readyAt) return; dirty = true; readyAt = performance.now(); if (!tooSlow()) { readyDone(api); tell("ready"); } };
  const index = async () => (manifest = manifest || (await get("manifest.json").then((b) => b.text()).then(JSON.parse)));
  const lost_ = (my) => { if (my !== gen) throw new Error("lost"); };
  // one set of the Earth: day colour + water share, clouds + lights
  async function earth(e, w, sfx, region, veiled) {
    const my = gen, o = region ? { aniso: T.aniso } : { wrapS: gl.REPEAT, aniso: T.aniso }, f = (n) => level(e[n], w[n] || w), info = region ? { box: region.bbox, feather: region.feather } : {}, [d, m, c, l] = ["day", "water", "clouds", "lights"].map(f);
    const one = async (name, a, b, fmt, mode) => { if (!a || (slot[name] && slot[name].from === a.src)) return; const t = await pack([a.src, b?.src].filter(Boolean), fmt, mode, o); if (my !== gen) { kill(t); throw new Error("lost"); } if (veiled) keepOld(); put(name, t, { ...info, ...(veiled && { time: -1e9 }), from: a.src, lights: b?.w }); };
    await one("day" + sfx, d, m, gl.SRGB8_ALPHA8, 0); await one("cl" + sfx, c, l, gl.RG8, 1);
  }
  const jobs = {}; // body -> promise of its first picture
  const loadStars = async (my) => { if (res.starN || !manifest.stars) return; const a = await get(manifest.stars.src).then((b) => b.arrayBuffer()); if (my === gen) { starBuf(a); dirty = true; } };
  const want1 = (b) => (jobs[b] ??= (b === "moon" ? moonFirst(gen) : earthFirst(gen)).then(() => { dirty = true; first(); tell("changed"); }).catch((e) => { if (e.message !== "lost") delete jobs[b]; throw e; }));
  async function earthFirst(my) {
    await index(); lost_(my); loadStars(my).catch((e) => e.message !== "lost" && console.warn("space: stars", e.message));
    const p = res.earth[0] || (res.earthP ??= linked(program(VS, EARTH({ phone: tier === "phone" }) + MOONSKY + EARTH_MAIN(0)))); await Promise.all([earth(manifest.earth, 2048, "G"), Promise.resolve(p).then((x) => { res.earth[0] = x; stats.compile ||= Math.round(performance.now() - res.t0); })]); lost_(my);
  }
  // what the camera can use: km of ground per pixel, and which boxes lie in the picture
  const failed = new Set();
  function want() {
    if (st.body === "moon") { if (!jobs.moon || !slot.moonH) return null; const p = (manifest.moon.patches || [])[0], c = st.cam, r = (C.alt * C.tan * 2) / Math.max(nextH, 1);
      const w = Math.min(T.moon, r < 2 ? 8192 : r < 4.6 ? 4096 : 2048), colour = T.moon < 4096 && api.fine && r < 1.6 && !thrifty() ? 4096 : w;      // in Explore a phone gets the finer colours near the ground (0.6 MB)
      if (p && !slot.moonPH && !failed.has("mp") && Math.hypot(c.lat + 46, (c.lon + 11) * Math.cos(c.lat * D)) < 18 + (Math.acos(RM / C.ro) / D) * 0.8 && r < 5) return ["mp", moonPatch];
      if (slot.moonH.t.w < Math.min(w, 4096) && !failed.has("mh")) return ["mh", (my) => moonHi(Math.min(w, 4096), my)]; if (slot.moon.t.w < Math.min(colour, MAXT) && !failed.has("mc" + colour)) return ["mc" + colour, async (my) => { const t = await moonTex(colour, my); keepOld(); put("moon", t); }]; return null; }
    if (!jobs.earth || !slot.clG) return null; const E = manifest.earth, c = st.cam, k = (2 * C.tan * C.alt) / Math.max(nextH, 1), cap = Math.acos(R / C.ro) / D, reg = (id) => (manifest.regions || []).find((x) => x.id === id), ea = reg("ea"), tw = reg("tw");
    const off = (la, lo) => Math.acos(clamp(Math.sin(c.lat * D) * Math.sin(la * D) + Math.cos(c.lat * D) * Math.cos(la * D) * Math.cos((c.lon - lo) * D), -1, 1)) / D;
    if (ea && k < 11 && !failed.has("A") && !(slot.dayA && slot.clA) && off(25, 122.5) < cap + 24) return ["A", () => earth(ea, T.region, "A", ea)];
    if (k < 22 && api.fine && !failed.has("G4") && slot.dayG.t.w < 4096 && T.world.day > 2048) return ["G4", () => earth(E, cap4, "G")];
    if (tw && k < 1.6 && !failed.has("T") && !(slot.dayT && slot.clT) && off(23.5, 121) < cap && [[23.5, 121], [25.6, 121.6], [21.8, 120.8]].some(([a, b]) => { const q = project(a, b); return q.visible && q.x > -0.4 * cssW && q.x < 1.4 * cssW && q.y > -0.4 * cssH && q.y < 1.4 * cssH; })) return ["T", () => earth(tw, T.taiwan, "T", tw)];
    // close to the ground outside East Asia: the largest world maps, only there and only on strong machines
    const l = ((c.lon % 360) + 540) % 360 - 180; if (T.world.day > 4096 && MAXT >= 8192 && k < 4.5 && !(c.lat > 7 && c.lat < 43 && l > 102 && l < 143) && slot.dayG.t.w < 8192 && !failed.has("G8")) return ["G8", () => earth(E, T.world, "G")];
    return null;
  }
  const cap4 = Object.fromEntries(Object.entries(T.world).map(([k, v]) => [k, Math.min(v, 4096)]));
  let refining = null, looked = 0;
  function refine() { // the finer maps are a bonus: if one of them fails the picture simply stays as it is
    if (refining || !readyAt || lost || dead || cssW < 1) return refining; camera(); const my = gen;
    refining = (async () => { let n; while (my === gen && (n = want())) { try { await n[1](my); dirty = true; tell("changed"); } catch (e) { if (my !== gen || e.message === "lost") return; failed.add(n[0]); console.warn("space: map", n[0], e.message); } } if (my === gen && !stats.loaded) { stats.loaded = Math.round(performance.now() - readyAt) || 1; tell("loaded"); } if (my === gen) finest(); })().finally(() => { if (my === gen) refining = null; });
    return refining;
  }
  // Phones, a horizon over East Asia: the clouds in the foreground deserve the finer map (0.7 MB). It comes as the very last thing: after everything else,
  // after a second in which nothing has moved, and never on a slow or metered line.
  let lateJob = 0, moved = 0;
  const thrifty = () => { const c = navigator.connection; return !!c && (c.saveData || (!!c.effectiveType && c.effectiveType !== "4g")); };
  const lateWanted = () => tier === "phone" && st.body === "earth" && shown === "earth" && MAXT >= 4096 && q >= 2 && !failed.has("L") && !!slot.clA && slot.clA.t.w < 4096 && st.cam.alt < 1500 && st.cam.tilt > 40 && st.clouds > 0.1 && !thrifty() && (() => { const f = Math.acos(R / C.ro) / D, a = st.cam.lat + Math.cos(st.cam.heading * D) * f * 0.4, o = st.cam.lon + (Math.sin(st.cam.heading * D) * f * 0.4) / Math.cos(st.cam.lat * D); return a > 5 && a < 45 && o > 100 && o < 145; })();
  function finest() {
    if (lateJob || !lateWanted()) return; const my = gen;
    const look = () => { lateJob = 0; if (my !== gen || dead || lost || !lateWanted()) return; if (refining || document.hidden || api.hold || performance.now() - Math.max(moved, scrolled) < 1000) { lateJob = setTimeout(look, 400); return; }
      const ea = manifest.regions.find((x) => x.id === "ea"); refining = earth(ea, { day: T.region, water: T.region, clouds: 4096, lights: T.region }, "A", ea, true).then(() => { dirty = true; tell("changed"); }).catch((e) => { if (my === gen && e.message !== "lost") { failed.add("L"); console.warn("space: map", e.message); } }).finally(() => { if (my === gen) refining = null; }); };
    lateJob = setTimeout(look, 1000);
  }
  // ---- the Moon
  const moonTex = async (w, my) => { const l = level(manifest.moon.color, w), bm = await bitmap(l.src); try { const t = await upload(bm, gl.SRGB8_ALPHA8, gl.RGBA, { mips: true, wrapS: gl.REPEAT, aniso: T.aniso }); if (my !== gen) { kill(t); throw new Error("lost"); } if (t.w > 2048) await quiet(my); return mips(t); } finally { bm.close(); } };
  async function moonDisc(my) { await index(); if (!slot.moon) put("moon", await moonTex(2048, my)); } // the small one in the sky
  async function moonHi(w, my) {
    const h = manifest.moon.height, [b0, b1] = await Promise.all([bitmap(h.lo.src), bitmap(level(h.hi, w).src)]), lo = await upload(b0, gl.RGBA8, gl.RGBA, {}); let hi; try { hi = await upload(b1, gl.RGBA8, gl.RGBA, {}); } catch (e) { kill(lo); throw e; } b0.close(); b1.close(); if (my !== gen) { kill(lo); kill(hi); throw new Error("lost"); }
    const t = moonHeight(h, lo, hi, null); if (slot.moonH) keepOld(); put("moonH", t);
  }
  async function moonFirst(my) {
    const L = [VS, MOON], a = (res.moonJ ??= linked(program(...L))), b = (res.moonHJ ??= linked(program(VS, F_MOONH))), k = (res.crJ ??= linked(program(V_CRATER, F_CRATER, ["p", "c"]))), l = (res.hiJ ??= linked(program(VS, F_HILLS))); [a, b, k, l].forEach((x) => x.catch(() => {}));
    await index(); lost_(my); loadStars(my).catch((e) => e.message !== "lost" && console.warn("space: stars", e.message)); const disc = moonDisc(my); disc.catch(() => {});
    [res.moonH, res.crP, res.hills] = await Promise.all([b, k, l]); lost_(my); if (!slot.crater) craters(); await moonHi(2048, my); await disc; res.moonP = await a; lost_(my); stats.compile ||= Math.round(performance.now() - res.t0);
  }
  async function moonPatch(my) { // one landscape with real heights at about 500 m
    const p = manifest.moon.patches[0], [c0, c1, c2] = await Promise.all([bitmap(p.height.lo.src), bitmap(p.height.hi.src), bitmap(p.color.src)]), l2 = await upload(c0, gl.RGBA8, gl.RGBA, {}), h2 = await upload(c1, gl.RGBA8, gl.RGBA, {}), col = mips(await upload(c2, gl.SRGB8_ALPHA8, gl.RGBA, { mips: true, aniso: T.aniso })); [c0, c1, c2].forEach((x) => x.close()); if (my !== gen) { [l2, h2, col].forEach(kill); throw new Error("lost"); }
    put("moonPC", col); put("moonPH", moonHeight(p.height, l2, h2, p.bbox), { box: p.bbox, feather: p.feather });
  }
  // height in kilometres first, then the slopes. box: west, south, east, north in degrees, null = the whole Moon
  function moonHeight(h, lo, hi, box) {
    const P = res.moonH, w = box ? {} : { wrapS: gl.REPEAT }, a = tex(hi.w, hi.h, gl.RGBA16F, w), t = tex(hi.w, hi.h, gl.RGBA16F, { mips: true, aniso: 4, ...w }), b = box || [-180, -90, 180, 90]; gl.useProgram(P.p);
    into(a); bind(P, "s", 0, lo); bind(P, "hi", 1, hi); gl.uniform4f(P.u.k, h.min / 1000, h.max / 1000, hi.w, hi.h); gl.uniform4f(P.u.bx, b[0] * D, b[1] * D, b[2] * D, b[3] * D); gl.uniform1f(P.u.wrap, box ? 0 : 1); gl.uniform1f(P.u.m, h.residual / 1000); tri();
    into(t); bind(P, "s", 0, a); gl.uniform1f(P.u.m, 0); tri(); kill(lo); kill(hi); kill(a); return mips(t);
  }
  function starBuf(a) {
    if (res.starN) return; const n = Math.floor(a.byteLength / 12); res.starN = n; res.starV = gl.createVertexArray(); gl.bindVertexArray(res.starV); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, true, 12, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.UNSIGNED_SHORT, false, 12, 6); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 12, 8); gl.bindVertexArray(null);
  }
  // A tile of small craters and rolling ground, for places that are nearer than the height map can show: many small ones, few large, most of them worn, none of similar size on top of each other
  function craters() {
    const N = 1024, t = tex(N, N, gl.RGBA16F, { mips: true, wrapS: gl.REPEAT, wrapT: gl.REPEAT, aniso: 8 }), a = [], G = 24, cell = Array.from({ length: G * G }, () => []); let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const sizes = Array.from({ length: 2600 }, () => Math.min(0.034, 0.0030 * rnd() ** -0.5)).sort((x, y) => y - x);
    for (const r of sizes) {
      let x = 0, y = 0, ok = false;
      for (let k = 0; k < 9 && !ok; k++) { x = rnd(); y = rnd(); ok = true; const cx = Math.floor(x * G), cy = Math.floor(y * G);
        for (let j = -2; j <= 2 && ok; j++) for (let i = -2; i <= 2 && ok; i++) for (const o of cell[((cy + j + G) % G) * G + ((cx + i + G) % G)]) { let dx = Math.abs(o[0] - x), dy = Math.abs(o[1] - y); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); if (o[2] < r * 3.2 && Math.hypot(dx, dy) < (o[2] + r) * 1.12) { ok = false; break; } } }
      if (!ok) continue; cell[Math.floor(y * G) * G + Math.floor(x * G)].push([x, y, r]);
      const age = 0.05 + 0.95 * rnd() ** (r > 0.012 ? 5 : 3.2), e = r * 2.6; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X > -e && X < 1 + e && Y > -e && Y < 1 + e) a.push(X, Y, r, age); }
    }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
    into(t); gl.useProgram(res.hills.p); tri(); gl.bindVertexArray(vao); gl.useProgram(res.crP.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, a.length / 4); gl.disable(gl.BLEND); gl.bindVertexArray(null); gl.deleteBuffer(qb); gl.deleteBuffer(ib); gl.deleteVertexArray(vao); mips(t); put("crater", t);
  }
  // pictures laid on the ground
  const drapes = new Map();
  function drapeTex(d) {
    let e = drapes.get(d.id); if (e && e.url === d.url) { e.seen = performance.now(); return e; } if (e) { e.dead = true; kill(e.t); }
    e = { url: d.url, t: null, seen: performance.now(), dead: false }; drapes.set(d.id, e); const my = gen;
    fetch(new URL(d.url, document.baseURI)).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => createImageBitmap(b, { colorSpaceConversion: "none", premultiplyAlpha: "none" })).then((b) => (my === gen && !e.dead ? upload(b, gl.SRGB8_ALPHA8, gl.RGBA, { mips: true, aniso: T.aniso }).finally(() => b.close()) : null)).then((t) => { if (!t || my !== gen) return; if (e.dead) return kill(t); e.t = mips(t); dirty = true; tell("changed"); }).catch((x) => x.message !== "lost" && console.warn("space: drape", d.url, x.message));
    return e;
  }
  function tidy(now) { for (const [id, e] of drapes) if (now - e.seen > 4000 && !st.drape.some((d) => d.id === id)) { e.dead = true; kill(e.t); drapes.delete(id); } }

  // ---------------------------------------------------------------- start (also after a lost context)
  async function init() {
    const my = ++gen; for (const k in slot) delete slot[k]; for (const k in jobs) delete jobs[k]; drapes.clear(); failed.clear(); refining = null; veil = target = null; clearTimeout(lateJob); lateJob = 0; key = ""; shown = ""; res = { earth: {}, t0: performance.now() }; readyAt = 0; discJob = null; animating = false;
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("float targets"); gl.getExtension("EXT_float_blend"); gl.getExtension("OES_texture_float_linear");
    res.timer = opts.timer === false ? null : gl.getExtension("EXT_disjoint_timer_query_webgl2"); res.queries = [];
    gl.disable(gl.DITHER); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); res.fb = gl.createFramebuffer(); res.vao = gl.createVertexArray(); gl.bindVertexArray(res.vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    const L = { trans: [VS, F_TRANS], ms: [VS, F_MS], strip: [VS, F_STRIP], view: [VS, F_VIEW], noise: [VS, F_NOISE], city: [VS, F_CITY.replace("SIZE", "1024.")], pack: [VS, F_PACK], fadeP: [VS, F_FADE], star: [V_STAR, F_STAR, ["d", "m", "c"]] };
    for (const k in L) L[k] = program(...L[k]); if (st.body !== "moon") { res.earthP = linked(program(VS, EARTH({ phone: tier === "phone" }) + MOONSKY + EARTH_MAIN(0))); res.earthP.catch(() => {}); }
    get("manifest.json").catch(() => {}); for (const k in L) res[k] = await linked(L[k]); if (my !== gen) return;
    const HF = gl.RGBA16F, pass = (P, t, f) => { gl.useProgram(P.p); into(t); f && f(); tri(); return t; };
    res.black = blank(); res.tT = pass(res.trans, tex(256, 64, HF)); res.tM = pass(res.ms, tex(32, 32, HF), () => bind(res.ms, "uT", 0, res.tT)); await pause();
    res.tS = pass(res.strip, tex(256, 8, HF), () => { bind(res.strip, "uT", 0, res.tT); bind(res.strip, "uMS", 1, res.tM); }); res.tN = mips(pass(res.noise, tex(512, 512, gl.RGBA8, { mips: true, wrapS: gl.REPEAT, wrapT: gl.REPEAT }))); await pause(); res.tC = mips(pass(res.city, tex(1024, 1024, gl.RGBA8, { mips: true, wrapS: gl.REPEAT, wrapT: gl.REPEAT, aniso: 4 })));
    res.tV = tex(LW, LG + LL, HF, { layers: 6 }); await pause(); if (my !== gen) return; res.go = true; await want1(st.body); // only the body that is asked for
    refine();
  }
  function viewTable() { const el = Math.asin(clamp(C.sun[2], -1, 1)), k = C.ro.toFixed(1) + el.toFixed(5); if (k === key) return; key = k; stats.luts++; const P = res.view; gl.useProgram(P.p); bind(P, "uT", 0, res.tT); bind(P, "uMS", 1, res.tM);
    for (let i = 0; i < 2; i++) { into(res.tV, i * 3, 3); gl.uniform4f(P.u.uV, C.ro, Math.sin(el), Math.cos(el), i ? R + 7 : R); tri(); } }

  const glareNow = () => (C.vis > 1e-5 ? (0.35 + 0.65 * C.vis) * (1 - sm(0, 0.14, st.day)) : 0);
  function common(P) {
    const u = P.u, t = C.tan; gl.uniform4f(u.uCam, (2 * t * C.asp) / W, (2 * t) / H, (W * (1 + st.sx)) / 2, (H * (1 + st.sy)) / 2);
    m9[0] = C.X[0]; m9[1] = C.X[1]; m9[2] = C.X[2]; m9[3] = C.Y[0]; m9[4] = C.Y[1]; m9[5] = C.Y[2]; m9[6] = -C.F[0]; m9[7] = -C.F[1]; m9[8] = -C.F[2]; gl.uniformMatrix3fv(u.uV2L, false, m9);
    for (let i = 0; i < 3; i++) { m9[i] = C.E[i]; m9[i + 3] = C.N[i]; m9[i + 6] = C.U[i]; } gl.uniformMatrix3fv(u.uL2E, false, m9);
    gl.uniform3fv(u.uSun, C.sun); gl.uniform4f(u.uGeo, C.ro, C.alt * (C.ro + C.rb), (2 * t) / H, st.day); const g0 = st.body === "moon" ? 1 : 1.22; gl.uniform3f(u.uSunE, SUN[0] * g0, SUN[1] * g0, SUN[2] * g0); gl.uniform1f(u.uExp, expo()); gl.uniform1f(u.uDim, C.dim);
    gl.uniform4f(u.uDisc, C.vis, 1 - sm(0, 0.14, st.day), glareNow(), limbView()); gl.uniform3f(u.uSunCol, C.sc[0] ** 0.5, C.sc[1] ** 0.5, C.sc[2] ** 0.5); gl.uniform3fv(u.uGlareL, C.glare);
    const m = st.moonInSky, a = 0.00452 * m.size; gl.uniform4f(u.uMoonS, m.on && slot.moon ? 1 : 0, Math.cos(a), Math.sin(a), 2.2); gl.uniform3fv(u.uMoonL, C.moon); gl.uniform3fv(u.uMoonN, C.moonN);
  }
  const m9 = new Float32Array(9), f16 = new Float32Array(16), g16 = new Float32Array(16), h16 = new Float32Array(16);
  const boxU = (loc, b) => gl.uniform4f(loc, b[0] * D, b[1] * D, 1 / ((b[2] - b[0]) * D), 1 / ((b[3] - b[1]) * D));
  const active = [];
  function drawEarth(now) {
    const ds = active; ds.length = 0; for (const d of st.drape) if ((d.opacity ?? 1) > 0 && ds.length < 4 && drapeTex(d).t) ds.push(d); const n = ds.length; let P = res.earth[n ? 4 : 0]; if (drapes.size) tidy(now);
    if (!P) { if (P === undefined) { res.earth[4] = null; const my = gen; linked(program(VS, EARTH({ phone: tier === "phone", drape: 4 }) + MOONSKY + EARTH_MAIN(4))).then((p) => { if (my === gen) { res.earth[4] = p; dirty = true; tell("changed"); } }).catch((e) => e.message !== "lost" && console.error(e)); } P = res.earth[0]; }
    viewTable(); onto(); gl.useProgram(P.p); common(P); const u = P.u, B = res.black;
    const g = slot.dayG, c = slot.clG, a = slot.dayA, ca = slot.clA, t = slot.dayT, ct = slot.clT, f = (s) => fade(s, now); animating = false; for (const k in slot) if (fade(slot[k], now) < 1) animating = true;
    bind(P, "uView", 0, res.tV); bind(P, "uStrip", 1, res.tS); bind(P, "uNoise", 2, res.tN); bind(P, "uCity", 14, res.tC); bind(P, "uDayG", 3, g?.t || B); bind(P, "uClG", 4, c?.t || B); bind(P, "uDayA", 5, a?.t || B); bind(P, "uClA", 6, ca?.t || B); bind(P, "uDayT", 7, t?.t || B); bind(P, "uClT", 8, ct?.t || B); bind(P, "uMoonT", 9, slot.moon?.t || B);
    boxU(u.uBA, a?.box || [100, 5, 145, 45]); boxU(u.uBT, t?.box || [119, 21, 123, 26]);
    gl.uniform4f(u.uFA, f(a), f(ca), 1 / ((a?.feather || 2) * D), ca ? ((ca.box[2] - ca.box[0]) * 111.2) / ca.t.w : 1); gl.uniform4f(u.uFT, f(t), f(ct), 1 / ((t?.feather || 0.3) * D), ct ? 445 / ct.t.w : 1); gl.uniform3f(u.uRes, 40030 / (c?.lights || 2048), 5005 / (ca?.lights || 4096), 0.46);
    gl.uniform4f(u.uLod, 40030 / (g?.t.w || 1), 40030 / (c?.t.w || 1), 2 ** ((g?.lod || 0) * (1 - f(g))), 2 ** ((c?.lod || 0) * (1 - f(c))));
    const d = st.day, nk = 1 / Math.max(1, expo() / 1.6); gl.uniform4f(u.uK, st.clouds, st.cloudDrift * D, st.lights * nk ** 0.8 * (1 - sm(0.05, 0.6, d)), st.glint * (1 - 0.6 * d)); gl.uniform4f(u.uK2, st.airglow * nk * (1 - d), st.moonlight * nk, [1, 1, 2, T.view][q], [3, 4, T.shadow, T.shadow][q]);
    { const m = st.moonlight * nk; gl.uniform3f(u.uMoonE, 0.05 * m, 0.064 * m, 0.09 * m); } const ml = st.moonInSky.on ? C.moon : MLD; gl.uniform3fv(u.uMoonL2, ml);
    if (n && P !== res.earth[0]) { g16.fill(0); f16.fill(1); h16.fill(0); for (let i = 0; i < 4; i++) { g16[i * 4] = 2; g16[i * 4 + 2] = 1; bind(P, "uD" + i, 10 + i, B); } ds.forEach((x, i) => { const b = x.bbox,
        o = i * 4; bind(P, "uD" + i, 10 + i, drapeTex(x).t); f16[o] = b[0] * D; f16[o + 1] = b[1] * D; f16[o + 2] = 1 / ((b[2] - b[0]) * D); f16[o + 3] = 1 / ((b[3] - b[1]) * D); g16[o] = x.from ?? 0; g16[o + 1] = x.to ?? 1; g16[o + 2] = 1 / Math.max(x.feather ?? 0.02, 1e-3); g16[o + 3] = x.axis === "ew" ? 1 : 0; const k = x.tint || [1, 1, 1]; h16[o] = k[0]; h16[o + 1] = k[1]; h16[o + 2] = k[2]; h16[o + 3] = (x.opacity ?? 1) * (x.above ? -1 : 1); }); gl.uniform4fv(u.uDB, f16); gl.uniform4fv(u.uDK, g16); gl.uniform4fv(u.uDT, h16); }
    tri(); return true;
  }
  const MLD = nrm([0.35, 0.3, 0.8]);
  function drawStars() {
    if (!res.starN || st.stars <= 0 || st.day >= 0.25) return; const P = res.star, u = P.u; gl.useProgram(P.p);
    // equatorial -> Earth-fixed (or Moon-fixed, any orientation is right there) -> local -> view
    const c = Math.cos(C.gmst), s = Math.sin(C.gmst), e = tmp, a = tr; for (let j = 0; j < 3; j++) { e[0] = j === 0 ? c : j === 1 ? s : 0; e[1] = j === 0 ? -s : j === 1 ? c : 0; e[2] = j === 2 ? 1 : 0; toL(e, a); m9[j * 3] = a[0]; m9[j * 3 + 1] = a[1]; m9[j * 3 + 2] = a[2]; } gl.uniformMatrix3fv(u.uQ2L, false, m9);
    m9[0] = C.X[0]; m9[1] = C.X[1]; m9[2] = C.X[2]; m9[3] = C.Y[0]; m9[4] = C.Y[1]; m9[5] = C.Y[2]; m9[6] = -C.F[0]; m9[7] = -C.F[1]; m9[8] = -C.F[2]; gl.uniformMatrix3fv(u.uV2L, false, m9);
    gl.uniform4f(u.uP, C.tan * C.asp, C.tan, st.sx, st.sy); gl.uniform4f(u.uG, C.ro, C.rb, st.body === "moon" ? 0 : 1, H / 900); const m = st.moonInSky; gl.uniform4f(u.uM, C.moon[0], C.moon[1], C.moon[2], m.on ? Math.cos(0.0046 * m.size) : 2);
    { const g = st.body === "moon" ? 1 : 1.22, s = C.sc; gl.uniform3fv(u.uSun, C.sun); gl.uniform3f(u.uSunE, SUN[0] * g, SUN[1] * g, SUN[2] * g); gl.uniform1f(u.uExp, expo()); gl.uniform4f(u.uGl, C.glare[0], C.glare[1], C.glare[2], glareNow() * (0.2126 * Math.sqrt(s[0]) + 0.7152 * Math.sqrt(s[1]) + 0.0722 * Math.sqrt(s[2]))); bind(P, "uView", 0, res.tV); }
    gl.uniform2f(u.uB, st.stars * starLevel() * (1 - sm(0, 0.25, st.day)), st.starFade > 0 ? (2 * st.starFade) / Math.max(cssH, 1) : 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(res.starV); gl.drawArrays(gl.POINTS, 0, res.starN); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  function starLevel() { // the eye closes when the bright side of the globe fills the picture
    const cap = Math.acos(C.rb / C.ro) / D, el = Math.asin(clamp(C.sun[2], -1, 1)) / D, lit = sm(-cap * 0.9, cap * 0.2 + 12, el); return mix(1, 0.32, lit);
  }
  function drawMoon(now) {
    const P = res.moonP; if (!P || !slot.moonH || !slot.moon || !slot.crater) return false; onto(); gl.useProgram(P.p); common(P);
    bind(P, "uStrip", 1, res.tS); bind(P, "uMoonT", 9, slot.moon.t); bind(P, "uH", 2, slot.moonH.t); bind(P, "uCr", 3, slot.crater.t); const f = slot.moonPH, fd = fade(f, now, 1500); animating = false; for (const k in slot) if (fade(slot[k], now, 1500) < 1) animating = true; bind(P, "uPH", 5, f?.t || res.black); bind(P, "uPC", 6, slot.moonPC?.t || res.black); boxU(P.u.uPB, f?.box || [0, 0, 1, 1]); gl.uniform4f(P.u.uPI, fd, 1 / ((f?.feather || 2) * D), f ? ((f.box[3] - f.box[1]) * 30.32) / f.t.h : 1, 0); gl.uniform4f(P.u.uQ, [[24, 28, 32, 38], [24, 28, 34, 44], [24, 30, 40, 60]][T.march][q], [[5, 6, 7, 9], [6, 7, 9, 11], [6, 8, 12, 18]][T.march][q], slot.moonH.t.w, st.lights); tri(); return true;
  }
  // ---------------------------------------------------------------- quality: lowered when the graphics chip is too slow, raised again after some seconds with room to spare
  let slow = 0, fast = 0, stuck = 0, late = 0, beat = 17, lastCall = 0, drew = false, top = q, raised = -1e9, ban = 8000, freeAt = 0;
  const auto = () => opts.auto !== false && readyAt;
  const calm = () => { slow = fast = stuck = 0; };
  function lower(steps = 1) { const now = performance.now(); calm(); if (q < 1) return; ban = now - raised < 15000 ? Math.min(ban * 2, 240000) : 8000; freeAt = now + ban; stats.lowered = (stats.lowered || 0) + 1; setQ(Math.max(0, q - steps)); }
  function judge(isSlow, isFast, limit) { slow = isSlow ? slow + 1 : Math.max(0, slow - 0.5); fast = isFast ? fast + 1 : Math.max(0, fast - 8); if (slow > limit) lower(); else if (fast > 240 && q < top && performance.now() > freeAt) { calm(); raised = performance.now(); stats.raised = (stats.raised || 0) + 1; setQ(q + 1); } }
  function poll(now) {
    const x = res.timer; if (!x) return;
    while (res.queries.length) {
      const k = res.queries[0]; if (!gl.getQueryParameter(k, gl.QUERY_RESULT_AVAILABLE)) break; res.queries.shift(); const bad = gl.getParameter(x.GPU_DISJOINT_EXT), ms = gl.getQueryParameter(k, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(k); if (bad) continue;
      stats.gpu = stats.gpu ? stats.gpu * 0.85 + ms * 0.15 : ms; stats.last = ms;
      if (auto() && now - uploaded > 500) { if (ms > 60) { if (++stuck > 3) lower(2); } else { stuck = 0; judge(ms > 25 || (ms > 13 && late > 0.25), q < top && ms * (SCALE[q + 1] / SCALE[q]) ** 2 < 8, 25); } }
    }
  }
  // without GPU timers: compare frames that follow each other with the rhythm of the display, which shows whenever nothing is drawn (a phone that saves power runs at 30 Hz)
  function pace(now, drawing) {
    const d = now - lastCall; lastCall = now; if (d <= 0) return; if (d > 200) { if (drew && drawing && d < 2500 && !document.hidden && auto() && !res.timer) { if (++stuck > 2) lower(2); } else calm(); return; }
    if (!drew) beat = mix(beat, clamp(d, 4, 34), 0.3); else if (d < beat) beat = mix(beat, Math.max(d, 4), 0.1);
    if (!drawing || !drew || now - uploaded < 500) return;
    late += ((d > Math.max(beat * 1.35, beat + 5) ? 1 : 0) - late) * 0.06; // share of late frames. A chip that saves power also shows long times, but then no frame is late
    if (res.timer || !auto()) return;
    stuck = 0; judge(d > Math.max(beat * 1.6, beat + 8), d < Math.max(beat * 1.35, beat + 5), 45);
  }
  let shown = "", near = false, failAt = 0, discJob = null; // near: the Moon landscape marches a height field in every pixel, so a little less resolution on dense screens
  const can = (b) => !!res && !!readyAt && (b === "moon" ? !!(res.moonP && slot.moonH && slot.moon && slot.crater) : !!(res.earth[0] && slot.dayG && slot.clG));
  function render(force) {
    if (lost || dead || cssW < 1 || cssH < 1 || !res || !res.go) return false;
    const now = performance.now(), b = st.body; poll(now);
    if (!jobs[b] && now > failAt) want1(b).then(refine).catch((e) => { if (e.message !== "lost") { failAt = performance.now() + 10000; console.warn("space:", e.message); } });
    if (st.moonInSky.on && b !== "moon" && !slot.moon && !discJob && readyAt) { const my = gen; discJob = moonDisc(my).then(() => { dirty = true; tell("changed"); }).catch((e) => e.message !== "lost" && console.warn("space: moon", e.message)).finally(() => { if (my === gen) discJob = null; }); }
    if (now - looked > 250) { looked = now; refine(); }
    // nothing is touched before the picture of this body is complete: until then the canvas keeps what it shows
    const go = (force || dirty || animating) && can(b); pace(now, go); if (!go) { drew = false; return false; }
    dirty = false; const nr = b === "moon" && st.cam.alt < 2000; if (nr !== near) { near = nr; size(); }
    if (nextW !== W || nextH !== H) { canvas.width = W = nextW; canvas.height = H = nextH; } camera();
    const x = res.timer, k = x && res.queries.length < 6 ? gl.createQuery() : null; if (k) gl.beginQuery(x.TIME_ELAPSED_EXT, k);
    if (b === "moon") drawMoon(now); else drawEarth(now); drawStars(); drawVeil(now); if (k) { gl.endQuery(x.TIME_ELAPSED_EXT); res.queries.push(k); }
    shown = b; drew = true; stats.draws++; return true;
  }
  // two pictures drawn to the end: if even the lowest quality takes longer than an eighth of a second, the still picture is better
  function tooSlow() {
    if (opts.software || opts.auto === false || cssW < 1) return false; const px = new Uint8Array(4), t = () => { const a = performance.now(); render(true); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a; };
    t(); stats.first = t(); if (stats.first < 120) return false; setQ(0); t(); if (t() < 120) return false; fail(new Error("slow")); return true;
  }
  function fail(e) { api.error = e; readyFail(e); api.dispose(); }
  function size() { const k = Math.min(dpr, T.dpr) * SCALE[q] * (near && dpr > 1.2 ? 0.82 : 1); stats.scale = k; nextW = Math.min(MAXT, Math.max(2, Math.round(cssW * k))); nextH = Math.min(MAXT, Math.max(2, Math.round(cssH * k))); if (nextW !== W || nextH !== H) dirty = true; }
  // the canvas itself is changed together with the next picture, so that it is never empty
  function resize(w, h, r = devicePixelRatio || 1) { if (w !== cssW || h !== cssH) { camOld = true; calm(); } cssW = w; cssH = h; dpr = r; if (w >= 1 && h >= 1) size(); return api; }
  function setQ(n) { if (n !== q) { q = n; if (cssW) size(); dirty = true; } }
  function quality(n) { if (n === undefined) return q; top = clamp(Math.round(n), 0, 3); calm(); setQ(top); return api; }
  function merge(a, b) {
    for (const k in b) {
      const v = b[k], o = a[k]; if (v === undefined) continue; if (a === st && k === "body" && v !== o) camOld = true;
      if (k === "sun" && a === st) { const n = st.sun; if (v.date != null) { if (n.date !== +v.date) { st.sun = { date: +v.date }; dirty = camOld = true; } } else { const az = v.az ?? n.az ?? 140, el = v.el ?? n.el ?? 45; if (n.date != null) st.sun = { az, el }; else if (n.az !== az || n.el !== el) { n.az = az; n.el = el; } else continue; dirty = camOld = true; if (!api.calm) moved = performance.now(); } }
      else if (Array.isArray(v)) { if (JSON.stringify(v) !== JSON.stringify(o)) { a[k] = v.map((x) => ({ ...x })); dirty = true; } }
      else if (v && typeof v === "object" && o && typeof o === "object") merge(o, v); else if (v !== o) { a[k] = v; dirty = camOld = true; if (!api.calm) moved = performance.now(); }
    }
  }
  let lostTimer = 0;
  const onLost = (e) => { e.preventDefault(); lost = true; gen++; tell("lost"); clearTimeout(lostTimer); lostTimer = setTimeout(() => { if (lost) readyFail(new Error("lost")); }, 5000); };
  const onBack = () => { lost = false; clearTimeout(lostTimer); W = H = 0; if (cssW) size(); canvas.addEventListener("space:ready", () => tell("restored"), { once: true }); init().catch((e) => e.message !== "lost" && console.error(e)); };
  canvas.addEventListener("webglcontextlost", onLost); canvas.addEventListener("webglcontextrestored", onBack); addEventListener("scroll", onScroll, { passive: true, capture: true });
  const api = { set(x) { merge(st, x); return api; }, state: st, resize, render, frame, project, unproject, sky, skyAt, ready, quality, stats, tier, gl, hold: false, calm: false, fine: true, get _res() { return res; }, get shown() { return shown; }, get busy() { return !!refining || !!discJob || animating || !can(st.body); },
    /** fetches and builds the maps of "earth" or "moon" ahead of time; resolves when that body can be drawn */
    async preload(b) { while (!res?.go && !dead) await new Promise((r) => setTimeout(r, 30)); return want1(b); },
    dispose() { if (dead) return; dead = true; gen++; clearTimeout(lostTimer); clearTimeout(lateJob); readyFail(new Error("lost")); canvas.removeEventListener("webglcontextlost", onLost); canvas.removeEventListener("webglcontextrestored", onBack); removeEventListener("scroll", onScroll, { capture: true }); gl.getExtension("WEBGL_lose_context")?.loseContext(); } };
  if (opts.state) merge(st, opts.state);
  init().catch((e) => { if (e.message !== "lost" && !dead) { console.error(e); api.error = e; readyFail(e); } });
  return api;
}
