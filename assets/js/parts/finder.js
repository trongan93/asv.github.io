// The finder: one box over everything on the site (_includes/finder.html, _sass/_finder.scss, finder.json).
// Called with the dialog, or with a finder that stands in a page. The index is fetched once, at the first call.

import { fold, han, mark } from "./words.js";

const KINDS = {                                  // in the order of the filters; words = found by them as well
  page: { name: "頁面 Pages", words: "頁面 page" },
  paper: { name: "論文 Papers", words: "論文 著作 paper publication" },
  project: { name: "計畫 Projects", words: "計畫 研究計畫 補助 project grant funding" },
  person: { name: "成員 People", words: "成員 人員 member people" },
  news: { name: "消息 News", words: "消息 新聞 news" },
  course: { name: "課程 Courses", words: "課程 上課 course class lecture" },
};
const WEIGHT = { title: 10, date: 8, words: 6, note: 5, side: 4, kindWords: 2, text: 1 };
// The papers have English titles only, so words of the lab's field are looked up in the other language too, at a lower rank
const PAIRS = "衛星 satellite,融合 fusion,雲 cloud,追蹤 tracking,偵測 detection,檢測 detection,辨識 recognition,壓縮 compression,遙測 remote sensing,無人機 uav,山崩 landslide,滑坡 landslide,洪水 flood,淹水 flood,水體 water,超解析 super-resolution,邊緣運算 edge computing,深度學習 deep learning,強化學習 reinforcement learning,影像增強 enhancement,紅外線 infrared,星載 on-board,酬載 payload,通訊 communication,海洋 maritime,立方衛星 cubesat,切割 segmentation,熱影像 thermal"
  .split(",").map((pair) => { const [zh, ...en] = fold(pair).split(" "); return [zh, en.join(" ")]; });
const FIELDS = Object.keys(WEIGHT);
const FEW = 4;                                   // results of one kind before "show all"

const make = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text) { e.textContent = text; if (!han(text) && /[a-z]{3}/.test(text)) e.lang = "en"; } return e; };
const storage = (value) => { try { if (value) localStorage.setItem("finder", JSON.stringify(value)); return JSON.parse(localStorage.getItem("finder")) ?? []; } catch { return []; } };

// ---------------------------------------------------------------- index

// "中文 | English" or "中文 English" or "English 中文" -> [first line, second line]
const split = (title) => {
  let parts = title.split(/\s*[|｜]\s*/).filter(Boolean);
  if (parts.length > 1) return [parts[0], parts.slice(1).join(" | ")];
  parts = title.match(/^(\p{Script=Han}[^A-Za-z]*?)\s+([A-Za-z].*)$/u) ?? title.match(/^([^\p{Script=Han}]+?)\s+(\p{Script=Han}+)$/u);
  return parts ? [parts[1], parts[2]] : [title, ""];
};
let index;
const load = (url) => (index ??= fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((entries) => {
  const seen = new Set();
  entries = entries.filter((e) => !seen.has(e.url) && seen.add(e.url));
  for (const e of entries) {
    [e.first, e.second] = split(e.title);
    e.kindWords = KINDS[e.kind].words;
    e.folded = Object.fromEntries(FIELDS.map((f) => [f, fold(e[f] ?? "")]));
    e.names = [e.first, e.second].map((name) => fold(name).trim());
    e.tight = {};                                // fields without spaces and hyphens, made when needed
  }
  return entries;
}).catch((error) => { index = undefined; throw error; }));

// ---------------------------------------------------------------- matching

// "2025 SAR衛星" -> 2025, sar, 卫星. Words in quotes stay together.
const termsOf = (query) => {
  const terms = [];
  for (const [part, quoted] of fold(query).matchAll(/"([^"]+)"|[^\s"]+/g)) {
    if (quoted) { terms.push(quoted.trim()); continue; }
    const month = part.match(/^((?:19|20)\d\d)[./-](\d\d?)$/);
    if (month) { terms.push(`${month[1]}-${month[2].padStart(2, "0")}`); continue; }
    for (const [run] of part.matchAll(/\p{Script=Han}+|[^\p{Script=Han}、，。；：！？「」《》（）]+/gu)) terms.push(run.replace(/^[,;:!?(]+|[,;:!?.)]+$/g, ""));
  }
  return [...new Set(terms.filter(Boolean))].slice(0, 12);
};

