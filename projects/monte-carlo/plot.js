// Graphs and controls of the Monte Carlo page, in the look of the lead-shielding page.
const $ = id => document.getElementById(id);
const DE = document.documentElement.lang === "de";
const tr = (en, de) => (DE ? de : en);
const fx = (v, d) => (DE ? v.toFixed(d).replace(".", ",") : v.toFixed(d));
const fn = v => (DE ? String(v).replace(".", ",") : String(v));
const num = s => parseFloat(String(s).replace(",", "."));
const COL = { photon: "#2f6fb3", electron: "#c0392b", positron: "#2e8b57", gold: "#b8860b", grey: "#999" };
const big = v => { const s = String(Math.round(v)); return s.length < 5 ? s : s.replace(/\B(?=(\d{3})+(?!\d))/g, "\u2009"); };  // 1 234 567
const paint = c => `rgb(${c.map(Math.round).join()})`;

// ---- axes: closed frame, major and minor ticks inside on all four sides, grid ----
// x, y: { a, b, log } with decades, or { a, b, step, minor } ; fmt: label, none: no labels
function frame({ x0, y0, w, h, x, y, xlab, ylab, title, back = "" }) {  // back: drawn below the grid
  const map = (ax, p, l, up) => v => { const t = ax.log ? Math.log(v / ax.a) / Math.log(ax.b / ax.a) : (v - ax.a) / (ax.b - ax.a); return up ? p + l * (1 - t) : p + l * t; };
  const px = map(x, x0, w), py = map(y, y0, h, true), eps = 1e-9;
  const ticks = ax => {  // [major, minor]
    if (!ax.log) { const seq = d => { const o = []; for (let i = Math.ceil(ax.a / d - eps); i * d <= ax.b + eps * d; i++) o.push(+(i * d).toFixed(6)); return o; }, M = seq(ax.step); return [M, seq(ax.minor ?? ax.step / 5).filter(v => !M.some(q => Math.abs(q - v) < eps))]; }
    const M = [], m = [];
    for (let d = 10 ** Math.floor(Math.log10(ax.a) + eps); d <= ax.b * (1 + eps); d *= 10) for (let i = 1; i < 10; i++) { const v = +(d * i).toPrecision(6); if (v >= ax.a * (1 - eps) && v <= ax.b * (1 + eps)) (i === 1 ? M : m).push(v); }
    return [M, m];
  };
  const [X1, X2] = ticks(x), [Y1, Y2] = ticks(y), x1 = x0 + w, y1 = y0 + h, inX = v => px(v) > x0 + 0.5 && px(v) < x1 - 0.5, inY = v => py(v) > y0 + 0.5 && py(v) < y1 - 0.5;
  let s = back + `<g stroke="#000" stroke-opacity="0.1" stroke-width="0.6">` + X2.filter(inX).map(v => `<path d="M${px(v)} ${y0}V${y1}"/>`).join("") + Y2.filter(inY).map(v => `<path d="M${x0} ${py(v)}H${x1}"/>`).join("");
  s += `</g><g stroke="#000" stroke-opacity="0.28" stroke-width="0.8">` + X1.filter(inX).map(v => `<path d="M${px(v)} ${y0}V${y1}"/>`).join("") + Y1.filter(inY).map(v => `<path d="M${x0} ${py(v)}H${x1}"/>`).join("") + "</g>";
  s += `<g stroke="#000" fill="none"><rect x="${x0}" y="${y0}" width="${w}" height="${h}" stroke-width="1.4"/><g stroke-width="1.1">`;
  for (const [T, L] of [[X1, 7], [X2, 4]]) s += T.map(v => `<path d="M${px(v)} ${y1}v${-L}M${px(v)} ${y0}v${L}"/>`).join("");
  for (const [T, L] of [[Y1, 7], [Y2, 4]]) s += T.map(v => `<path d="M${x0} ${py(v)}h${L}M${x1} ${py(v)}h${-L}"/>`).join("");
  s += `</g></g><g text-anchor="middle">`;
  const lab = (ax, v) => (ax.fmt ? ax.fmt(v) : ax.log && (v < 0.01 || v > 1000) ? `10<tspan dy="-4" font-size="9">${Math.round(Math.log10(v))}</tspan>` : fn(v));
  if (!x.none) s += X1.map(v => `<text x="${px(v)}" y="${y1 + 16}">${lab(x, v)}</text>`).join("");
  if (xlab) s += `<text x="${x0 + w / 2}" y="${y1 + 34}" font-size="13">${xlab}</text>`;
  if (title) s += `<text x="${x0 + w / 2}" y="${y0 - 7}" font-size="13">${title}</text>`;
  if (ylab) s += `<text transform="translate(${x0 - 42} ${y0 + h / 2}) rotate(-90)" font-size="13">${ylab}</text>`;
  s += `</g><g text-anchor="end">` + (y.none ? "" : Y1.map(v => `<text x="${x0 - 6}" y="${py(v) + 4}">${lab(y, v)}</text>`).join("")) + "</g>";
  const line = (pts, col, extra = "") => {
    let d = "", pen = false;
    for (const [a, b] of pts) {
      const ok = Number.isFinite(b) && (!y.log || b > y.a * 0.999) && b <= y.b * 1.001;
      if (ok) d += `${pen ? "L" : "M"}${px(a).toFixed(1)} ${py(b).toFixed(1)}`;
      pen = ok;
    }
    return `<path d="${d}" fill="none" stroke="${col}" stroke-width="3.1" stroke-linejoin="round" ${extra}/>`;
  };
  return { s, x: px, y: py, line };
}
// legend: a sample of every line, marker or area next to its name; items [name, kind, colour], kind: line, dash, dot, ring, area, wave
const LEG = 17;
function legend(x, y, items, width) {
  let s = `<rect x="${x}" y="${y}" width="${width}" height="${items.length * LEG + 7}" fill="#fff" stroke="#000" stroke-width="0.8"/>`;
  items.forEach(([name, kind, col], i) => {
    const m = y + 12 + i * LEG, a = x + 8;
    s += kind === "area" ? `<rect x="${a}" y="${m - 5}" width="26" height="10" ${col}/>`
      : kind === "dot" ? `<circle cx="${a + 13}" cy="${m}" r="3" fill="${col}"/>`
      : kind === "ring" ? `<circle cx="${a + 13}" cy="${m}" r="3.5" fill="#fff" stroke="${col}" stroke-width="1.5"/>`
      : kind === "wave" ? `<path d="M${a} ${m}q3.25 -8 6.5 0t6.5 0t6.5 0t6.5 0" fill="none" stroke="${col}" stroke-width="1.6"/>`
      : `<path d="M${a} ${m}h26" stroke="${col}" stroke-width="3.1" ${kind === "dash" ? DASH : ""}/>`;
    s += `<text x="${a + 33}" y="${m + 4}">${name}</text>`;
  });
  return s;
}
const DASH = `stroke-dasharray="6 4"`;
const svg = (w, h, inner) => `<svg viewBox="0 0 ${w} ${h}" font-family="Arial, Helvetica, sans-serif" font-size="12">${inner}</svg>`;
const words = (x, y, t, col = "#000", anchor = "start") => `<text x="${x}" y="${y}" fill="${col}" text-anchor="${anchor}">${t}</text>`;
const geo = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a * (b / a) ** (i / n));

