/*
  paints and drives the home-page hero.

  the scene: the Earth's limb at orbital sunrise, seen from a camera flying in
  formation with a satellite. the satellite therefore holds still in the frame
  while the ground slides by beneath it, and everything it does — scanning a
  strip, leaving image tiles behind, flagging the few worth attention — trails
  off to the left instead of leaving the screen.

  the light: the scene follows the site's light/dark switch. in light mode
  it is day — a pale sky, the sun on the horizon, a blue planet — and in dark
  mode it is night: stars, the moon, and a dark planet lit by its towns.
  switching plays the sunset or the sunrise, and the copy lying over the
  scene changes colour in step with it (see `--sun` in hero.scss).

  the story: the hero is pinned while the page scrolls through it. the lab
  name gives way to one chapter per research theme (see _includes/hero.html),
  the camera moves in or out, and the scene plays the matching illustration:

    onboard-ai          the payload's compute targets light up around the bus
    sar-fusion          cloud hides the ground; a radar beam restores the tiles
    detection-tracking  scanned tiles are screened and the targets labelled
    comms-security      a constellation relays and downlinks; a bad packet is
                        stopped at the spacecraft

  everything is drawn on one 2d canvas, each frame, with no libraries and no
  image assets: even the ground is made here, from noise, when the page
  opens. the scene is light or dark with the page; in auto mode it follows
  the real sky, with the sun and moon where they are at this hour (see
  _scripts/dark-mode.js). the loop stops whenever the hero is off screen or
  the tab is hidden.
  visitors who ask for reduced motion get a single still frame and an
  unpinned page.
*/

