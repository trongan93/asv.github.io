// Figure "quantise": a tiny network looks for water with fewer and fewer bits per weight (_includes/figures/quantise.html).
//
// The network was trained for this page (_tools/quantise/README.md: data, teacher, scores). It sees the picture as the visitor does: three colours, 8 bits.
// Seven layers, 6,896 weights. Down to a quarter of the size, up again twice, each time joined with what an earlier layer knows ("^" = twice as large).
// It runs in WebGL2: four channels in one texture, one pass for each layer, weights in a uniform block, so new weights need no new shader.
// Quantised: the weights of a layer go to the nearest of 2^bits - 1 even steps between -max and +max of that layer. The 73 offsets stay as they are.

import { canvas, tokens } from "../parts/figure.js";

const { min, max, abs, round, ceil, floor } = Math;
const N = 512, BITS = [32, 16, 8, 6, 5, 4, 3, 2], FIRST = 4;
const LAYERS = [
  { x: ["in"], i: 3, o: 8, k: 3, s: 1, d: 1, n: 512 },
  { x: ["0"], i: 8, o: 12, k: 3, s: 2, d: 1, n: 256 },
  { x: ["1"], i: 12, o: 16, k: 3, s: 2, d: 1, n: 128 },
  { x: ["2"], i: 16, o: 16, k: 3, s: 1, d: 2, n: 128 },
  { x: ["^3", "1"], i: 28, o: 12, k: 1, s: 1, d: 1, n: 256 },
  { x: ["^4", "0"], i: 20, o: 8, k: 3, s: 1, d: 1, n: 512 },
  { x: ["5"], i: 8, o: 1, k: 1, s: 1, d: 1, n: 512 },
];
const clamp = (x, a, b) => min(max(x, a), b), chance = (z) => 1 / (1 + Math.exp(-z));

// weights and offsets as they are in the file, layer after layer: out, in, row, column
function unpack(buffer) {
  let at = 0;
  return LAYERS.map((l) => { const n = l.o * l.i * l.k * l.k, w = new Float32Array(buffer, at, n), b = new Float32Array(buffer, at + n * 4, l.o); at += (n + l.o) * 4; return { w, b, top: w.reduce((m, v) => max(m, abs(v)), 0) }; });
}
const snap = (w, top, bits) => { if (bits > 24) return w; const step = top / (2 ** (bits - 1) - 1); return w.map((v) => round(v / step) * step); };

// ---- the network, and the picture with its answer on it
const VERTEX = "#version 300 es\nvoid main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }";
const HEAD = "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n";
const groups = (n) => ceil(n / 4);