// ---- controls below a figure ----
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const canvasHost = host => host.appendChild(el("div"));
const controls = host => host.querySelector(".figctl") || host.appendChild(el("div", { className: "figctl" }));
const button = (box, name, f) => { const b = el("button", { type: "button", textContent: name }); b.addEventListener("click", f); box.append(b); return b; };
function choice(box, name, values, now, f) {  // radio buttons; values: [value, name]
  for (const [v, t] of values) { const i = el("input", { type: "radio", name, checked: v === now }); i.addEventListener("change", () => f(v)); box.append(el("label", {}, i, " " + t)); }
}
function slider(box, { min, max, value, step = "any", label, show }, f) {  // show(value): text to the right
  const r = el("input", { type: "range", min, max, step, value }), out = el("span", { className: "val" }), t = () => (out.textContent = show ? show(+r.value) : "");
  r.setAttribute("aria-label", label); r.addEventListener("input", () => { t(); f(+r.value); });
  const l = el("label", { className: "slide" }, label + " ", r, out); box.append(l); t();
  return { set: v => { r.value = v; t(); }, get value() { return +r.value; }, el: r };
}
const calm = () => matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const SEEN = new Map();  // figures start when they come into view, and animations run only there
const eye = typeof IntersectionObserver === "function" ? new IntersectionObserver(list => { for (const e of list) SEEN.get(e.target)?.(e.isIntersecting); }, { rootMargin: "100px" }) : null;
function figure(id, make) {  // make(host, title) draws the figure and may return a function told whether the figure is visible
  const host = $(id); if (!host) return;
  const head = el("span"); host.append(el("p", { className: "figtitle" }, head, ...(ALG[id] ? [" ", algButton(id)] : []))); const no = [...document.querySelectorAll("figure.fig")].indexOf(host) + 1, title = t => (head.innerHTML = `${tr("Fig.", "Abb.")} ${no}. ${t}`);  // heading: what is plotted, for which set-up, against what
  let run = null, made = false;
  SEEN.set(host, on => { if (on && !made) { made = true; run = make(host, title) || null; } run?.(on); });
  eye ? eye.observe(host) : (make(host, title));
}
// loop(f): f(dt) once per frame while on and visible; returns { on, seen }
function loop(f) {
  let on = false, seen = false, id = 0, last = 0;
  const tick = t => { id = 0; if (!on || !seen) return; const dt = last ? Math.min((t - last) / 1000, 0.1) : 0; last = t; f(dt); go(); };
  const go = () => { if (!id && on && seen) id = requestAnimationFrame(tick); };
  return { get on() { return on; }, set on(v) { on = v; last = 0; go(); }, set seen(v) { seen = v; last = 0; go(); } };
}
function canvas(host, w, h) {  // sharp on every screen; drawn in units of w x h
  const c = el("canvas"), k = Math.min(window.devicePixelRatio || 1, 2) * 1.25; c.width = w * k; c.height = h * k; const g = c.getContext("2d"); g.setTransform?.(k, 0, 0, k, 0, 0); host.append(c); return [c, g];
}