{
  const TAU = Math.PI * 2;
  const FONT = (size) => `600 ${size}px "Space Grotesk", "Barlow", system-ui, sans-serif`;

  // the ground texture: a strip a third of the way round the planet, which
  // then repeats, reaching in from the limb by a share of the radius
  const TEX_W = 2048;
  const TEX_H = 288;
  const TEX_PAD = 48;
  const TEX_SPAN = (Math.PI * 2) / 3;
  const TEX_DEPTH = 0.46;

  // labels for flagged tiles: targets the lab's projects actually look for
  const LABELS = ["VESSEL", "FLOOD", "CLOUD"];

  // camera per view: the intro, then one per chapter. `zoom` scales the
  // planet, `craft` the satellite, and `x` is where the satellite sits across
  // a wide screen (on a phone it is always centred).
  const VIEWS = {
    intro: { zoom: 1, craft: 1.7, x: 0.5 },
    "onboard-ai": { zoom: 1.4, craft: 3.8, x: 0.68 },
    "sar-fusion": { zoom: 1.15, craft: 2.1, x: 0.7 },
    "detection-tracking": { zoom: 1.2, craft: 1.9, x: 0.7 },
    "comms-security": { zoom: 0.82, craft: 1.4, x: 0.75 },
  };

  // the scene's colours, each given twice: by night, then by day
  const PALETTE = {
    skyTop: [[4, 7, 13], [244, 249, 255]],
    skyLow: [[5, 11, 22], [188, 220, 250]],
    ink: [[255, 255, 255], [15, 27, 45]], // lines and lettering on the sky
    line: [[130, 215, 255], [10, 95, 158]],
    spark: [[220, 245, 255], [8, 75, 125]],
    beam: [[130, 215, 255], [40, 130, 220]],
    glow: [[170, 225, 255], [70, 150, 235]],
    amber: [[255, 198, 115], [176, 88, 6]], // lettering
    radar: [[255, 190, 100], [232, 142, 28]],
    flag: [[255, 190, 100], [255, 216, 112]], // drawn on the ground
    tile: [[120, 205, 250], [255, 255, 255]],
    clear: [[120, 225, 255], [255, 255, 255]],
    veil: [[226, 232, 242], [198, 214, 234]],
    cloud: [[236, 242, 250], [255, 255, 255]],
    red: [[255, 104, 104], [205, 40, 40]],
    panel: [[9, 18, 33], [255, 255, 255]], // behind labels
  };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  // a colour part-way between two [r, g, b, a] colours
  const blend = (from, to, t) =>
    `rgba(${Math.round(lerp(from[0], to[0], t))}, ${Math.round(
      lerp(from[1], to[1], t)
    )}, ${Math.round(lerp(from[2], to[2], t))}, ${lerp(from[3], to[3], t)})`;
  // repeatable pseudo-random number in 0..1 for any number
  const hash = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // smooth noise in three dimensions, and several octaves of it summed
  const lattice = (x, y, z) => {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const noise = (x, y, z) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const xf = x - xi;
    const yf = y - yi;
    const zf = z - zi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const w = zf * zf * (3 - 2 * zf);
    const near = lerp(
      lerp(lattice(xi, yi, zi), lattice(xi + 1, yi, zi), u),
      lerp(lattice(xi, yi + 1, zi), lattice(xi + 1, yi + 1, zi), u),
      v
    );
    const far = lerp(
      lerp(lattice(xi, yi, zi + 1), lattice(xi + 1, yi, zi + 1), u),
      lerp(lattice(xi, yi + 1, zi + 1), lattice(xi + 1, yi + 1, zi + 1), u),
      v
    );
    return lerp(near, far, w);
  };
  const fbm = (x, y, z, octaves) => {
    let sum = 0;
    let weight = 0.5;
    let total = 0;
    for (let o = 0; o < octaves; o++) {
      sum += weight * noise(x, y, z);
      total += weight;
      x *= 2.03;
      y *= 2.03;
      z *= 2.03;
      weight *= 0.5;
    }
    return sum / total;
  };

  // small seeded generator, so the sky looks the same on every visit
  const seeded = (seed) => () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const init = () => {
    const hero = document.querySelector(".hero");
    const stage = hero?.querySelector(".hero-stage");
    const canvas = stage?.querySelector(".hero-canvas");
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;

    const intro = stage.querySelector(".hero-intro");
    const cue = stage.querySelector(".hero-scroll");
    const chapters = [...stage.querySelectorAll(".hero-chapter")];
    const views = [
      VIEWS.intro,
      ...chapters.map((chapter) => VIEWS[chapter.dataset.chapter] ?? VIEWS.intro),
    ];

    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    // the pinned, scroll-driven version; see hero.scss for what the class does
    const live = !reduceMotion && chapters.length > 0;
    if (live) hero.classList.add("is-live");

    // --------------------------------------------------------------- state

    let W = 0; // canvas size in css pixels
    let H = 0;
    let narrow = false;
    let R0 = 0; // planet radius at zoom 1
    let alt0 = 0; // orbit height at zoom 1
    let introY = 0; // where the satellite sits under the lab name
    let introLow = 0; // …and in auto mode, lower, to let the sun and moon by
    let copyEnd = 0; // the bottom of the lab name and its buttons
    // for each view: how big the satellite is drawn, where it comes to rest
    // during the story, and where that chapter's copy ends (phones only)
    let crafts = views.map((view) => view.craft);
    let rests = views.map(() => 0);
    let ends = views.map(() => 0);
    let swath = 0; // half-width of the scanned strip, in radians
    let ground = 0; // radians per second the ground slides by
    let stars = [];
    let tiles = [];

    // recomputed every frame from the scroll position
    let weights = [1]; // how much of each view is showing; sums to 1
    let R = 0;
    let cx = 0;
    let cy = 0;
    let orbit = 0;
    let zoom = 1;
    let craft = 1;
    let satX = 0;
    let satY = 0;
    let sunX = 0; // where the light comes over the limb
    let sunY = 0;
    let bearing = 0; // the angle of that point around the planet
    let reach = 0; // half-angle of the planet that is on screen

    // light: 1 with the sun up (light mode), 0 with the moon up (dark mode).
    // `dusk` moves steadily toward the mode in force and `sun` eases it.
    const sunWanted = () => (document.documentElement.dataset.dark === "true" ? 0 : 1);
    let dusk = sunWanted();
    let sun = dusk;

    // in auto mode the scene follows the real sky, as _scripts/dark-mode.js
    // works it out: the sun and moon cross from one side to the other at
    // their true pace, the moon shows its true phase, and the light warms
    // and fails as the sun goes down. `real` eases between that and the
    // fixed sun and moon of the light and dark modes.
    const realWanted = () =>
      document.documentElement.dataset.mode === "auto" && typeof window.skyNow === "function" ? 1 : 0;
    let follow = realWanted();
    let real = follow;
    let sunBearing = 0; // where each is: angle round the planet…
    let sunHeight = 0; // …and height above the horizon, in pixels
    let moonBearing = 0;
    let moonHeight = 0;
    let moonLit = 1; // share of the moon's face in sunlight
    let moonShown = 1;
    let ember = 0; // how red the sun is, low in the sky
    let gold = 0; // warmth in the sky and on the limb around sunrise and sunset
    let depth = 1; // how far the night has fallen: the stars follow it
    let power = 1; // strength of the light on the ground

    // the palette at the current light, as "r, g, b" ready for rgba()
    const tone = {};
    let shared = null; // the light last handed to the stylesheet
    const header = document.querySelector(".site-header[data-home]");

    const setLight = () => {
      for (const [name, [night, day]] of Object.entries(PALETTE))
        tone[name] = night.map((part, i) => Math.round(lerp(part, day[i], sun))).join(", ");
      // around sunrise and sunset the whole sky takes some of the colour
      if (gold > 0.005) {
        const tint = (name, night, day, share) => {
          const [from, to] = PALETTE[name];
          tone[name] = from
            .map((part, i) =>
              Math.round(lerp(lerp(part, to[i], sun), lerp(night[i], day[i], sun), gold * share))
            )
            .join(", ");
        };
        tint("skyTop", [20, 18, 44], [232, 236, 252], 0.55);
        tint("skyLow", [64, 38, 62], [255, 212, 170], 0.62);
      }
      // the copy over the scene, and the site bar while it lies over the
      // hero, take their colours from the same value
      const value = sun.toFixed(3);
      if (value === shared) return;
      shared = value;
      hero.style.setProperty("--sun", value);
      header?.style.setProperty("--sun", value);
    };

    let time = 40; // start with a settled scene rather than an empty one
    let progress = 0; // 0 at the top of the hero, 1 when its story is told
    let lastTile = 0; // ground position of the most recent tile
    let lastFlagged = true;
    let flagCount = 0;
    const tileRandom = seeded(77);

    // strength, 0..1, of the chapter with the given id
    const strength = (id) => {
      const index = chapters.findIndex((chapter) => chapter.dataset.chapter === id);
      return index < 0 ? 0 : weights[index + 1] ?? 0;
    };

    // a point on a circle around the planet's centre; angle 0 is straight up,
    // which is where the satellite always is
    const polar = (radius, angle) => [
      cx + radius * Math.sin(angle),
      cy - radius * Math.cos(angle),
    ];

    // ------------------------------------------------------------- set-up

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = rect.width;
      H = rect.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      narrow = W <= 900;
      R0 = narrow ? Math.max(W * 1.9, 720) : Math.max(W, 1200);
      alt0 = narrow ? 62 : clamp(H * 0.12, 84, 136);
      swath = (narrow ? 26 : 38) / R0;
      ground = (narrow ? 26 : 34) / R0;

      // under the lab name the satellite takes the first clear space below
      // the copy, wherever that falls on this screen
      const copyBottom = intro ? intro.offsetTop + intro.offsetHeight : H * 0.5;
      introY = clamp(copyBottom + (narrow ? 58 : 76), H * 0.56, H * 0.8 - alt0);
      // room for the moon to pass between the two: the satellite's dish
      // stands some 20px proud, and the moon wants a little air round it
      const moon = narrow ? 19 : clamp(W * 0.021, 26, 38);
      introLow = clamp(copyBottom + 20 + moon * 2 + 18, introY, Math.max(introY, H * 0.83 - alt0));
      copyEnd = copyBottom;

      // during the story the satellite sits to the right of the chapter on a
      // wide screen. on a phone the chapter is above it instead, and runs to
      // a different length on every screen: the satellite goes below
      // wherever the copy ends, with room for what is drawn over it — and is
      // drawn smaller if that is the only way to keep the horizon in view
      crafts = views.map((view) => view.craft * (narrow ? 0.72 : 1));
      rests = views.map(() => (narrow ? H * 0.64 : H * 0.48));
      ends = views.map(() => 0);
      if (narrow && live) {
        chapters.forEach((chapter, at) => {
          const index = at + 1;
          // the compute cards stand well clear of the spacecraft; in the
          // other chapters only its dish and its name tag do
          const above = (size) =>
            chapter.dataset.chapter === "onboard-ai"
              ? Math.max(34 * size, 13 * size + 25) + 30
              : Math.max(13 * size, 7 * size + 26) + 14;
          const top = chapter.offsetTop + chapter.offsetHeight + 14;
          const floor = H - alt0 * views[index].zoom - 48;
          let size = crafts[index];
          while (size > 1.15 && top + above(size) > floor) size -= 0.05;
          crafts[index] = size;
          ends[index] = top;
          rests[index] = clamp(top + above(size), H * 0.64, Math.max(H * 0.64, floor));
        });
      }

      buildStars();
      seedTiles();
    };

    const buildStars = () => {
      const random = seeded(11);
      const count = Math.round(clamp((W * H) / 3200, 120, 620));
      stars = [];
      for (let i = 0; i < count; i++) {
        const depth = random();
        stars.push({
          x: random() * W,
          y: random() * H,
          size: 0.5 + Math.pow(depth, 5) * 1.9,
          alpha: 0.2 + random() * 0.65,
          speed: 0.4 + random() * 1.6,
          phase: random() * TAU,
        });
      }
    };

    // ----------------------------------------------------------- the ground

    // The planet's surface is a strip of texture — coastlines, deserts,
    // cloud, and by night the lights of towns — wrapped round the limb. It
    // is made here rather than loaded: fractal noise sampled on the sphere,
    // so it crowds together toward the horizon as real ground does. Making
    // it takes a few hundred milliseconds, so the work is done in slices
    // between frames and the result fades in when it is ready.

    let land = null; // { day, night }: one canvas each, once built
    let landFade = 0;
    let mix = null; // the two blended for the light in force
    let mixCtx = null;
    let mixedSun = -1;

    const buildGround = () => {
      const day = new ImageData(TEX_W, TEX_H);
      const night = new ImageData(TEX_W, TEX_H);
      const height = new Float32Array(TEX_W * TEX_H); // above the sea; <= 0 is water
      const overcast = new Float32Array(TEX_W * TEX_H);
      let row = 0;

      const paintRow = (j) => {
        // rows are evenly spaced on screen, so unevenly spaced on the sphere
        const lat = Math.acos(1 - ((j + 0.5) / TEX_H) * TEX_DEPTH);
        for (let i = 0; i < TEX_W; i++) {
          // the strip is a third of the way round, and closes on itself
          const phi = (i / TEX_W) * TAU;
          const x = Math.cos(phi) / 3;
          const y = Math.sin(phi) / 3;
          const warp = fbm(x * 2.6 + 11.3, y * 2.6 + 4.1, lat * 2.6, 2) - 0.5;
          const h =
            fbm(x * 3.2 + warp * 0.8 + 5.2, y * 3.2 + 1.7, lat * 3.2 + warp * 0.8, 5) - 0.515;
          const dry = smooth(0.44, 0.6, fbm(x * 2 + 90.1, y * 2 + 3.3, lat * 2, 2));
          const cover = smooth(
            0.55,
            0.74,
            fbm(x * 5.2 + 40.7 + warp, y * 5.2 + 7.9, lat * 6.4 + warp, 4)
          );

          let r, g, b;
          if (h <= 0) {
            const deep = smooth(0, -0.09, h);
            r = lerp(70, 24, deep);
            g = lerp(160, 84, deep);
            b = lerp(208, 158, deep);
          } else {
            const high = smooth(0.03, 0.2, h) * 0.75;
            const beach = 1 - smooth(0, 0.01, h);
            r = lerp(lerp(lerp(98, 196, dry), 150, high), 224, beach * 0.6);
            g = lerp(lerp(lerp(138, 174, dry), 134, high), 212, beach * 0.6);
            b = lerp(lerp(lerp(92, 128, dry), 118, high), 172, beach * 0.6);
          }
          const at = j * TEX_W + i;
          const k = at * 4;
          day.data[k] = lerp(r, 255, cover * 0.94);
          day.data[k + 1] = lerp(g, 255, cover * 0.94);
          day.data[k + 2] = lerp(b, 255, cover * 0.94);
          day.data[k + 3] = 255;
          night.data[k] = lerp(h <= 0 ? 5 : 16, 36, cover * 0.6);
          night.data[k + 1] = lerp(h <= 0 ? 10 : 23, 46, cover * 0.6);
          night.data[k + 2] = lerp(h <= 0 ? 21 : 35, 68, cover * 0.6);
          night.data[k + 3] = 255;
          height[at] = h;
          overcast[at] = cover;
        }
      };

      const finish = () => {
        const make = (image) => {
          const sheet = document.createElement("canvas");
          sheet.width = TEX_W + TEX_PAD;
          sheet.height = TEX_H;
          const pen = sheet.getContext("2d");
          pen.putImageData(image, 0, 0);
          return [sheet, pen];
        };
        const [daySheet, dayPen] = make(day);
        const [nightSheet, nightPen] = make(night);

        // towns: clusters of lamps in the lowlands, dimmed where cloud lies
        // over them and flattened toward the horizon like everything else.
        // drawn on a sheet of their own, which is laid over the night
        // ground twice: once blurred, for the glow, and once sharp.
        const lamps = document.createElement("canvas");
        lamps.width = TEX_W;
        lamps.height = TEX_H;
        const lampPen = lamps.getContext("2d");
        const random = seeded(5);
        for (let n = 0; n < 1500; n++) {
          const ci = Math.floor(random() * TEX_W);
          const cj = Math.floor(random() * TEX_H);
          const h = height[cj * TEX_W + ci];
          if (h <= 0 || h > 0.11) continue;
          const spread = 3 + random() * random() * 26;
          const squash = 0.3 + 0.7 * (cj / TEX_H);
          const count = 8 + Math.floor(spread * (2 + random() * 5));
          for (let m = 0; m < count; m++) {
            // three throws summed: thick at the centre, thin at the edge
            const px =
              (((ci + (random() + random() + random() - 1.5) * spread) % TEX_W) + TEX_W) % TEX_W;
            const py = cj + (random() + random() + random() - 1.5) * spread * squash;
            if (py < 0 || py >= TEX_H) continue;
            const at = Math.floor(py) * TEX_W + Math.floor(px);
            if (height[at] <= 0) continue;
            const shine = (0.25 + random() * 0.6) * (1 - overcast[at] * 0.8);
            lampPen.fillStyle = `rgba(255, ${170 + Math.floor(random() * 50)}, ${
              84 + Math.floor(random() * 60)
            }, ${shine})`;
            lampPen.fillRect(px, py, 0.8 + random() * 0.7, 0.8 + random() * 0.4);
          }
        }
        nightPen.globalCompositeOperation = "lighter";
        if ("filter" in nightPen) {
          nightPen.filter = "blur(2.5px)";
          nightPen.drawImage(lamps, 0, 0);
          nightPen.drawImage(lamps, 0, 0);
          nightPen.filter = "none";
        }
        nightPen.drawImage(lamps, 0, 0);
        nightPen.globalCompositeOperation = "source-over";

        // repeat the first columns after the last, so a slice of the strip
        // can run on past the join
        for (const [sheet, pen] of [[daySheet, dayPen], [nightSheet, nightPen]])
          pen.drawImage(sheet, 0, 0, TEX_PAD, TEX_H, TEX_W, 0, TEX_PAD, TEX_H);

        mix = document.createElement("canvas");
        mix.width = TEX_W + TEX_PAD;
        mix.height = TEX_H;
        mixCtx = mix.getContext("2d");
        land = { day: daySheet, night: nightSheet };

        // with the loop stopped there is nothing to fade it in
        if (frame === null) {
          landFade = 1;
          draw();
        }
      };

      const work = () => {
        const until = performance.now() + 7;
        while (row < TEX_H && performance.now() < until) paintRow(row++);
        if (row < TEX_H) window.setTimeout(work, 0);
        else finish();
      };
      window.setTimeout(work, 60);
    };

    // ---------------------------------------------------------------- tiles

    // tiles live in ground coordinates: `at` is the distance, in radians, the
    // ground had travelled when the satellite passed over that spot
    const emitTile = (at) => {
      const flagged = !lastFlagged && tileRandom() < 0.42;
      lastFlagged = flagged;
      tiles.push({
        at,
        flagged,
        label: flagged ? LABELS[flagCount % LABELS.length] : null,
        score: 91 + Math.floor(tileRandom() * 9), // how sure the model is, %
      });
      if (flagged) flagCount++;
    };

    // fill the strip already behind the satellite, so the first frame (and
    // the reduced-motion still) shows the whole idea
    const seedTiles = () => {
      tiles = [];
      const step = swath * 2;
      const travelled = time * ground;
      lastTile = travelled - 16 * step;
      while (travelled - lastTile >= step) {
        lastTile += step;
        emitTile(lastTile);
      }
    };

    const updateTiles = () => {
      const step = swath * 2;
      const travelled = time * ground;
      while (travelled - lastTile >= step) {
        lastTile += step;
        emitTile(lastTile);
      }
      // dropped once well off the left edge of the widest view
      tiles = tiles.filter((tile) => travelled - tile.at < 1.1);
    };

    // --------------------------------------------------------------- camera

    // how much of each view shows at a scroll position: the intro, then each
    // chapter in turn, cross-fading over a short stretch between neighbours
    const viewWeights = (p) => {
      const count = chapters.length;
      if (!live) return [1, ...chapters.map(() => 0)];
      const introEnd = 0.12;
      const span = (0.98 - introEnd) / count;
      const fade = 0.05;
      const raw = [1 - smooth(0.02, introEnd, p)];
      for (let i = 0; i < count; i++) {
        const from = introEnd + i * span;
        const to = from + span;
        const fadeIn =
          i === 0 ? smooth(0.04, introEnd + 0.02, p) : smooth(from - fade, from + fade, p);
        const fadeOut = i === count - 1 ? 1 : 1 - smooth(to - fade, to + fade, p);
        raw.push(fadeIn * fadeOut);
      }
      const total = raw.reduce((sum, value) => sum + value, 0) || 1;
      return raw.map((value) => value / total);
    };

    const frameCamera = () => {
      weights = viewWeights(progress);
      zoom = 0;
      craft = 0;
      let across = 0;
      let rest = 0;
      let copy = 0;
      weights.forEach((weight, index) => {
        zoom += weight * views[index].zoom;
        craft += weight * crafts[index];
        across += weight * views[index].x;
        if (index > 0) {
          rest += weight * rests[index];
          copy += weight * ends[index];
        }
      });

      // during the story the satellite moves aside to leave room for the
      // chapter: to the right on a wide screen, lower down on a phone
      const story = 1 - weights[0];
      satX = narrow ? W / 2 : W * across;
      const under = lerp(introY, introLow, real);
      // (the chapters' own share of the weights is `story`)
      satY = lerp(under, story > 0.001 ? rest / story : rests[1] ?? under, story);
      const copyNow = story > 0.001 ? copy / story : 0;

      R = R0 * zoom;
      orbit = R + alt0 * zoom;
      cx = satX;
      cy = satY + orbit;
      // the spacecraft breathes a little rather than sitting dead still
      satY += Math.sin(time * 0.7) * 1.5;
      reach = Math.asin(clamp((Math.max(cx, W - cx) + 20) / R, 0, 1));

      // --- the sun and moon

      // in light and dark mode they keep one bearing on the horizon as the
      // camera moves, but are never left behind off the edge of the screen
      const aside = Math.min(W * (narrow ? 0.36 : 0.3) * zoom, W * (narrow ? 0.88 : 0.92) - cx);
      const fixed = Math.asin(clamp(aside / R, 0, 0.9));
      const night = 1 - sun;
      const sunSize = narrow ? 15 : clamp(W * 0.016, 19, 28);
      const moonSize = narrow ? 19 : clamp(W * 0.021, 26, 38);
      // the sun stands clear of the horizon by day and sinks behind it as it
      // sets; the moon rises to hang well above the satellite's orbit
      sunBearing = fixed;
      sunHeight = (sunSize + 16) * sun - 90 * night;
      moonBearing = fixed;
      moonHeight = lerp(-moonSize * 1.6, alt0 * zoom * 1.9, smooth(0.15, 1, night));
      moonLit = 1;
      moonShown = Math.min(1, night * 1.6);
      ember = 0;
      gold = 0;
      depth = 1;
      power = 1;

      const sky = real > 0 ? window.skyNow() : null;
      if (sky) {
        // each crosses the clear part of the screen from left to right
        // between rising and setting, as high as its true height allows
        // (under the lab name the ends are drawn in, so that rising and
        // setting happen on the horizon rather than down in the corners)
        const left = W * (narrow ? 0.08 : lerp(0.16, 0.44, story));
        const right = W * (narrow ? 0.92 : lerp(0.84, 0.94, story));
        const peak = alt0 * zoom * 1.9;
        // under the lab name there is only a gap between the copy and the
        // satellite to pass through; later, all the sky above the satellite
        const top = 13 * craft; // how far the dish stands above the centre
        const gap = alt0 + (top + (under - copyEnd)) / 2;
        const put = (body, size) => {
          const x = lerp(left, right, clamp(body.path, -0.3, 1.3));
          const up = Math.sin(body.altitude);
          // once down, well down: nothing peeps over the horizon
          if (up <= 0) return [Math.asin(clamp((x - cx) / R, -0.95, 0.95)), peak * 4 * up];
          // (and under the lab name, never up into the copy)
          const ceiling = Math.max(gap, alt0 + (under - copyEnd) - size - 8);
          // on a phone the chapter's copy is overhead in the same way
          const room = narrow
            ? Math.max(alt0 * zoom * 0.45, satY + alt0 * zoom - copyNow - size - 8)
            : peak;
          let height = Math.min(peak * up ** 0.7, lerp(ceiling, room, story));
          // it goes over the satellite, never behind it
          const span = 34 * craft + size;
          const near = 1 - smooth(span, span + 170, Math.abs(x - satX));
          const clear = Math.min(Math.max(height, alt0 * zoom + top + size + 10), Math.max(room, height));
          height = lerp(height, lerp(gap, clear, story), near);
          return [Math.asin(clamp((x - cx) / R, -0.95, 0.95)), height];
        };
        const [sunAt, sunUp] = put(sky.sun, sunSize);
        const [moonAt, moonUp] = put(sky.moon, moonSize);
        sunBearing = lerp(sunBearing, sunAt, real);
        sunHeight = lerp(sunHeight, sunUp, real);
        moonBearing = lerp(moonBearing, moonAt, real);
        moonHeight = lerp(moonHeight, moonUp, real);
        moonLit = lerp(1, sky.moon.lit, real);
        // by day the moon is still there, pale against the sky
        moonShown = lerp(moonShown, lerp(0.42, 1, night), real);

        const high = (sky.sun.altitude * 180) / Math.PI; // degrees
        ember = real * (1 - smooth(2, 20, high));
        gold = real * (1 - smooth(3, 24, high)) * smooth(-16, -3, high);
        depth = lerp(1, smooth(-1, -14, high), real);
        // a low sun lights the ground less; so does a thin or absent moon
        const moonlight =
          0.3 + 0.7 * sky.moon.lit * smooth(-2, 8, (sky.moon.altitude * 180) / Math.PI);
        power = lerp(1, lerp(moonlight, lerp(0.6, 1, smooth(0, 18, high)), sun), real);
      }

      // the light on the planet comes from whichever of them is in charge
      bearing = clamp(lerp(moonBearing, sunBearing, sun), -reach * 0.95, reach * 0.95);
      [sunX, sunY] = polar(R, bearing);
    };

    // -------------------------------------------------------------- drawing

    const drawSky = () => {
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, `rgb(${tone.skyTop})`);
      sky.addColorStop(0.72, `rgb(${tone.skyLow})`);
      sky.addColorStop(1, `rgb(${tone.skyLow})`);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // before sunrise and after sunset the sky glows over where the sun is
      if (gold > 0.01) {
        const [gx, gy] = polar(R, clamp(sunBearing, -reach, reach));
        const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, W * 0.6);
        glow.addColorStop(0, `rgba(255, 168, 92, ${0.62 * gold})`);
        glow.addColorStop(0.3, `rgba(255, 128, 96, ${0.3 * gold})`);
        glow.addColorStop(0.65, `rgba(214, 110, 150, ${0.1 * gold})`);
        glow.addColorStop(1, "rgba(200, 110, 160, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);
      }

      // the stars come out as the sky darkens
      const dark = (1 - sun) * lerp(0.22, 1, depth);
      if (dark < 0.01) return;
      ctx.fillStyle = "#ffffff";
      for (const star of stars) {
        const twinkle = 0.65 + 0.35 * Math.sin(time * star.speed + star.phase);
        ctx.globalAlpha = star.alpha * twinkle * dark;
        ctx.fillRect(star.x, star.y, star.size, star.size);
      }
      ctx.globalAlpha = 1;
    };

    // both the sun and the moon are painted before the planet, which then
    // hides whatever part of them is below the horizon

    const drawSun = () => {
      if (sun < 0.01) return;
      const size = narrow ? 15 : clamp(W * 0.016, 19, 28);
      const [x, y] = polar(R + sunHeight, sunBearing);
      // white overhead, reddening toward the horizon
      const hue = (high, low) => high.map((part, i) => Math.round(lerp(part, low[i], ember))).join(", ");
      ctx.save();
      ctx.globalAlpha = sun;

      const warmth = ctx.createRadialGradient(x, y, 0, x, y, W * 0.36);
      warmth.addColorStop(0, `rgba(${hue([255, 240, 200], [255, 206, 150])}, 0.95)`);
      warmth.addColorStop(0.1, `rgba(${hue([255, 226, 160], [255, 170, 104])}, 0.72)`);
      warmth.addColorStop(0.38, `rgba(${hue([255, 222, 160], [255, 150, 100])}, 0.26)`);
      warmth.addColorStop(1, `rgba(${hue([255, 228, 180], [255, 150, 110])}, 0)`);
      ctx.fillStyle = warmth;
      ctx.fillRect(0, 0, W, H);

      const face = ctx.createRadialGradient(x, y, 0, x, y, size);
      face.addColorStop(0, `rgb(${hue([255, 255, 255], [255, 244, 214])})`);
      face.addColorStop(0.7, `rgb(${hue([255, 246, 216], [255, 196, 112])})`);
      face.addColorStop(1, `rgb(${hue([255, 217, 138], [255, 128, 58])})`);
      ctx.fillStyle = face;
      ctx.shadowColor = `rgba(${hue([255, 196, 96], [255, 120, 50])}, 0.95)`;
      ctx.shadowBlur = size * 1.6;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, TAU);
      ctx.fill();
      ctx.shadowBlur = 0;

      // a thin horizontal streak, the way a lens stretches a bright point
      ctx.translate(x, y);
      ctx.scale(1, 0.016);
      const streak = ctx.createRadialGradient(0, 0, 0, 0, 0, W * 0.3);
      streak.addColorStop(0, `rgba(${hue([255, 255, 255], [255, 226, 190])}, 0.9)`);
      streak.addColorStop(1, `rgba(${hue([255, 244, 220], [255, 190, 150])}, 0)`);
      ctx.fillStyle = streak;
      ctx.beginPath();
      ctx.arc(0, 0, W * 0.3, 0, TAU);
      ctx.fill();
      ctx.restore();
    };

    const drawMoon = () => {
      if (moonShown < 0.01) return;
      const night = 1 - sun;
      const size = narrow ? 19 : clamp(W * 0.021, 26, 38);
      const [x, y] = polar(R + moonHeight, moonBearing);

      const shine = night * moonLit;
      if (shine > 0.01) {
        const halo = ctx.createRadialGradient(x, y, size * 0.8, x, y, size * 7);
        halo.addColorStop(0, `rgba(190, 210, 245, ${0.3 * shine})`);
        halo.addColorStop(0.3, `rgba(120, 150, 215, ${0.1 * shine})`);
        halo.addColorStop(1, "rgba(80, 110, 190, 0)");
        ctx.fillStyle = halo;
        ctx.fillRect(x - size * 7, y - size * 7, size * 14, size * 14);
      }

      ctx.save();
      ctx.translate(x, y);

      // the part in shadow, faintly, by the light the earth throws back
      if (moonLit < 0.985 && night > 0.01) {
        ctx.fillStyle = `rgba(126, 142, 180, ${0.13 * night * moonShown})`;
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, TAU);
        ctx.fill();
      }
      if (moonLit < 0.02) {
        ctx.restore();
        return;
      }

      // the part in sunlight: the limb on the sun's side, closed by the
      // edge of the shadow, which is half an ellipse seen from here
      ctx.globalAlpha = moonShown;
      ctx.beginPath();
      if (moonLit >= 0.985) ctx.arc(0, 0, size, 0, TAU);
      else {
        const [sx, sy] = polar(R + sunHeight, sunBearing);
        const toward = Math.atan2(sy - y, sx - x);
        const bulge = size * (1 - 2 * moonLit); // + a crescent, − gibbous
        ctx.rotate(toward);
        ctx.arc(0, 0, size, -Math.PI / 2, Math.PI / 2);
        ctx.ellipse(0, 0, Math.abs(bulge), size, 0, Math.PI / 2, -Math.PI / 2, bulge > 0);
        ctx.rotate(-toward);
      }
      ctx.clip();

      // a sphere lit from the upper left
      const face = ctx.createRadialGradient(-size * 0.35, -size * 0.4, size * 0.1, 0, 0, size * 1.15);
      face.addColorStop(0, "#fbfcff");
      face.addColorStop(0.55, "#d6deee");
      face.addColorStop(1, "#8f9cb8");
      ctx.fillStyle = face;
      ctx.fillRect(-size, -size, size * 2, size * 2);

      // maria
      ctx.fillStyle = "rgba(112, 126, 158, 0.34)";
      for (const [mx, my, mr] of [
        [-0.3, -0.26, 0.3],
        [0.2, -0.38, 0.19],
        [0.36, 0.1, 0.24],
        [-0.12, 0.36, 0.2],
        [-0.52, 0.2, 0.13],
        [0.1, 0.02, 0.11],
      ]) {
        ctx.beginPath();
        ctx.arc(mx * size, my * size, mr * size, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    };

    // ------------------------------------------------- planet: ground and air

    // wraps the ground strip round the limb as a fan of thin upright slices,
    // each turned to its own angle; they overlap a little to hide the joins
    const drawGround = () => {
      if (mixedSun !== sun) {
        mixedSun = sun;
        mixCtx.globalAlpha = 1;
        mixCtx.drawImage(sun < 1 ? land.night : land.day, 0, 0);
        if (sun > 0 && sun < 1) {
          mixCtx.globalAlpha = sun;
          mixCtx.drawImage(land.day, 0, 0);
        }
      }
      const scale = canvas.width / W;
      const step = clamp(16 / R, 0.005, 0.03);
      const perRadian = TEX_W / TEX_SPAN;
      const width = R * step + 1.2;
      const shift = time * ground;
      // the ground below the horizon runs on to the bottom corners of the
      // screen, which lie further round than the limb's own ends do
      const side = Math.max(cx, W - cx) + 20;
      const round = Math.min(1.3, Math.max(reach, Math.atan2(side, Math.max(cy - H, 1))));
      for (let a = -round; a <= round + step; a += step) {
        if (cy - R * Math.cos(a) - width > H) continue; // below the screen
        const u = (((a + shift) % TEX_SPAN) + TEX_SPAN) % TEX_SPAN;
        const cos = Math.cos(a) * scale;
        const sin = Math.sin(a) * scale;
        ctx.setTransform(cos, sin, -sin, cos, cx * scale, cy * scale);
        ctx.drawImage(
          mix,
          u * perRadian,
          0,
          step * perRadian,
          TEX_H,
          -width / 2,
          -R,
          width,
          R * TEX_DEPTH
        );
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    };

    const drawEarth = () => {
      const disc = () => {
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, TAU);
      };
      const ring = (inner, outer) => {
        ctx.beginPath();
        ctx.arc(cx, cy, outer, 0, TAU);
        ctx.arc(cx, cy, inner, 0, TAU, true);
      };
      const night = 1 - sun;
      // light in the air above the limb, laid on in thin bands so that it
      // thins out upward instead of stopping at an edge
      const feather = (style, depth, strength, falloff) => {
        const bands = 26;
        ctx.fillStyle = style;
        for (let k = 0; k < bands; k++) {
          ctx.globalAlpha = strength * (1 - k / bands) ** falloff;
          ring(R - 1 + (k * depth) / bands, R + ((k + 1) * depth) / bands);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      };

      // the body: shown until the ground is ready, and below where it ends.
      // every colour here is given twice: by moonlight, then by daylight
      const body = ctx.createRadialGradient(cx, cy, R * 0.7, cx, cy, R);
      body.addColorStop(0, blend([2, 4, 9, 1], [30, 86, 160, 1], sun));
      body.addColorStop(0.72, blend([3, 7, 14, 1], [38, 104, 182, 1], sun));
      body.addColorStop(0.93, blend([5, 14, 28, 1], [56, 132, 208, 1], sun));
      body.addColorStop(1, blend([9, 26, 50, 1], [96, 168, 232, 1], sun));
      ctx.fillStyle = body;
      disc();
      ctx.fill();

      if (land) {
        drawGround();
        // the strip ends some way down: lose it in the depths before then
        const deep = ctx.createRadialGradient(
          cx, cy, R * (1 - TEX_DEPTH),
          cx, cy, R * (1 - TEX_DEPTH * 0.5)
        );
        deep.addColorStop(0, blend([2, 4, 9, 1], [30, 86, 160, 1], sun));
        deep.addColorStop(1, blend([2, 4, 9, 0], [30, 86, 160, 0], sun));
        ctx.fillStyle = deep;
        disc();
        ctx.fill();
        if (landFade < 1) {
          ctx.globalAlpha = 1 - landFade;
          ctx.fillStyle = body;
          disc();
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      // light glancing off the sea beneath the sun or moon
      const [glintX, glintY] = polar(R - 64 * zoom, bearing);
      const glintSize = 280 * zoom;
      ctx.save();
      disc();
      ctx.clip();
      ctx.translate(glintX, glintY);
      ctx.rotate(bearing);
      ctx.scale(1, 0.26);
      const glint = ctx.createRadialGradient(0, 0, 0, 0, 0, glintSize);
      glint.addColorStop(0, blend([176, 200, 244, 0.3], [255, 250, 232, 0.55], sun));
      glint.addColorStop(1, blend([176, 200, 244, 0], [255, 250, 232, 0], sun));
      ctx.globalAlpha = power;
      ctx.fillStyle = glint;
      ctx.fillRect(-glintSize, -glintSize, glintSize * 2, glintSize * 2);
      ctx.restore();

      // by night the ground falls away into the dark, away from the moon;
      // a low sun leaves the far ground in shadow in the same way, and a
      // weak light leaves more of it so
      const shade = clamp(lerp(gold * 0.75, 1, night) + (1 - power) * 0.5, 0, 1.3);
      if (shade > 0.01) {
        const dark = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, W * 0.95);
        dark.addColorStop(0, "rgba(2, 4, 9, 0)");
        dark.addColorStop(0.4, `rgba(2, 4, 9, ${0.18 * shade})`);
        dark.addColorStop(1, `rgba(2, 4, 9, ${0.5 * shade})`);
        ctx.fillStyle = dark;
        disc();
        ctx.fill();
      }

      // air seen edge-on: the ground pales toward the horizon…
      const haze = ctx.createRadialGradient(cx, cy, R - 170 * zoom, cx, cy, R);
      haze.addColorStop(0, blend([46, 96, 190, 0], [214, 234, 255, 0], sun));
      haze.addColorStop(0.72, blend([46, 96, 190, 0.1], [214, 234, 255, 0.08], sun));
      haze.addColorStop(1, blend([84, 150, 240, 0.62], [236, 246, 255, 0.62], sun));
      ctx.fillStyle = haze;
      disc();
      ctx.fill();

      // …and stands above it as a thin shell, brightest at the limb
      const thick = lerp(48, 74, sun) * zoom;
      const air = ctx.createRadialGradient(cx, cy, R, cx, cy, R + thick);
      air.addColorStop(0, blend([150, 204, 255, 0.72], [255, 255, 255, 0.95], sun));
      air.addColorStop(0.1, blend([72, 136, 240, 0.36], [178, 216, 252, 0.72], sun));
      air.addColorStop(0.45, blend([40, 92, 214, 0.1], [150, 198, 250, 0.26], sun));
      air.addColorStop(1, blend([30, 70, 190, 0], [150, 198, 250, 0], sun));
      ctx.fillStyle = air;
      ring(R, R + thick);
      ctx.fill();

      // lit from the side the sun or moon is on
      const lit = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, W * 0.5);
      lit.addColorStop(0, blend([206, 224, 255, 0.5], [255, 248, 228, 0.7], sun));
      lit.addColorStop(1, blend([206, 224, 255, 0], [255, 248, 228, 0], sun));
      feather(lit, thick * 0.9, power, 1.1);

      // at sunrise and sunset the air over that stretch of horizon burns
      if (gold > 0.01) {
        const [gx, gy] = polar(R, clamp(sunBearing, -reach, reach));
        const fire = ctx.createRadialGradient(gx, gy, 0, gx, gy, W * 0.42);
        fire.addColorStop(0, `rgba(255, 196, 120, ${0.9 * gold})`);
        fire.addColorStop(0.25, `rgba(255, 132, 70, ${0.55 * gold})`);
        fire.addColorStop(0.6, `rgba(232, 96, 110, ${0.2 * gold})`);
        fire.addColorStop(1, "rgba(200, 90, 140, 0)");
        feather(fire, thick, 1, 1.7);
      }

      // airglow: the faint green line that rides above the night horizon
      if (night > 0.02) {
        ctx.save();
        ctx.shadowColor = `rgba(130, 255, 190, ${0.8 * night})`;
        ctx.shadowBlur = 9;
        ctx.strokeStyle = `rgba(150, 255, 200, ${0.2 * night})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(cx, cy, R + 10 * zoom, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      // the limb itself
      const rim = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, W * 0.9);
      rim.addColorStop(0, blend([232, 240, 255, 0.95], [255, 255, 255, 1], sun));
      rim.addColorStop(0.2, blend([150, 186, 244, 0.6], [255, 255, 255, 0.95], sun));
      rim.addColorStop(1, blend([90, 130, 214, 0.24], [236, 246, 255, 0.8], sun));
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.4;
      disc();
      ctx.stroke();
    };

    // sar-fusion: a deck of cloud lying over the ground, hiding it
    const drawClouds = (amount) => {
      if (amount < 0.01) return;
      const gap = 0.058;
      const travelled = time * ground;
      const first = Math.floor((travelled - reach) / gap);
      const last = Math.ceil((travelled + reach) / gap);
      for (let k = first; k <= last; k++) {
        if (hash(k) < 0.18) continue;
        const angle = k * gap + (hash(k + 0.5) - 0.5) * gap * 0.6 - travelled;
        const [x, y] = polar(R + (3 + hash(k + 0.2) * 9) * zoom, angle);
        const size = (20 + hash(k + 0.7) * 22) * zoom;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.scale(1.9, 0.5);
        // three lobes to a cloud
        for (const [dx, dy, part] of [[-0.62, 0.1, 0.78], [0, -0.2, 1], [0.6, 0.12, 0.72]]) {
          const puff = ctx.createRadialGradient(dx * size, dy * size, 0, dx * size, dy * size, size * part);
          puff.addColorStop(0, `rgba(${tone.cloud}, ${0.6 * amount})`);
          puff.addColorStop(0.55, `rgba(${tone.cloud}, ${0.3 * amount})`);
          puff.addColorStop(1, `rgba(${tone.cloud}, 0)`);
          ctx.fillStyle = puff;
          ctx.beginPath();
          ctx.arc(dx * size, dy * size, size * part, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
    };

    // ----------------------------------------------------------- small parts

    const rounded = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    const circle = (x, y, r) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
    };

    // a point of light with a soft glow round it
    const spark = (x, y, r, color, alpha) => {
      if (alpha < 0.02) return;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
      glow.addColorStop(0, `rgba(${color}, ${0.55 * alpha})`);
      glow.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
      ctx.fillStyle = `rgba(${color}, ${alpha})`;
      circle(x, y, r);
      ctx.fill();
    };

    // a label: a small capsule with a status dot, a name, and optionally a
    // quieter second word. `anchor` says which end sits at x.
    const label = (x, y, text, extra, color, alpha, anchor = "left") => {
      if (alpha < 0.02) return;
      ctx.font = FONT(10);
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0.9px";
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      const textWidth = ctx.measureText(text).width;
      const extraWidth = extra ? ctx.measureText(extra).width + 7 : 0;
      const height = 20;
      const width = 9 + 9 + textWidth + extraWidth + 10;
      const left = anchor === "right" ? x - width : anchor === "centre" ? x - width / 2 : x;

      rounded(left, y - height / 2, width, height, height / 2);
      ctx.fillStyle = `rgba(${tone.panel}, ${lerp(0.66, 0.9, sun) * alpha})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${color}, ${0.45 * alpha})`;
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.fillStyle = `rgba(${color}, ${alpha})`;
      circle(left + 11, y, 2.4);
      ctx.fill();
      ctx.fillStyle = `rgba(${tone.ink}, ${0.94 * alpha})`;
      ctx.fillText(text, left + 18, y + 0.5);
      if (extra) {
        ctx.fillStyle = `rgba(${tone.ink}, ${0.5 * alpha})`;
        ctx.fillText(extra, left + 18 + textWidth + 7, y + 0.5);
      }
    };

    // a soft cone of light from a point down to a stretch of ground: nested
    // wedges, so that it is brightest along its axis and feathered at the edge
    const cone = (ox, oy, centre, half, color, strength) => {
      const [gx, gy] = polar(R, centre);
      const fade = ctx.createLinearGradient(ox, oy, gx, gy);
      fade.addColorStop(0, `rgba(${color}, ${0.2 * strength})`);
      fade.addColorStop(0.35, `rgba(${color}, ${0.075 * strength})`);
      fade.addColorStop(1, `rgba(${color}, ${0.04 * strength})`);
      ctx.fillStyle = fade;
      for (let k = 0; k < 5; k++) {
        const width = half * (1 - k * 0.18);
        const [x1, y1] = polar(R, centre - width);
        const [x2, y2] = polar(R, centre + width);
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.fill();
      }
    };

    // the stretch of ground a beam is falling on, glowing
    const footprint = (centre, half, color, glow, alpha) => {
      ctx.save();
      ctx.shadowColor = `rgba(${glow}, ${alpha})`;
      ctx.shadowBlur = 12;
      ctx.strokeStyle = `rgba(${color}, ${0.95 * alpha})`;
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, R, centre - half - Math.PI / 2, centre + half - Math.PI / 2);
      ctx.stroke();
      ctx.restore();
    };

    // ----------------------------------------------------------------- tiles

    const tileEdges = () => [R - 6 * zoom, R - (narrow ? 28 : 36) * zoom];

    // one captured frame, lying on the ground just inside the limb: a faint
    // wash, a hairline, and brackets at the corners
    const drawTile = (angle, color, fill, line, corner) => {
      if (line <= 0.01 && corner <= 0.01) return;
      const [outer, inner] = tileEdges();
      const half = swath * 0.9;
      const from = angle - half - Math.PI / 2;
      const to = angle + half - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, outer, from, to);
      ctx.arc(cx, cy, inner, to, from, true);
      ctx.closePath();
      ctx.fillStyle = `rgba(${color}, ${fill})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${color}, ${line})`;
      ctx.lineWidth = 0.6;
      ctx.stroke();

      const along = half * 0.34;
      const across = (outer - inner) * 0.3;
      ctx.strokeStyle = `rgba(${color}, ${corner})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (const [radius, inward] of [[outer, -1], [inner, 1]]) {
        for (const [a, turn] of [[from, 1], [to, -1]]) {
          const start = a + turn * along;
          ctx.moveTo(cx + radius * Math.cos(start), cy + radius * Math.sin(start));
          ctx.arc(cx, cy, radius, start, a, turn > 0);
          const r = radius + inward * across;
          ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
        }
      }
      ctx.stroke();
    };

    const drawTiles = () => {
      const travelled = time * ground;
      const radar = strength("sar-fusion");
      const flags = Math.max(weights[0], strength("detection-tracking"));
      const dim = 1 - 0.7 * strength("comms-security");
      const radarAt = -swath * 4.4; // where the radar beam meets the ground
      const [outer, inner] = tileEdges();
      const bold = lerp(1, 1.5, sun); // drawn stronger on a bright ground

      for (const tile of tiles) {
        const angle = tile.at - travelled; // 0 under the satellite, then left
        const [x] = polar(R, angle);
        // fresh tiles fade in under the beam; old ones fade toward the edge
        const life =
          smooth(0, -swath * 1.4, angle) *
          smooth(-40, Math.min(W * 0.16, 180), x) *
          dim;
        if (life <= 0.01) continue;

        const flag = tile.flagged ? flags : 0;
        const plain = (1 - radar) * life;
        const still = plain * (1 - flag);
        // a frame is bright as it is captured, then settles
        const flash = 1 - smooth(-swath * 1.4, -swath * 4.2, angle);
        drawTile(angle, tone.tile, (0.05 + 0.22 * flash) * bold * still, 0.22 * bold * still, 0.62 * bold * still);
        drawTile(angle, tone.flag, 0.16 * plain * flag, 0.5 * plain * flag, plain * flag);

        // under radar the tile starts hidden by cloud and comes back clear
        const restored = smooth(radarAt + swath, radarAt - swath, angle);
        const seen = radar * life;
        drawTile(angle, tone.veil, 0.32 * seen * (1 - restored), 0.3 * seen * (1 - restored), 0.5 * seen * (1 - restored));
        drawTile(angle, tone.clear, 0.1 * seen * restored, 0.4 * seen * restored, seen * restored);

        // a detection waits until its tile has cleared the beam
        const shown = plain * flag * smooth(-swath * 1.6, -swath * 3, angle);
        if (shown <= 0.02) continue;

        // sight on the target, pulsing
        const [mx, my] = polar((outer + inner) / 2, angle);
        const beat = (time * 0.45 + tile.score * 0.37) % 1;
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = `rgba(${tone.flag}, ${shown * (1 - beat) * 0.8})`;
        circle(mx, my, 4 + beat * 11);
        ctx.stroke();
        ctx.strokeStyle = `rgba(${tone.flag}, ${shown})`;
        circle(mx, my, 4);
        ctx.stroke();
        ctx.fillStyle = `rgba(${tone.flag}, ${shown})`;
        circle(mx, my, 1.4);
        ctx.fill();

        // leader out into the sky, and what was found
        const [ax, ay] = polar(R + 5, angle);
        const [bx, by] = polar(R + (narrow ? 24 : 32), angle);
        ctx.strokeStyle = `rgba(${tone.amber}, ${0.65 * shown})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + 7, by);
        ctx.stroke();
        ctx.fillStyle = `rgba(${tone.amber}, ${shown})`;
        circle(ax, ay, 1.6);
        ctx.fill();
        label(bx + 7, by, tile.label, narrow ? null : `${tile.score}%`, tone.amber, shown);
      }
    };

    // --------------------------------------------------------- orbit and beams

    const drawOrbit = () => {
      // strongest by the spacecraft, lost in the distance
      const fade = ctx.createRadialGradient(satX, satY, 0, satX, satY, Math.max(W * 0.55, 320));
      fade.addColorStop(0, `rgba(${tone.ink}, ${lerp(0.36, 0.42, sun)})`);
      fade.addColorStop(1, `rgba(${tone.ink}, 0.05)`);
      ctx.save();
      ctx.lineWidth = 1;
      ctx.setLineDash([1.5, 6]);
      ctx.strokeStyle = fade;
      ctx.beginPath();
      ctx.arc(cx, cy, orbit, 0, TAU);
      ctx.stroke();
      ctx.restore();
    };

    // where the camera's lens is, under the spacecraft
    const lens = () => [satX, satY + 9.2 * craft];

    // the camera's field of view, and the line it is reading out
    const drawScan = (amount) => {
      if (amount < 0.01) return;
      const [ox, oy] = lens();
      cone(ox, oy, 0, swath, tone.beam, amount);

      const [g1x, g1y] = polar(R, -swath);
      const [g2x, g2y] = polar(R, swath);
      const edge = ctx.createLinearGradient(ox, oy, ox, g1y);
      edge.addColorStop(0, `rgba(${tone.line}, ${0.7 * amount})`);
      edge.addColorStop(1, `rgba(${tone.line}, ${0.14 * amount})`);
      ctx.strokeStyle = edge;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(g1x, g1y);
      ctx.lineTo(ox, oy);
      ctx.lineTo(g2x, g2y);
      ctx.stroke();

      // the line sweeps back and forth across the strip, leaving an afterglow
      const phase = time * 1.5;
      const at = Math.sin(phase);
      const heading = Math.cos(phase) >= 0 ? 1 : -1;
      for (let k = 7; k >= 0; k--) {
        const [lx, ly] = polar(R, swath * clamp(at - heading * k * 0.075, -1, 1));
        ctx.strokeStyle = `rgba(${tone.spark}, ${0.62 * amount * (1 - k / 8) ** 2})`;
        ctx.lineWidth = k ? 1 : 1.3;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(lx, ly);
        ctx.stroke();
      }

      footprint(0, swath, tone.clear, tone.beam, amount);
      const [hx, hy] = polar(R, swath * at);
      spark(hx, hy, 2, tone.clear, amount);
    };

    // sar-fusion: a side-looking radar beam that reaches the ground through
    // the cloud, a little behind the optical footprint
    const drawRadar = (amount) => {
      if (amount < 0.01) return;
      const ox = satX - 3 * craft;
      const oy = satY + 6 * craft;
      const centre = -swath * 4.4;
      const half = swath * 1.3;
      const [g1x, g1y] = polar(R, centre - half);
      const [g2x, g2y] = polar(R, centre + half);
      cone(ox, oy, centre, half, tone.radar, amount * 1.15);

      // pulses travelling down the beam
      const a1 = Math.atan2(g1y - oy, g1x - ox);
      const a2 = Math.atan2(g2y - oy, g2x - ox);
      const length = Math.hypot(g1x - ox, g1y - oy);
      ctx.lineWidth = 1.1;
      for (let k = 0; k < 6; k++) {
        const along = (time * 0.35 + k / 6) % 1;
        ctx.strokeStyle = `rgba(${tone.radar}, ${0.7 * amount * Math.sin(along * Math.PI)})`;
        ctx.beginPath();
        ctx.arc(ox, oy, along * length, Math.min(a1, a2), Math.max(a1, a2));
        ctx.stroke();
      }
      footprint(centre, half, tone.flag, tone.radar, amount);

      // name the two sensors beside their beams
      const [lx, ly] = lens();
      const [px, py] = polar(R, swath);
      label(lerp(ox, g1x, 0.5) - 12, lerp(oy, g1y, 0.5), "SAR", null, tone.amber, amount, "right");
      label(lerp(lx, px, 0.5) + 12, lerp(ly, py, 0.5), "OPTICAL", null, tone.line, amount);
    };

    // ------------------------------------------------------------ spacecraft

    // drawn in its own units, about 65 across the wings, lit from the right.
    // small copies leave out the hairline detail.
    const drawCraft = (x, y, scale, tilt, alpha = 1) => {
      const fine = scale >= 1.2;

      const halo = ctx.createRadialGradient(x, y, 0, x, y, 30 * scale);
      halo.addColorStop(0, `rgba(${tone.glow}, ${lerp(0.32, 0.16, sun) * alpha})`);
      halo.addColorStop(1, `rgba(${tone.glow}, 0)`);
      ctx.fillStyle = halo;
      ctx.fillRect(x - 30 * scale, y - 30 * scale, 60 * scale, 60 * scale);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(tilt);
      ctx.scale(scale, scale);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      // --- solar wings: three panels a side on a yoke
      const panels = [];
      for (const side of [-1, 1])
        for (let n = 0; n < 3; n++)
          panels.push(side > 0 ? 8.6 + n * 8.1 : -8.6 - n * 8.1 - 7.6);

      ctx.strokeStyle = "#a9b7cd";
      ctx.lineWidth = 0.45;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(side * 5, -1.3);
        ctx.lineTo(side * 8.6, -3.6);
        ctx.moveTo(side * 5, 1.3);
        ctx.lineTo(side * 8.6, 3.6);
        ctx.moveTo(side * 5, 0);
        ctx.lineTo(side * 8.6, 0);
      }
      ctx.stroke();

      for (const left of panels) {
        const cells = ctx.createLinearGradient(left, -4.6, left + 7.6, 4.6);
        cells.addColorStop(0, "#14296a");
        cells.addColorStop(0.5, "#2c60c4");
        cells.addColorStop(1, "#13275f");
        ctx.fillStyle = cells;
        ctx.fillRect(left, -4.6, 7.6, 9.2);
        if (fine) {
          ctx.strokeStyle = "rgba(6, 14, 40, 0.75)";
          ctx.lineWidth = 0.2;
          ctx.beginPath();
          for (let c = 1; c < 5; c++) {
            ctx.moveTo(left + c * 1.52, -4.6);
            ctx.lineTo(left + c * 1.52, 4.6);
          }
          for (const row of [-2.3, 0, 2.3]) {
            ctx.moveTo(left, row);
            ctx.lineTo(left + 7.6, row);
          }
          ctx.stroke();
        }
      }

      // light sliding across the cells
      const sweep = -40 + ((time * 7) % 120);
      const glint = ctx.createLinearGradient(sweep - 9, -5, sweep + 9, 5);
      glint.addColorStop(0, "rgba(214, 234, 255, 0)");
      glint.addColorStop(0.5, "rgba(214, 234, 255, 0.46)");
      glint.addColorStop(1, "rgba(214, 234, 255, 0)");
      ctx.fillStyle = glint;
      for (const left of panels) ctx.fillRect(left, -4.6, 7.6, 9.2);

      ctx.strokeStyle = "rgba(206, 218, 236, 0.9)";
      ctx.lineWidth = 0.3;
      for (const left of panels) ctx.strokeRect(left, -4.6, 7.6, 9.2);

      // --- dish, on a mast behind the bus
      ctx.strokeStyle = "#b3c0d4";
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(-1.8, -6);
      ctx.lineTo(-1.8, -9);
      ctx.moveTo(3.5, -6);
      ctx.lineTo(3.5, -10.4);
      ctx.stroke();
      ctx.fillStyle = "#e9eef6";
      circle(3.5, -10.4, 0.42);
      ctx.fill();

      ctx.save();
      ctx.translate(-1.8, -9.6);
      ctx.rotate(-0.3);
      const bowl = ctx.createLinearGradient(-4.2, 0, 4.2, 0);
      bowl.addColorStop(0, "#8795ae");
      bowl.addColorStop(0.6, "#f6f8fc");
      bowl.addColorStop(1, "#b4bfd2");
      ctx.fillStyle = bowl;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.2, 2, 0, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(52, 66, 96, 0.55)";
      ctx.lineWidth = 0.22;
      ctx.stroke();
      // the mouth of the dish, seen at a slant
      ctx.fillStyle = "#d3dbe8";
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.2, 0.72, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#93a1b9";
      ctx.lineWidth = 0.26;
      ctx.beginPath();
      ctx.moveTo(-2.7, 0);
      ctx.lineTo(0, -2.7);
      ctx.lineTo(2.7, 0);
      ctx.stroke();
      ctx.fillStyle = "#f2f5fa";
      circle(0, -2.7, 0.5);
      ctx.fill();
      ctx.restore();

      // --- the camera, looking down
      const barrel = ctx.createLinearGradient(-3.2, 0, 3.2, 0);
      barrel.addColorStop(0, "#161c2a");
      barrel.addColorStop(0.55, "#74839e");
      barrel.addColorStop(1, "#1a2130");
      ctx.fillStyle = barrel;
      ctx.beginPath();
      ctx.moveTo(-2.5, 5.6);
      ctx.lineTo(2.5, 5.6);
      ctx.lineTo(3.1, 9.2);
      ctx.lineTo(-3.1, 9.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#080c16";
      ctx.beginPath();
      ctx.ellipse(0, 9.2, 3.1, 0.85, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(124, 216, 255, 0.95)";
      ctx.beginPath();
      ctx.ellipse(0, 9.25, 1.8, 0.42, 0, 0, TAU);
      ctx.fill();

      // --- the bus, wrapped in gold foil
      const foil = ctx.createLinearGradient(-5.2, -6, 5.2, 6);
      foil.addColorStop(0, "#8a5d1c");
      foil.addColorStop(0.3, "#d7a548");
      foil.addColorStop(0.54, "#fff1c2");
      foil.addColorStop(0.74, "#cf973c");
      foil.addColorStop(1, "#7a5016");
      rounded(-5.2, -6, 10.4, 12, 1);
      ctx.fillStyle = foil;
      ctx.fill();
      if (fine) {
        // creases in the foil
        ctx.save();
        ctx.clip();
        ctx.lineWidth = 0.2;
        [
          [-5.2, -2.5, -1.5, -6],
          [-5.2, 2.2, 1.2, -6],
          [-3, 6, 5.2, -3.2],
          [0.8, 6, 5.2, 1.6],
          [-5.2, -0.2, 5.2, 3.1],
          [-2.2, -6, 5.2, -0.8],
        ].forEach(([x1, y1, x2, y2], n) => {
          ctx.strokeStyle = n % 2 ? "rgba(255, 247, 216, 0.55)" : "rgba(88, 56, 12, 0.42)";
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        });
        ctx.restore();

        // radiator, star tracker, and a light that says it is thinking
        ctx.fillStyle = "#1b2435";
        rounded(-3.9, -3.7, 4, 4.8, 0.4);
        ctx.fill();
        ctx.strokeStyle = "rgba(160, 182, 214, 0.5)";
        ctx.lineWidth = 0.18;
        ctx.beginPath();
        for (const row of [-2.7, -1.7, -0.7, 0.3]) {
          ctx.moveTo(-3.4, row);
          ctx.lineTo(-0.4, row);
        }
        ctx.stroke();
        ctx.fillStyle = "#eef2f8";
        rounded(1.2, -3.5, 2.8, 2.4, 0.3);
        ctx.fill();
        ctx.fillStyle = "#0b111e";
        circle(2.6, -2.3, 0.72);
        ctx.fill();
        ctx.fillStyle = "rgba(124, 216, 255, 0.9)";
        circle(2.4, -2.5, 0.22);
        ctx.fill();
        ctx.fillStyle = `rgba(110, 255, 170, ${0.45 + 0.55 * Math.sin(time * 3) ** 2})`;
        circle(2.6, 2.7, 0.45);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(60, 38, 8, 0.6)";
      ctx.lineWidth = 0.28;
      rounded(-5.2, -6, 10.4, 12, 1);
      ctx.stroke();
      // the lit edge
      ctx.strokeStyle = "rgba(255, 250, 230, 0.75)";
      ctx.lineWidth = 0.3;
      ctx.beginPath();
      ctx.moveTo(5.2, -5);
      ctx.lineTo(5.2, 5);
      ctx.stroke();

      // --- running lights at the wing tips
      const blink = smooth(0.55, 1, Math.sin(time * 2.2));
      for (const [lx, color] of [[-33, "255, 92, 92"], [33, "110, 255, 170"]]) {
        ctx.fillStyle = `rgba(${color}, ${0.22 * blink})`;
        circle(lx, 0, 1.7);
        ctx.fill();
        ctx.fillStyle = `rgba(${color}, ${0.3 + 0.7 * blink})`;
        circle(lx, 0, 0.5);
        ctx.fill();
      }
      ctx.restore();
    };

    // --------------------------------------------------------------- chapters

    // a point part-way along a curve from a to d, bent by b and c
    const curve = (a, b, c, d, t) => {
      const u = 1 - t;
      return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
    };

    // onboard-ai: the payload's compute targets, with data moving between
    // them and the bus
    const drawCompute = (amount) => {
      if (amount < 0.01) return;
      const spread = 34 * craft;
      const halfW = narrow ? 31 : 38;
      const halfH = narrow ? 13 : 15;

      // the bus at work
      for (let k = 0; k < 2; k++) {
        const pulse = (time * 0.45 + k / 2) % 1;
        ctx.strokeStyle = `rgba(${tone.line}, ${0.3 * amount * (1 - pulse)})`;
        ctx.lineWidth = 1;
        circle(satX, satY, (9 + pulse * 17) * craft);
        ctx.stroke();
      }

      // fanned out over the spacecraft; when it is drawn small they close
      // up into a row instead, clear of it and of one another
      const out = Math.max(spread, halfW * 2 + 12);
      const low = Math.max(spread * 0.66, 13 * craft + halfH + 12);
      const targets = [
        ["FPGA", -out, -low],
        ["MCU", 0, -Math.max(spread, low)],
        ["DPU", out, -low],
      ];
      targets.forEach(([name, dx, dy], index) => {
        const tx = satX + dx;
        const ty = satY + dy;
        const x0 = satX + dx * 0.08;
        const y0 = satY - 6.4 * craft;
        const y3 = ty + halfH;
        const y1 = lerp(y0, y3, 0.65);
        const y2 = lerp(y0, y3, 0.3);
        const trace = () => {
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.bezierCurveTo(x0, y1, tx, y2, tx, y3);
        };

        // the link, and the traffic marching along it
        ctx.lineWidth = 1;
        ctx.strokeStyle = `rgba(${tone.line}, ${0.22 * amount})`;
        trace();
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([2, 8]);
        ctx.lineDashOffset = -time * 26;
        ctx.strokeStyle = `rgba(${tone.line}, ${0.75 * amount})`;
        trace();
        ctx.stroke();
        ctx.restore();

        // a frame going out to the chip, a result coming back
        for (let k = 0; k < 2; k++) {
          let along = (time * 0.5 + index * 0.31 + k * 0.5) % 1;
          if (k === 1) along = 1 - along;
          spark(curve(x0, x0, tx, tx, along), curve(y0, y1, y2, y3, along), 2, k ? tone.amber : tone.spark, amount);
        }

        // the chip, as a card
        rounded(tx - halfW, ty - halfH, halfW * 2, halfH * 2, 9);
        ctx.fillStyle = `rgba(${tone.panel}, ${lerp(0.78, 0.94, sun) * amount})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(${tone.line}, ${0.6 * amount})`;
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // a little package with pins, then its name
        const gx = tx - halfW + 16;
        ctx.strokeStyle = `rgba(${tone.line}, ${0.95 * amount})`;
        ctx.lineWidth = 1;
        rounded(gx - 5, ty - 5, 10, 10, 2);
        ctx.stroke();
        ctx.beginPath();
        for (const pin of [-2.5, 0, 2.5]) {
          ctx.moveTo(gx + pin, ty - 5);
          ctx.lineTo(gx + pin, ty - 7.5);
          ctx.moveTo(gx + pin, ty + 5);
          ctx.lineTo(gx + pin, ty + 7.5);
        }
        ctx.stroke();
        ctx.fillStyle = `rgba(${tone.line}, ${(0.35 + 0.65 * Math.sin(time * 4 + index * 2) ** 2) * amount})`;
        ctx.fillRect(gx - 2, ty - 2, 4, 4);

        ctx.font = FONT(11);
        if ("letterSpacing" in ctx) ctx.letterSpacing = "1px";
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillStyle = `rgba(${tone.ink}, ${0.95 * amount})`;
        ctx.fillText(name, gx + 12, ty + 0.5);
      });
    };

    // comms-security: neighbours on the same orbit, relaying to one another
    // and down to a ground station, with one bad packet stopped on arrival
    const drawNetwork = (amount) => {
      if (amount < 0.01) return;
      // one neighbour behind, two ahead; the far one is usually off screen
      const offsets = [-0.2, 0, 0.2, 0.4];
      const nodes = offsets.map((offset) =>
        offset === 0 ? [satX, satY] : polar(orbit, offset)
      );

      // links and the traffic on them
      for (let i = 0; i < nodes.length - 1; i++) {
        const [x1, y1] = nodes[i];
        const [x2, y2] = nodes[i + 1];
        ctx.lineWidth = 1;
        ctx.strokeStyle = `rgba(${tone.line}, ${0.22 * amount})`;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([2, 9]);
        ctx.lineDashOffset = (i % 2 ? 1 : -1) * time * 30;
        ctx.strokeStyle = `rgba(${tone.line}, ${0.7 * amount})`;
        ctx.stroke();
        ctx.restore();
        for (let k = 0; k < 2; k++) {
          let along = (time * 0.4 + k / 2 + i * 0.17) % 1;
          if (i % 2) along = 1 - along;
          spark(lerp(x1, x2, along), lerp(y1, y2, along), 1.7, tone.spark, 0.95 * amount);
        }
      }
      offsets.forEach((offset, index) => {
        if (offset !== 0)
          drawCraft(nodes[index][0], nodes[index][1], craft * 0.6, offset, amount);
      });

      // ground stations pass by underneath; exactly one is ever in range
      const gap = 0.44;
      const pass = ((((0.1 - time * ground) % gap) + gap) % gap) - gap / 2;
      const inRange = smooth(gap / 2, gap / 2 - 0.05, Math.abs(pass)) * amount;
      const [dishX, dishY] = polar(R, pass);
      ctx.save();
      ctx.translate(dishX, dishY);
      ctx.rotate(pass);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = `rgba(${tone.ink}, ${inRange})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(0, -9);
      ctx.lineTo(5, 0);
      ctx.stroke();
      ctx.fillStyle = `rgba(${tone.panel}, ${0.9 * inRange})`;
      ctx.beginPath();
      ctx.arc(0, -15.5, 7.5, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const [fromX, fromY] = lens();
      const [tx, ty] = polar(R + 15, pass);
      ctx.save();
      ctx.strokeStyle = `rgba(${tone.amber}, ${0.7 * inRange})`;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 6]);
      ctx.lineDashOffset = -time * 28;
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();
      for (let k = 0; k < 3; k++) {
        const along = (time * 0.7 + k / 3) % 1;
        spark(lerp(fromX, tx, along), lerp(fromY, ty, along), 1.9, tone.amber, inRange);
      }

      // every few seconds a bad packet comes in from the right-hand
      // neighbour and is stopped at the spacecraft's guard ring
      const cycle = (time / 6) % 1;
      const blocked = smooth(0.5, 0.56, cycle) * (1 - smooth(0.78, 0.9, cycle));
      const guard = 19 * craft;
      const [nx, ny] = nodes[2];
      const stopAt = 1 - guard / Math.hypot(nx - satX, ny - satY);
      if (cycle < 0.56) {
        const along = stopAt * smooth(0.12, 0.54, cycle);
        spark(lerp(nx, satX, along), lerp(ny, satY, along), 2.6, tone.red, amount);
      }
      ctx.save();
      ctx.translate(satX, satY);
      ctx.rotate(time * 0.3);
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1 + blocked;
      const ring = blocked > 0.1 ? tone.red : tone.line;
      ctx.strokeStyle = `rgba(${ring}, ${(0.5 + 0.5 * blocked) * amount})`;
      circle(0, 0, guard);
      ctx.stroke();
      ctx.restore();

      label(lerp(fromX, tx, 0.56) + 12, lerp(fromY, ty, 0.56), "DOWNLINK", null, tone.amber, inRange);
      label(satX + guard * 0.75, satY - guard - 4, narrow ? "BLOCKED" : "ANOMALY BLOCKED", null, tone.red, blocked * amount);
    };

    const drawNameTag = (amount) => {
      if (amount < 0.01) return;
      const x = satX + 6 * craft;
      const y = satY - 7 * craft;
      ctx.strokeStyle = `rgba(${tone.ink}, ${0.5 * amount})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 12, y - 14);
      ctx.lineTo(x + 20, y - 14);
      ctx.stroke();
      label(x + 20, y - 14, "ORBITAI", narrow ? null : "ONBOARD INFERENCE", tone.line, amount);
    };

    const draw = () => {
      setLight();
      frameCamera();
      const compute = strength("onboard-ai");
      const radar = strength("sar-fusion");
      const network = strength("comms-security");

      drawSky();
      drawSun();
      drawMoon();
      drawEarth();
      drawClouds(radar);
      drawTiles();
      drawOrbit();
      drawScan(1 - 0.75 * network);
      drawRadar(radar);
      drawNetwork(network);
      drawCompute(compute);
      drawCraft(satX, satY, craft, Math.sin(time * 0.31) * 0.025);
      drawNameTag(
        Math.max(weights[0], strength("detection-tracking"), radar * 0.6)
      );
    };

    // ---------------------------------------------------------------- story

    // moves the copy with the scroll: the lab name lifts away, then each
    // chapter rises into place and gives way to the next
    const stageCopy = () => {
      if (!live) return;
      const out = 1 - smooth(0.6, 1, weights[0]);
      intro.style.opacity = 1 - out;
      intro.style.transform = `translateY(${-out * 60}px) scale(${1 + out * 0.06})`;
      intro.style.pointerEvents = out > 0.5 ? "none" : "";
      if (cue) cue.style.opacity = 1 - smooth(0, 0.03, progress);

      chapters.forEach((chapter, index) => {
        const shown = smooth(0.45, 0.95, weights[index + 1]);
        // arrives from below, leaves upward
        const leaving = (weights[index + 2] ?? 0) > 0.02;
        chapter.style.opacity = shown;
        chapter.style.transform = `translateY(${(1 - shown) * (leaving ? -36 : 36)}px)`;
        chapter.style.visibility = shown > 0.01 ? "visible" : "hidden";
      });
    };

    const readScroll = () => {
      const rect = hero.getBoundingClientRect();
      const distance = rect.height - window.innerHeight;
      progress = distance > 0 ? clamp(-rect.top / distance, 0, 1) : 0;
    };

    // ----------------------------------------------------------------- loop

    let frame = null;
    let last = null;
    let visible = true;

    const tick = (now) => {
      frame = null;
      const dt = last === null ? 0 : Math.min((now - last) / 1000, 0.05);
      last = now;
      time += dt;
      // a sunset or sunrise takes a couple of seconds
      const wanted = sunWanted();
      dusk = wanted > dusk ? Math.min(wanted, dusk + dt / 2.2) : Math.max(wanted, dusk - dt / 2.2);
      sun = smooth(0, 1, dusk);
      // and the sun and moon take a moment to find their real places, or
      // to go back to their fixed ones
      const following = realWanted();
      follow =
        following > follow ? Math.min(following, follow + dt / 1.6) : Math.max(following, follow - dt / 1.6);
      real = smooth(0, 1, follow);
      if (land && landFade < 1) landFade = Math.min(1, landFade + dt / 1.4);
      updateTiles();
      draw();
      stageCopy();
      schedule();
    };

    const schedule = () => {
      if (reduceMotion || !visible || document.hidden || frame !== null) return;
      frame = window.requestAnimationFrame(tick);
    };

    const stop = () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
      last = null;
    };

    readScroll();
    resize();
    draw();
    stageCopy();

    window.addEventListener("scroll", readScroll, { passive: true });
    window.addEventListener("resize", () => {
      resize();
      readScroll();
      draw();
      stageCopy();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop();
      else schedule();
    });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) schedule();
        else stop();
      }).observe(hero);
    }
    // the light/dark switch, or sunrise and sunset in auto mode.
    // the running loop picks the change up by itself; when it is stopped —
    // off screen, or for reduced motion — jump straight to the new light.
    new MutationObserver(() => {
      if (frame !== null) return;
      dusk = sunWanted();
      sun = dusk;
      follow = realWanted();
      real = follow;
      draw();
    }).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-dark", "data-mode"],
    });
    // a still frame goes out of date as the real sun moves on
    window.setInterval(() => {
      if (frame === null && real > 0 && !document.hidden) draw();
    }, 30000);

    // labels are drawn with a web font; repaint once it has arrived, and
    // re-measure, since the copy above the satellite may have reflowed
    document.fonts?.ready.then(() => {
      resize();
      draw();
    });

    schedule();
    buildGround();
  };

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
}