function layerShader(l) {
  const inputs = l.x.flatMap((name, j) => { const c = l.x.length === 1 ? l.i : name[0] === "^" ? LAYERS[name[1]].o : l.i - LAYERS[l.x[0][1]].o; return Array.from({ length: groups(c) }, (_, g) => ({ name, up: name[0] === "^", id: `a${j}${g}` })); });
  const out = groups(l.o), taps = l.k * l.k, last = l === LAYERS.at(-1);
  let body = "";
  for (let t = 0; t < taps; t++) {
    const x = l.k === 3 ? (t % 3) - 1 : 0, y = l.k === 3 ? floor(t / 3) - 1 : 0;
    inputs.forEach((a, i) => {
      const q = `p * ${l.s} + ivec2(${x * l.d}, ${y * l.d})`;
      body += a.up ? `v = texture(${a.id}, (vec2(clamp(p + ivec2(${x}, ${y}), ivec2(0), ivec2(${l.n - 1}))) + .5) / ${l.n}.);` : `v = texelFetch(${a.id}, clamp(${q}, ivec2(0), ivec2(${l.n * l.s - 1})), 0);`;
      if (a.name === "in") body += "v = vec4((v.rgb - .4) * 4., 0);";            // the same line as in the training
      for (let o = 0; o < out; o++) body += `r${o} += m[${(o * inputs.length + i) * taps + t}] * v;`;
      body += "\n";
    });
  }
  const rs = Array.from({ length: out }, (_, o) => o);
  return { inputs, source: `${HEAD}${inputs.map((a) => `uniform sampler2D ${a.id};`).join("")}
layout(std140) uniform W { mat4 m[${out * inputs.length * taps}]; vec4 b[${out}]; };
${rs.map((o) => `layout(location = ${o}) out vec4 o${o};`).join("")}
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 v; ${rs.map((o) => `vec4 r${o} = b[${o}];`).join("")}
${body}${rs.map((o) => (last ? `o${o} = r${o};` : `o${o} = max(r${o}, 0.);`)).join("")} }` };
}
// the answer in two bytes, for the numbers under the picture
const CODE = `${HEAD}uniform sampler2D z; out vec4 o; void main() { float v = clamp(texelFetch(z, ivec2(gl_FragCoord.xy), 0).r / 32. + .5, 0., 1.) * 65535.; o = vec4(floor(v / 256.) / 255., mod(floor(v), 256.) / 255., 0, 1); }`;
// picture, water, shore line, and in warm light what has changed against 32 bits
const SHOW = `${HEAD}uniform sampler2D pic, ref, now, old; uniform vec2 size; uniform float bare, flash; out vec4 o;
float fill(float z) { return clamp(z / max(fwidth(z), 1e-4) + .5, 0., 1.); }
void main() {
  vec2 u = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  vec3 c = texture(pic, u).rgb; float zn = texture(now, u).r, zr = texture(ref, u).r, zo = texture(old, u).r;
  float wn = fill(zn), wr = fill(zr), grey = dot(c, vec3(.3, .59, .11));
  vec3 d = mix(vec3(grey), c, .8) * .64;
  d = mix(d, vec3(.17, .46, .69), wn * .6) + vec3(.04, .08, .11) * wn * grey;
  d = mix(d, vec3(.70, .87, 1.), .8 * (1. - smoothstep(.45, 1.25, abs(zn) / max(fwidth(zn), 1e-4))));
  float changed = abs(wn - wr), fresh = changed * (1. - abs(fill(zo) - wr));
  d = mix(d, mix(vec3(1., .76, .44), vec3(1., .97, .90), flash * fresh), changed);
  o = vec4(mix(d, c, bare), 1);
}`;

function network(surface, picture, layers) {
  const gl = surface.getContext("webgl2", { alpha: false, antialias: false, depth: false });
  if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) throw new Error("no WebGL2 with half floats");
  const program = (source) => {
    const p = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, source]]) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); }
    gl.linkProgram(p);
    return p;
  };
  const texture = (n, inside = gl.RGBA16F, kind = gl.HALF_FLOAT) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, inside, n, n, 0, gl.RGBA, kind, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const target = (textures) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); textures.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return f; };
  const names = (p, list) => { gl.useProgram(p); list.forEach((name, i) => gl.uniform1i(gl.getUniformLocation(p, name), i)); };
  gl.bindVertexArray(gl.createVertexArray());

  const input = texture(N, gl.RGBA8, gl.UNSIGNED_BYTE);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  const steps = LAYERS.map((l, j) => {
    const { inputs, source } = layerShader(l), p = program(source), last = j === LAYERS.length - 1, made = last ? [] : Array.from({ length: groups(l.o) }, () => texture(l.n)), taps = l.k * l.k, buffer = gl.createBuffer();
    names(p, inputs.map((a) => a.id)); gl.uniformBlockBinding(p, gl.getUniformBlockIndex(p, "W"), 0);
    // where weight [out, in, tap] stands in the block: a matrix for each group of four in, four out and tap
    const block = new Float32Array((groups(l.o) * inputs.length * taps * 4 + groups(l.o)) * 4), first = l.x[0][0] === "^" ? LAYERS[l.x[0][1]].o : l.i, place = new Int32Array(l.o * l.i * taps);
    for (let o = 0; o < l.o; o++) for (let i = 0; i < l.i; i++) for (let t = 0; t < taps; t++) { const g = i < first ? i >> 2 : groups(first) + ((i - first) >> 2), c = (i < first ? i : i - first) & 3; place[(o * l.i + i) * taps + t] = (((o >> 2) * inputs.length + g) * taps + t) * 16 + c * 4 + (o & 3); }
    layers[j].b.forEach((v, o) => (block[block.length - groups(l.o) * 4 + o] = v));
    return { l, p, inputs, made, place, block, buffer, frame: last ? null : target(made) };
  });
  const answers = { ref: texture(N), now: texture(N), old: texture(N) }, frames = Object.fromEntries(Object.entries(answers).map(([k, t]) => [k, target([t])]));
  const bytes = texture(N, gl.RGBA8, gl.UNSIGNED_BYTE), bytesFrame = target([bytes]), code = program(CODE), show = program(SHOW), data = new Uint8Array(N * N * 4);
  names(code, ["z"]); names(show, ["pic", "ref", "now", "old"]);
  const at = Object.fromEntries(["size", "bare", "flash"].map((k) => [k, gl.getUniformLocation(show, k)]));
  const bind = (list) => list.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
  const draw = (p, frame, w, h = w) => { gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  return {
    // one run with these weights; the answer as numbers, above 0 = water
    run(weights, into = "now") {
      const began = performance.now();
      if (into === "now") { [answers.old, answers.now] = [answers.now, answers.old]; [frames.old, frames.now] = [frames.now, frames.old]; }
      steps.forEach(({ l, p, inputs, place, block, buffer, frame }, j) => {
        const w = weights[j];
        for (let i = 0; i < w.length; i++) block[place[i]] = w[i];
        gl.bindBuffer(gl.UNIFORM_BUFFER, buffer); gl.bufferData(gl.UNIFORM_BUFFER, block, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buffer);
        bind(inputs.map((a) => (a.name === "in" ? input : steps[a.name.at(-1)].made[a.id[2]])));
        draw(p, frame ?? frames[into], l.n);
      });
      bind([answers[into]]); draw(code, bytesFrame, N);
      gl.readPixels(0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, data);
      const z = new Float32Array(N * N);
      for (let i = 0; i < z.length; i++) z[i] = ((data[i * 4] * 256 + data[i * 4 + 1]) / 65535 - .5) * 32;
      return { z, ms: performance.now() - began };
    },
    paint(bare, flash) {
      const { width: w, height: h } = surface;
      bind([input, answers.ref, answers.now, answers.old]);
      gl.useProgram(show); gl.uniform2f(at.size, w, h); gl.uniform1f(at.bare, bare); gl.uniform1f(at.flash, flash);
      draw(show, null, w, h);
    },
  };
}