// how well a word fits a text: 1 at the start of a word, 1.2 as a whole word, .4 inside one (not for short ones: "ai" is not in "main")
const letter = /[a-z0-9]/;
const fit = (text, term) => {
  let at = text.indexOf(term);
  if (at < 0) return null;
  if (han(term)) return { q: 1, at };
  let best = null;
  for (; at >= 0; at = text.indexOf(term, at + 1)) {
    const start = !letter.test(text[at - 1] ?? " ") || !letter.test(term[0]), end = !letter.test(text[at + term.length] ?? " ");
    const q = start ? (end ? 1.2 : 1) : term.length > 3 ? .4 : 0;
    if (q > (best?.q ?? 0)) best = { q, at };
    if (q === 1.2) break;
  }
  return best;
};
const squeeze = (text) => text.replace(/[\s\-_.]+/g, "");

// ways to read a word, from exact to generous: [quality, test]
const readings = (term) => {
  const list = [[1, (e, f) => fit(e.folded[f], term)]];
  const other = PAIRS.filter((pair) => pair.includes(term)).map(([zh, en]) => (term === zh ? en : zh));
  if (!han(term) && term.length > 3) {
    if (/s$/.test(term)) list.push([.9, (e, f) => fit(e.folded[f], term.slice(0, -1)), [term.slice(0, -1)]]);
    const tight = squeeze(term);                 // orbitai = Orbit-AI, icce tw = ICCE-TW
    if (tight.length > 3) list.push([.8, (e, f) => ((e.tight[f] ??= squeeze(e.folded[f])).includes(tight) ? { q: f === "text" ? .4 : 1, at: -1 } : null)]);
  }
  for (const word of other) list.push([.7, (e, f) => fit(e.folded[f], word), [word]]);
  return list;
};
const scoreTerm = (entry, reads) => {
  const weight = entry.kind === "page" ? { ...WEIGHT, words: WEIGHT.title } : WEIGHT;
  let best = null;
  for (const [quality, test, marks] of reads) {
    let sum = 0;
    for (const field of FIELDS) {
      const hit = test(entry, field);
      if (!hit) continue;
      const score = weight[field] * hit.q * quality;
      sum += score * .1;
      if (!best || score > best.score) best = { score, field, at: hit.at, marks };
    }
    if (best) { best.score += sum; break; }
  }
  return best;
};

// Chinese has no spaces: when nobody writes "衛星影像壓縮" in one piece, look for 衛星, 影像 and 壓縮
const pieces = (term) => {
  const words = window.Intl?.Segmenter ? [...new Intl.Segmenter("zh", { granularity: "word" }).segment(term)].map((s) => s.segment) : term.match(/..?/g);
  const long = words.filter((w) => w.length > 1);
  return long.length ? long : [term];
};

// letters to change, add, drop or swap to get from one word to another
const distance = (a, b, limit) => {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let before = [], row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row; row = next;
  }
  return row[b.length];
};
let vocabulary;
const nearest = (entries, term) => {
  if (han(term) || term.length < 4 || /\d/.test(term)) return null;
  if (!vocabulary) {
    vocabulary = new Map();
    for (const e of entries) for (const f of FIELDS) for (const [word] of e.folded[f].matchAll(/[a-z]{4,}/g)) vocabulary.set(word, (vocabulary.get(word) ?? 0) + WEIGHT[f]);
  }
  const limit = term.length > 7 ? 2 : 1;
  let best = null;
  for (const [word, weight] of vocabulary) {
    const d = distance(term, word, limit);
    if (d <= limit && (!best || d < best.d || (d === best.d && weight > best.weight))) best = { word, d, weight };
  }
  return best?.word;
};

