// Pictures of the same place, compared by dragging. Markup: _includes/compare.html, or by hand
//   <figure class="compare"><div class="compare-view"><img src alt data-zh="光學" data-en="Optical"><img ...></div></figure>
// Two pictures: only the divider. More: a list says which is left and which right. A glass shows both enlarged.

let number = 0;

export default function (figure) {
  const view = figure.querySelector(".compare-view");
  const images = [...view.querySelectorAll("img")];
  if (images.length < 2) return;
  const id = `compare-${++number}`;
  const key = (img, i) => img.dataset.key ?? String(i);
  const keys = images.map(key);
  const pick = (figure.dataset.start || "").split(",");
  const side = { left: pick[0] && keys.includes(pick[0]) ? pick[0] : keys[0], right: pick[1] && keys.includes(pick[1]) ? pick[1] : keys[1] };
  const name = (img) => [img.dataset.zh && `<span lang="zh-Hant">${img.dataset.zh}</span>`, img.dataset.en && img.dataset.en !== img.dataset.zh && `<span lang="en">${img.dataset.en}</span>`].filter(Boolean).join(" ");
  const image = (which) => images[keys.indexOf(side[which])];
  const make = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };

  // ---- divider
  const line = make('<span class="compare-line"></span>');
  const names = { left: make('<span class="compare-name" data-name="left"></span>'), right: make('<span class="compare-name" data-name="right"></span>') };
  const range = make(`<input class="range" type="range" min="0" max="100" step=".5" value="50" style="--n:20" aria-label="分隔線 Divider">`);
  view.append(line, names.left, names.right);
  let p = 50, wanted;
  const place = (value) => {
    p = Math.min(100, Math.max(0, value));
    range.value = p;
    wanted ??= requestAnimationFrame(() => {
      wanted = null;
      view.style.setProperty("--p", p);
      names.left.toggleAttribute("data-off", p < 12);
      names.right.toggleAttribute("data-off", p > 88);
      range.setAttribute("aria-valuetext", `${Math.round(p)}%`);
    });
  };
  range.addEventListener("input", () => place(+range.value));

  // a touch belongs to the page until it has moved sideways
  let touch = null;
  const at = (e) => { const r = view.getBoundingClientRect(); return (e.clientX - r.left) / r.width * 100; };
  view.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button) return;
    if (figure.hasAttribute("data-glass")) look(e);
    touch = { x: e.clientX, on: e.pointerType === "mouse", was: p };
    if (touch.on) { view.setPointerCapture(e.pointerId); place(at(e)); e.preventDefault(); }
  });
  view.addEventListener("pointermove", (e) => {
    if (figure.hasAttribute("data-glass")) look(e);
    if (!touch || !e.isPrimary) return;
    if (!touch.on && Math.abs(e.clientX - touch.x) > 8) { touch.on = true; view.setPointerCapture(e.pointerId); }
    if (touch.on) place(at(e));
  });
  view.addEventListener("pointerup", () => { touch = null; });
  view.addEventListener("pointercancel", () => { if (touch) place(touch.was); touch = null; });

  // ---- glass
  const glass = make('<span class="compare-glass"><i></i><i></i></span>');
  view.append(glass);
  const ZOOM = 3;
  const look = (e) => {
    const r = view.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, half = glass.offsetWidth / 2 || 88;
    view.toggleAttribute("data-in", x >= 0 && y >= 0 && x <= r.width && y <= r.height);
    glass.style.transform = `translate(${x}px, ${y}px)`;
    [...glass.children].forEach((i, n) => {
      i.style.backgroundImage = `url("${image(n ? "right" : "left").currentSrc}")`;
      i.style.backgroundSize = `${r.width * ZOOM}px ${r.height * ZOOM}px`;
      i.style.backgroundPosition = `${half - x * ZOOM}px ${half - y * ZOOM}px`;
    });
  };
  view.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && view.removeAttribute("data-in"));      // a finger that is lifted leaves the glass where it was
  const lens = make('<button class="btn s" type="button" aria-pressed="false"><svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.8" cy="8.8" r="5.3"/><path d="m12.8 12.8 4 4"/></svg><span lang="zh-Hant">放大鏡</span><span lang="en">Loupe</span></button>');
  lens.addEventListener("click", () => {
    const on = figure.toggleAttribute("data-glass"); lens.setAttribute("aria-pressed", on);
    if (!on || matchMedia("(hover: hover)").matches) return;
    // there is no pointer to follow: it stands on the divider, in the middle of what one sees of the picture
    const r = view.getBoundingClientRect(); look({ clientX: r.left + r.width * p / 100, clientY: (Math.max(r.top, 0) + Math.min(r.bottom, innerHeight)) / 2 + (matchMedia("(max-width: 700px)").matches ? 80 : 0) });
  });

  // ---- which two
  const show = () => {
    images.forEach((img, i) => { const s = keys[i] === side.left ? "left" : keys[i] === side.right ? "right" : null; s ? (img.dataset.side = s) : delete img.dataset.side; });
    for (const s of ["left", "right"]) names[s].innerHTML = name(image(s));
  };
  const aside = make('<div class="compare-side"></div>');
  const tools = make('<div class="compare-tools"></div>');
  tools.append(lens);
  if (images.length > 2) {
    figure.dataset.many = "";
    const list = make('<div class="compare-pick" lang="zh-Hant" data-ui role="group" aria-label="選擇左右兩張 Which two"><div><span></span><span>左 L</span><span>右 R</span></div></div>');
    images.forEach((img, i) => {
      const row = make(`<div><span>${name(img)}</span></div>`);
      for (const [s, word] of [["left", "左 Left"], ["right", "右 Right"]]) {
        const label = make(`<label><input type="radio" name="${id}-${s}" value="${keys[i]}"${side[s] === keys[i] ? " checked" : ""}><i></i></label>`);
        const input = label.firstChild;
        input.setAttribute("aria-label", `${word}: ${img.alt}`);
        input.addEventListener("change", () => {
          const other = s === "left" ? "right" : "left";
          // the same picture on both sides says nothing: the other side takes what was here
          if (side[other] === keys[i]) { side[other] = side[s]; list.querySelector(`[name="${id}-${other}"][value="${side[other]}"]`).checked = true; }
          side[s] = keys[i];
          show();
        });
        row.append(label);
      }
      list.append(row);
    });
    aside.append(list);
  }

  // ---- other places with the same layers
  if (figure.dataset.scenes) {
    const row = make('<div class="compare-scenes" role="group" aria-label="地點 Place"></div>');
    const last = keys[keys.length - 1];
    figure.dataset.scenes.split(";").forEach((s, n) => {
      const [file, zh, en] = s.split(":");
      const b = make(`<button type="button" aria-pressed="${n === 0}" aria-label="${zh} ${en}, ${n + 1}"><img src="${figure.dataset.path}${file}-${last}.webp" alt="" loading="lazy"><span>${en.replace(/ .*/, "")}</span></button>`);
      b.addEventListener("click", () => {
        row.querySelectorAll("button").forEach((o) => o.setAttribute("aria-pressed", o === b));
        images.forEach((img, i) => (img.src = `${figure.dataset.path}${file}-${keys[i]}.webp`));
      });
      row.append(b);
    });
    aside.prepend(row);
  }
  aside.append(tools);

  const main = make('<div class="compare-main"></div>');
  view.before(main);
  main.append(view, range);
  main.after(aside);
  const shape = () => images[0].naturalWidth && view.style.setProperty("--shape", images[0].naturalWidth / images[0].naturalHeight);
  images[0].complete ? shape() : images[0].addEventListener("load", shape, { once: true });
  images.forEach((img) => (img.loading = "eager"));
  figure.dataset.live = "";
  show();
  place(50);
}