export async function mount(el, { reduced, state, save }) {
  const $ = (s) => el.querySelector(s), out = Object.fromEntries([...el.querySelectorAll("[data-out]")].map((e) => [e.dataset.out, e]));
  const stage = $(".fig-stage"), slider = $(".bits-axis input"), rows = [...el.querySelectorAll("[data-layer]")], views = [...el.querySelectorAll("[name^=bits-view]")], img = stage.querySelector("img"), probe = $(".bits-probe"), ink = tokens(el), family = getComputedStyle(el).fontFamily;
  img.loading = "eager";
  const [answer] = await Promise.all([fetch(el.dataset.weights), img.decode()]);
  if (!answer.ok) throw new Error(`weights ${answer.status}`);
  const layers = unpack(await answer.arrayBuffer()), total = layers.reduce((s, l) => s + l.w.length, 0);
  const picture = await createImageBitmap(img, { colorSpaceConversion: "none" });

  // ---- the address: 3_k2-5_picture = bits, layers that keep 32 bits, bare picture
  const wish = state.split("_"), told = wish.find((s) => /^\d+$/.test(s));
  let bits = BITS.includes(+told) ? +told : FIRST, bare = wish.includes("picture"), used = !!state;
  const kept = new Set((wish.find((s) => /^k[1-7](-[1-7])*$/.test(s)) ?? "k").slice(1).split("-").filter(Boolean).map((v) => v - 1));
  const tell = () => { if (used) save([(bits !== FIRST || kept.size || bare) && String(bits), kept.size && `k${[...kept].sort().map((v) => v + 1).join("-")}`, bare && "picture"].filter(Boolean).join("_")); };

  // ---- the network; when the browser takes the context away, a new one is made at the next run
  let surface = $("[data-net]"), net = null;
  const wake = () => {
    if (net) return;
    net = network(surface, picture, layers);
    surface.addEventListener("webglcontextlost", (e) => { e.preventDefault(); net = null; const fresh = surface.cloneNode(); surface.replaceWith(fresh); surface = fresh; size.observe(fresh); }, { once: true });
    net.run(layers.map((l) => l.w)); reference = net.run(layers.map((l) => l.w), "ref").z;
  };
  let reference = null, current = null, flash = 0;
  const paint = () => { if (net && surface.width > 1) net.paint(shade, flash); };
  const size = new ResizeObserver(([e]) => { const k = min(devicePixelRatio || 1, 3), w = round(e.contentRect.width * k), h = round(e.contentRect.height * k); if (!w) return; if (surface.width !== w || surface.height !== h) { surface.width = w; surface.height = h; } paint(); });
  size.observe(surface);

  // ---- a run: which weights, how large, what changed. Results stay, so that the chart fills up as the visitor tries
  const results = new Map(), key = (b, k = kept) => `${b}:${[...k].sort()}`, bitsOf = (j, b = bits) => (kept.has(j) ? 32 : b);
  const kilobytes = (b, k = kept) => layers.reduce((s, l, j) => s + l.w.length * (k.has(j) ? 32 : b), 0) / 8192;
  let place = layers.map((l) => l.w.slice());                     // where every weight stands in the drawing now
  let from = place, goal = place, moved = 1;
  const compute = () => {
    wake();
    const weights = layers.map((l, j) => snap(l.w, l.top, bitsOf(j))), { z, ms } = net.run(weights);
    let water = 0, lost = 0, more = 0;
    for (let i = 0; i < z.length; i++) { const a = z[i] > 0, b = reference[i] > 0; if (a) water++; if (a !== b) { if (b) lost++; else more++; } }
    current = z;
    results.set(key(bits), { water: water / z.length, changed: (lost + more) / z.length, lost: lost / z.length, more: more / z.length });
    from = place.map((p) => p.slice()); goal = weights; moved = reduced ? 1 : 0; if (reduced) place = weights.map((w) => w.slice());
    flash = reduced ? 0 : 1;
    const r = results.get(key(bits)), kb = kilobytes(bits), share = r.changed * 100;
    out.water.textContent = `${(r.water * 100).toFixed(1)}%`; out.changed.textContent = `${share && share < 10 ? share.toFixed(2) : share.toFixed(share ? 1 : 0)}%`; out.kb.textContent = `${kb.toFixed(1)} KB`; out.ms.textContent = `${ms < 9.95 ? ms.toFixed(1) : round(ms)} ms`;
    slider.value = BITS.indexOf(bits);
    slider.setAttribute("aria-valuetext", `${bits} 位元，${kb.toFixed(1)} KB，${out.changed.textContent} 的像素變了 ${bits} bits, ${kb.toFixed(1)} KB, ${out.changed.textContent} of the pixels changed`);
    rows.forEach((r, j) => r.setAttribute("aria-pressed", kept.has(j)));
    ask(); go(); tell();
  };

  // ---- the weights as lines, like a spectrum: one line for every value, the higher the more weights stand there
  const spectra = canvas($(".bits-lines canvas"), (c, w, h) => {
    const tall = h / rows.length, left = 14, wide = w - 28;
    layers.forEach((l, j) => {
      const base = round((j + 1) * tall) - 11.5, high = tall - 21, n = round(wide), counts = new Uint16Array(n + 1), p = place[j], steps = bitsOf(j) > 24 ? 0 : 2 ** (bitsOf(j) - 1) - 1, own = kept.has(j);
      for (let i = 0; i < p.length; i++) counts[round((p[i] / l.top * .5 + .5) * n)]++;
      c.strokeStyle = ink.hl2; c.lineWidth = 1; c.beginPath(); c.moveTo(left, base); c.lineTo(left + n, base); c.stroke();
      if (steps && steps < 40) { c.strokeStyle = ink.low; c.beginPath(); for (let s = -steps; s <= steps; s++) { const x = round(left + (s / steps * .5 + .5) * n) + .5; c.moveTo(x, base + .5); c.lineTo(x, base + (s ? 4 : 6)); } c.stroke(); }
      c.fillStyle = own ? ink.ink : ink.ac;
      for (let x = 0; x <= n; x++) { if (!counts[x]) continue; const s = (counts[x] / p.length) ** .27; c.globalAlpha = .42 + .58 * min(1, s * 1.5); c.fillRect(left + x, base - max(2, s * high), 1, max(2, s * high)); }
      c.globalAlpha = 1;
    });
  });

  // ---- what it costs and what it saves: above the axis the size, below it the share of pixels that changed. Only what has been tried
  const axis = canvas($(".bits-axis canvas"), (c, w, h) => {
    const step = w / BITS.length, small = w < 520, line = round(h * .44), mid = line + 26, up = line - 24, down = h - mid - 34, bar = small ? 18 : 26, X = (i) => (i + .5) * step, here = BITS.indexOf(bits), none = new Set();
    c.font = `400 13px ${family}`; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.lineWidth = 1;
    c.fillStyle = ink.ac; c.globalAlpha = .1; c.fillRect(X(here) - step / 2, 0, step, h); c.globalAlpha = 1;
    BITS.forEach((b, i) => {
      const x = X(i), own = i === here, kb = kilobytes(b), tall = max(1, kb / kilobytes(32, none) * up), r = results.get(key(b)), plain = kept.size && results.get(key(b, none));
      c.fillStyle = ink.ac; c.globalAlpha = own ? 1 : .42; c.fillRect(round(x - bar / 2), line - tall, bar, tall); c.globalAlpha = 1;
      c.fillStyle = own ? ink.ink : ink.mid; if (!small || own || i === 0 || i === 7 || i === 2) c.fillText(kb.toFixed(1), x, line - 6 - tall);
      c.fillStyle = own ? ink.ink : ink.mid; c.font = `${own ? 600 : 400} ${own ? 15 : 14}px ${family}`; c.fillText(b, x, mid + 2); c.font = `400 13px ${family}`;
      const deep = (v) => (v ? max(1.5, (v / .3) ** .6 * down) : 0);                                  // small shares are drawn a little larger than they are
      if (plain) { c.strokeStyle = ink.low; c.setLineDash([2, 2]); c.strokeRect(round(x - bar / 2) + .5, mid + 13.5, bar - 1, min(down, deep(plain.changed))); c.setLineDash([]); }
      if (r) {
        const d = min(down, deep(r.changed)), v = r.changed * 100;
        c.fillStyle = "#ffc270"; c.globalAlpha = own ? 1 : .6; c.fillRect(round(x - bar / 2), mid + 13, bar, d); if (d > 1.5) { c.strokeStyle = ink.warn; c.strokeRect(round(x - bar / 2) + .5, mid + 13.5, bar - 1, max(0, d - 1)); } c.globalAlpha = 1;       // the colour of the bright pixels
        c.fillStyle = own ? ink.ink : ink.mid; if (!small || own || v >= 1) c.fillText(v ? v.toFixed(v < 10 ? 1 : 0) : "0", x, mid + 27 + max(d, plain ? min(down, deep(plain.changed)) : 0));
      } else if (!plain) { c.strokeStyle = ink.low; c.beginPath(); c.moveTo(x - 4, mid + 17.5); c.lineTo(x + 4, mid + 17.5); c.stroke(); }
    });
    // the ruler with its marker, as on every slider of the site
    c.strokeStyle = ink.hl2; c.beginPath(); c.moveTo(X(0), line + .5); c.lineTo(X(7), line + .5); c.stroke();
    c.strokeStyle = ink.low; c.beginPath(); BITS.forEach((_, i) => { c.moveTo(round(X(i)) + .5, line); c.lineTo(round(X(i)) + .5, line + 7); }); c.stroke();
    const x = round(X(here)) + .5; c.fillStyle = ink.ac; c.beginPath(); c.moveTo(x - 7, line); c.lineTo(x + 7, line); c.lineTo(x + 1, line + 8); c.lineTo(x + 1, line + 14); c.lineTo(x - 1, line + 14); c.lineTo(x - 1, line + 8); c.fill();
  });

  // ---- everything that moves
  let shade = bare ? 1 : 0, last = 0, running = 0, timer = null;
  const tick = (stamp) => {
    const dt = clamp((stamp - last) / 1000 || 0, 0, .1); last = stamp; running = 0;
    if (moved < 1) { moved = min(1, moved + dt / .46); const s = 1 - (1 - moved) ** 3; place.forEach((p, j) => { const a = from[j], b = goal[j]; for (let i = 0; i < p.length; i++) p[i] = a[i] + (b[i] - a[i]) * s; }); }
    flash = max(0, flash - dt / .7);
    const aim = bare ? 1 : 0; shade = reduced || abs(aim - shade) < .01 ? aim : shade + (aim - shade) * min(1, dt * 14);
    paint(); spectra(); axis();
    if (moved < 1 || flash > 0 || shade !== aim) go();
  };
  const go = () => { if (!running) { if (moved === 0) last = performance.now(); running = requestAnimationFrame(tick); } };

  // ---- one point: how sure the network is, with all bits and with these
  let spot = null;
  const ask = () => {
    probe.hidden = !spot || !current;
    if (probe.hidden) return;
    const i = spot.y * N + spot.x, a = chance(reference[i]) * 100, b = chance(current[i]) * 100, text = (v) => `${v > 99 ? ">99" : v < 1 ? "<1" : round(v)}%`;
    probe.style.transform = `translate(${spot.x / N * stage.clientWidth}px, ${spot.y / N * stage.clientHeight}px)`;
    probe.toggleAttribute("data-left", spot.x > N * .6); probe.toggleAttribute("data-top", spot.y > N * .8);
    out.sure.textContent = bits === 32 ? text(a) : `${text(a)} → ${text(b)}`;
  };
  const point = (e) => { const r = stage.getBoundingClientRect(); spot = { x: clamp(floor((e.clientX - r.left) / r.width * N), 0, N - 1), y: clamp(floor((e.clientY - r.top) / r.height * N), 0, N - 1) }; ask(); };
  stage.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") point(e); });
  stage.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { spot = null; ask(); } });
  stage.addEventListener("click", point);
  stage.addEventListener("keydown", (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (e.key === "Escape") spot = null; else if (d) { spot ??= { x: 160, y: 200 }; const f = e.shiftKey ? 32 : 6; spot = { x: clamp(spot.x + d[0] * f, 0, N - 1), y: clamp(spot.y + d[1] * f, 0, N - 1) }; e.preventDefault(); } else return; ask(); });

  // ---- controls
  const stop = () => { used = true; clearTimeout(timer); timer = null; };
  slider.addEventListener("input", () => { stop(); if (BITS[slider.value] === bits) return; bits = BITS[slider.value]; compute(); });
  $(".bits-axis").addEventListener("click", (e) => { if (e.target === slider) return; const r = e.currentTarget.getBoundingClientRect(), b = BITS[clamp(floor((e.clientX - r.left) / r.width * BITS.length), 0, BITS.length - 1)]; stop(); if (b !== bits) { bits = b; compute(); } });
  rows.forEach((r, j) => r.addEventListener("click", () => { stop(); if (kept.has(j)) kept.delete(j); else kept.add(j); compute(); }));
  views.forEach((v) => { v.checked = (v.value === "picture") === bare; v.addEventListener("change", () => { stop(); bare = v.value === "picture"; go(); tell(); }); });

  // the first time it is seen the bits go down by themselves, as far as the answer holds
  const down = () => { const i = BITS.indexOf(bits); if (bits <= FIRST) { timer = null; return; } bits = BITS[i + 1]; compute(); timer = setTimeout(down, 760); };
  const opening = !used && !reduced;
  if (opening) bits = 32;
  else if (!used) { for (const b of BITS.filter((b) => b > FIRST)) { bits = b; compute(); } bits = FIRST; }
  compute();

  // a graphics context is dear and the scene of the page has one or two of its own: more than two screens away, and while Explore is open, this one is given back
  let away = false;
  const root = document.documentElement, share = () => {
    if (away || "exploring" in root.dataset) { if (net) surface.getContext("webgl2").getExtension("WEBGL_lose_context")?.loseContext(); }      // the listener in wake() does the rest
    else if (!net) { wake(); net.run(goal); paint(); }
  };
  new IntersectionObserver(([e]) => { away = !e.isIntersecting; share(); }, { rootMargin: "200% 0%" }).observe(el);
  new MutationObserver(share).observe(root, { attributes: true, attributeFilter: ["data-exploring"] });
  return {
    theme() { spectra(); axis(); },
    show(yes) { if (!opening || used) return; if (yes && bits > FIRST && !timer) timer = setTimeout(down, 900); if (!yes) { clearTimeout(timer); timer = null; } },
    reset() { stop(); bits = FIRST; kept.clear(); bare = false; spot = null; views.forEach((v) => (v.checked = v.value !== "picture")); used = false; compute(); },
  };
}