// -> { hits: [{ entry, score, snippet }], marks: words to highlight, read: the query as it was understood, if different, some: not every word was found }
export const search = (entries, query, { loose = false } = {}) => {
  let terms = termsOf(query), read = "";
  if (!terms.length) return { hits: [], marks: [], read };
  const whole = terms.join(terms.every(han) ? "" : " ");
  terms = [...new Set(terms.flatMap((t) => (han(t) && t.length > 3 && !entries.some((e) => FIELDS.some((f) => e.folded[f].includes(t))) ? pieces(t) : [t])))];
  const table = terms.map((term, i) => {
    let reads = readings(term), row = entries.map((e) => scoreTerm(e, reads));
    if (!loose && !row.some(Boolean)) {
      const word = nearest(entries, term);
      if (word) { terms[i] = word; read = terms.join(" "); reads = readings(word); row = entries.map((e) => scoreTerm(e, reads)); }
    }
    if (loose) { const rare = 1 + Math.log(entries.length / (row.filter(Boolean).length || 1)); row.forEach((f) => f && (f.score *= rare)); }
    return row;
  });
  const marks = new Set(terms.filter((t) => t.length > 1 || han(t)));
  let hits = entries.map((entry, i) => {
    const found = table.map((row) => row[i]);
    let score = found.reduce((sum, f) => sum + (f?.score ?? 0), 0);
    if (!score) return null;
    for (const name of entry.names) if (name) score += name === whole ? 8 : name.startsWith(whole) ? 4 : name.includes(whole) ? 2 : 0;
    if (entry.kind === "page") score *= entry.part ? 1.1 : 1.35;
    if (entry.kind === "person") score *= 1.2;
    score += (parseInt(entry.date) - 2016 || 0) * .02;
    found.forEach((f) => f?.marks?.forEach((m) => marks.add(m)));
    const inText = found.filter((f) => f?.field === "text" && f.at >= 0);
    return { entry, score, count: found.filter(Boolean).length, snippet: inText[0] && { at: inText[0].at } };
  }).filter(Boolean);
  const most = Math.max(0, ...hits.map((h) => h.count));
  if (!loose) hits = hits.filter((h) => h.count === most);          // every word, or as many as any entry has
  hits.sort((a, b) => b.score - a.score || (b.entry.date ?? "").localeCompare(a.entry.date ?? ""));
  return { hits, marks: [...marks], read, some: most < terms.length };
};

// ---------------------------------------------------------------- the box

const done = new WeakSet();
export default function finder(root, query) {
  if (done.has(root)) return;
  done.add(root);
  const $ = (selector) => root.querySelector(selector);
  const input = $(".finder-q"), list = $(".finder-hits"), view = $(".finder-view"), kinds = $(".finder-kinds"), status = $("[role=status]"), clear = $("[data-clear]"), rule = $(".finder-rule i"), google = $(".finder-google");
  const icons = $("template").content, dialog = root.matches("dialog");
  list.tabIndex = view.tabIndex = -1;            // no stop for the Tab key: the arrow keys walk through the results
  let entries, kind = "", options = [], active = -1, open = new Set(), composing = false;

  for (const [k, v] of Object.entries({ role: "combobox", "aria-expanded": "true", "aria-controls": list.id, "aria-autocomplete": "list" })) input.setAttribute(k, v);

  // ---- one result
  const picture = (entry) => {
    const box = make("span", "hit-pic");
    if (entry.image) {
      const img = Object.assign(make("img"), { src: entry.image, alt: "", loading: "lazy", decoding: "async" });
      img.addEventListener("error", () => { delete entry.image; box.replaceWith(picture(entry)); }, { once: true });
      box.append(img);
      box.dataset.kind = entry.kind;
    } else box.append(icons.querySelector(`[data-for="${entry.kind}"]`).firstElementChild.cloneNode(true));
    return box;
  };
  const title = (entry, className) => {
    const box = make("span", className);
    for (const line of [entry.first, entry.second]) if (line) { const s = make("span", "", line); s.lang = han(line) ? "zh-Hant" : "en"; box.append(s, " "); }
    return box;
  };
  const day = (date) => { const [y, m, d] = (date ?? "").split("-"); return [y, m, d].filter(Boolean).join("."); };
  // the words around a hit in the full text
  const around = (entry, at, lead = 14) => {
    let from = Math.max(0, at - lead);
    if (from) from += Math.max(0, entry.text.slice(from, at).search(/[\s，。、]/) + 1);
    return (from ? "…" : "") + entry.text.slice(from, at + 130).trim() + "…";
  };
  const address = (hit) => {
    // the browser can go to a place in an article by its words, and marks them there
    if (!hit.snippet || hit.entry.url.includes("#")) return hit.entry.url;
    const { text } = hit.entry, at = hit.snippet.at;
    let end = at;
    const more = han(text[at]) ? /\p{Script=Han}/u : /[\p{L}\p{N}]/u;
    while (end < text.length && end - at < 24 && more.test(text[end])) end++;
    return `${hit.entry.url}#:~:text=${encodeURIComponent(text.slice(at, end)).replaceAll("-", "%2D")}`;
  };
  const option = (hit) => {
    const { entry } = hit, a = make("a", "hit");
    Object.assign(a, { href: address(hit), id: `${list.id}-${options.length}`, tabIndex: -1 });
    a.setAttribute("role", "option");
    a.setAttribute("aria-selected", "false");
    const text = make("span", "hit-text");
    text.append(title(entry, "hit-title"), make("span", "hit-note", hit.snippet ? around(entry, hit.snippet.at) : entry.note));
    const side = make("span", "hit-side");
    if (entry.date) side.append(make("span", "num", day(entry.date)));
    if (entry.side && entry.kind !== "project") side.append(make("span", "", entry.side));
    a.append(picture(entry), text, side);
    options.push({ a, hit });
    return a;
  };
  const group = (name, hits, all) => {
    const box = make("div", "finder-group"), head = make("div", "finder-head", name);
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", name);
    head.setAttribute("aria-hidden", "true");
    box.append(head, ...hits.map(option));
    if (all) {
      const more = make("button", "finder-more", `顯示全部 ${all.count} 筆 Show all ${all.count}`);
      more.type = "button";
      more.addEventListener("click", () => { const at = options.findIndex((o) => o.a === box.querySelector(".hit:last-of-type")); open.add(all.kind); render(false); select(at + 1); input.focus(); });
      box.append(more);
    }
    return box;
  };

  // ---- the chosen result, larger, at the side
  const show = (hit) => {
    view.replaceChildren();
    if (!hit) return;
    const { entry } = hit, pic = picture(entry);
    pic.className = "view-pic";
    const facts = make("dl");
    const fact = (name, value) => { if (value) facts.append(make("dt", "", name), make("dd", "", value)); };
    fact("日期 Date", day(entry.date));
    fact({ paper: "刊登 Venue", person: "單位 Affiliation", project: "補助 Funding", news: "分類 Category", course: "錄影 Video" }[entry.kind], entry.side);
    fact("位置 Place", location.host.replace(/:.*/, "") + decodeURI(entry.url.split("#")[0]));
    view.append(...(entry.image ? [pic] : []), title(entry, "view-title"), make("p", "", hit.snippet ? around(entry, hit.snippet.at, 60) : (entry.kind === "page" && entry.text) || entry.note), facts);
  };
  const select = (i, scroll = true) => {
    if (!options.length) { active = -1; input.removeAttribute("aria-activedescendant"); rule.style.transform = ""; return show(null); }
    options[active]?.a.setAttribute("aria-selected", "false");
    active = (i + options.length) % options.length;
    const { a, hit } = options[active];
    a.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", a.id);
    rule.style.transform = `translateX(${options.length > 1 ? active / (options.length - 1) * 100 : 0}%)`;
    if (scroll) active ? a.scrollIntoView({ block: "nearest" }) : (list.scrollTop = 0);
    show(hit);
  };

  // ---- everything for the present text
  const render = (reset = true) => {
    if (!entries) return;
    if (reset) open = new Set();
    const query = input.value.trim(), result = search(entries, query), top = list.scrollTop;
    clear.hidden = !input.value;
    options = []; active = -1;
    google.href = `https://www.google.com/search?${new URLSearchParams({ q: query, sitesearch: root.querySelector("[name=sitesearch]").value })}`;

    // how many there are of each kind; without words, all of them
    const pool = query ? result.hits : entries.map((entry) => ({ entry }));
    const count = Object.fromEntries(Object.keys(KINDS).map((k) => [k, pool.filter((h) => h.entry.kind === k).length]));
    if (kind && !count[kind]) kind = "";
    for (const b of kinds.children) {
      b.setAttribute("aria-pressed", b.value === kind);
      b.querySelector("small").textContent = b.value ? count[b.value] : pool.length;
      b.disabled = Boolean(b.value) && !count[b.value];
    }

    const groups = [];
    if (query || kind) {
      const by = new Map();
      for (const h of pool) if (!kind || h.entry.kind === kind) by.set(h.entry.kind, [...(by.get(h.entry.kind) ?? []), h]);
      for (const [k, hits] of by) {
        if (!query && k !== "page" && k !== "person") hits.sort((a, b) => (b.entry.date ?? "").localeCompare(a.entry.date ?? ""));
        const few = !kind && !open.has(k) && hits.length > FEW + 1;
        groups.push(group(KINDS[k].name, few ? hits.slice(0, FEW) : hits, few && { kind: k, count: hits.length }));
      }
    } else {
      const guess = root.hasAttribute("data-guess") ? guesses(entries) : [];
      if (guess.length) groups.push(group("也許是這頁 Did you mean", guess));
      const recent = storage().map((url) => entries.find((e) => e.url === url)).filter(Boolean).map((entry) => ({ entry }));
      if (recent.length && dialog) {
        const box = group("最近開啟 Recent", recent.slice(0, 3)), forget = make("button", "finder-forget", "清除 Clear");
        forget.type = "button";
        forget.addEventListener("click", () => { storage([]); render(); input.focus(); });
        box.append(forget);
        groups.push(box);
      }
      if (dialog) groups.push(group(KINDS.page.name, entries.filter((e) => e.kind === "page" && !e.part).map((entry) => ({ entry }))));
      if (guess.length < 3) groups.push(group("最新 Latest", [...entries].filter((e) => ["news", "paper"].includes(e.kind)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, dialog ? 4 : 3 - guess.length).map((entry) => ({ entry }))));
    }
    list.replaceChildren(...groups);
    root.toggleAttribute("data-empty", !options.length);
    input.setAttribute("aria-expanded", options.length > 0);
    if (!options.length) {
      const none = make("div", "finder-none");
      none.append(make("p", "", `找不到「${query}」`), Object.assign(make("p", "", `No results for “${query}”`), { lang: "en" }));
      const ask = Object.assign(make("a", "btn", `用 Google 搜尋 Search with Google`), { href: google.href, rel: "noopener" });
      none.append(ask);
      list.append(none);
      // the main pages stand below as ways on; Enter still goes to Google, so none of them is chosen
      if (dialog) { const ways = make("div", "finder-ways"); ways.append(...entries.filter((e) => e.kind === "page" && !e.part && e.url !== "/").map((e) => { const a = make("a", "", ""); a.href = e.url; a.append(title(e, "")); return a; })); list.append(ways); }
    }
    status.textContent = !query ? "" : !options.length ? "找不到 No results"
      : `${result.hits.length} 筆 ${result.hits.length === 1 ? "result" : "results"}${result.read ? `：${result.read}` : ""}${result.some ? " · 部分符合 partial match" : ""}`;
    mark(query ? list.querySelectorAll(".hit-title, .hit-note, .hit-side") : [], result.marks, "finder");
    select(0, reset);
    if (!reset) list.scrollTop = top;
  };

  // a wrong address still says something: /reserch/ -> Research, a cut address -> the one that begins like it, /2026/tasti -> TASTI 2026
  const guesses = (entries) => {
    let path = location.pathname;
    try { path = decodeURIComponent(path); } catch {}
    path = path.toLowerCase();
    const [name = "", more] = path.replace(/\.\w+$/, "").split("/").filter(Boolean), far = name.length > 5 ? 2 : 1;
    const main = !more && entries.find((e) => { const own = e.url.replaceAll("/", ""); return e.kind === "page" && !e.part && own && distance(name, own, far) <= far; });
    if (main) return [{ entry: main }];
    const same = (url) => { let n = 0; while (n < path.length && url[n] === path[n]) n++; return n / Math.max(path.length, url.length); };
    const [near] = entries.filter((e) => !e.url.includes("#")).map((entry) => ({ entry, same: same(decodeURI(entry.url).toLowerCase()) })).sort((a, b) => b.same - a.same);
    const words = path.replace(/\.\w+$|^\/404.*|index/g, "").split(/[/\-_.+\s]+/).filter((w) => w.length > 2 && !/^\d+$/.test(w) || han(w));
    const hits = words.length ? search(entries, words.join(" "), { loose: true }).hits : [];
    const list = hits.filter((h) => h.score > 6 && h.score > hits[0].score * .6).map((h) => h.entry);
    if (near?.same > .6) list.unshift(near.entry);
    return [...new Set(list)].slice(0, 3).map((entry) => ({ entry }));
  };

  // ---- hands
  input.addEventListener("input", (e) => { if (!composing && !e.isComposing) render(); });
  input.addEventListener("compositionstart", () => (composing = true));
  input.addEventListener("compositionend", () => { composing = false; render(); });
  input.addEventListener("keydown", (e) => {
    if (e.isComposing || composing || e.keyCode === 229) return;       // Enter and arrows belong to the input method now
    if (e.key === "ArrowDown") select(active + 1);
    else if (e.key === "ArrowUp") select(active - 1);
    else if (e.key === "Enter") { if (options[active]) options[active].a.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey })); else if (input.value.trim()) return; }
    else return;
    e.preventDefault();
  });
  list.addEventListener("pointermove", (e) => {
    const i = e.pointerType === "touch" ? -1 : options.findIndex((o) => o.a === e.target.closest(".hit"));
    if (i >= 0 && i !== active) select(i, false);
  });
  list.addEventListener("click", (e) => {
    const chosen = options.find((o) => o.a === e.target.closest(".hit"));
    if (!chosen) return;
    const { url } = chosen.hit.entry;
    storage([url, ...storage().filter((u) => u !== url)].slice(0, 6));
    if (dialog && !e.ctrlKey && !e.metaKey && !e.shiftKey) root.close();
  });
  $("form").addEventListener("submit", (e) => { if (options.length) e.preventDefault(); });      // nothing found: the form asks Google
  clear.addEventListener("click", () => { input.value = ""; render(); input.focus(); });
  if (dialog) {
    $("[data-close]").addEventListener("click", () => root.close());
    root.addEventListener("click", (e) => e.target === root && root.close());                    // outside
    // on a phone the window is as high as what the keyboard of the screen leaves free
    const seen = window.visualViewport, fits = () => { if (seen.scale > 1.01) return; root.style.setProperty("--seen", `${seen.height}px`); root.style.setProperty("--down", `${seen.offsetTop}px`); };
    if (seen) { for (const type of ["resize", "scroll"]) seen.addEventListener(type, fits); fits(); }
  }

  // ---- the filters by kind
  for (const [k, name] of [["", "全部 All"], ...Object.entries(KINDS).map(([k, v]) => [k, v.name])]) {
    const b = make("button", "chip", `${name} `);
    Object.assign(b, { type: "button", value: k });
    b.append(make("small"));
    b.setAttribute("aria-pressed", String(k === kind));
    b.addEventListener("click", () => { kind = kind === k ? "" : k; render(); b.scrollIntoView({ block: "nearest", inline: "nearest" }); if (matchMedia("(pointer: fine)").matches) input.focus(); });
    kinds.append(b);
  }

  // words can be handed over: document.dispatchEvent(new CustomEvent("finder:open", { detail: { query: "SAR" } }))
  const begin = (words) => {
    if (words) input.value = words;
    if (entries) return words && render();
    status.textContent = "讀取中 Loading";
    load(root.dataset.index).then((all) => { entries = all; status.textContent = ""; root.setAttribute("data-ready", ""); render(); }).catch(failed);
  };
  const failed = () => (status.textContent = "目錄讀不到，請改用 Google 搜尋。The index could not be loaded; please search with Google.");
  if (dialog) document.addEventListener("finder:open", (e) => { begin(e.detail?.query); input.select(); });
  begin(query);
}
