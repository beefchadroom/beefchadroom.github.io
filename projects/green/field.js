// Fields, closed curves and their integrals for the page on Green's theorem and Green's function.
// A field is a function (x, y) => [P, Q, dP/dx, dP/dy, dQ/dx, dQ/dy]. A closed curve is a list of points { x, y, n }.
// form "along": component along the curve and curl; form "out": component across the curve (to the right of the direction of travel,
// for a counterclockwise curve outwards) and divergence.
const ALG = {};  // plot.js looks here for the algorithm of a figure; this page has none
const ORANGE = "#ff7a00", GREY = "#777", TAU = 2 * Math.PI;
const sg = (v, d = 2) => { const r = +v.toFixed(d); return fx(r === 0 ? 0 : r, d).replace("-", "\u2212"); };  // with a real minus sign
const mix = (col, a) => (col === ORANGE ? `rgba(255, 122, 0, ${a})` : `rgba(70, 70, 70, ${a})`);

// ---- own formulas: x, y, r, numbers, + - * / ^ and functions. Every value carries its derivatives: [v, dv/dx, dv/dy] ----
const FUNS = { sin: a => [Math.sin(a), Math.cos(a)], cos: a => [Math.cos(a), -Math.sin(a)], tan: a => [Math.tan(a), 1 / Math.cos(a) ** 2], tanh: a => [Math.tanh(a), 1 - Math.tanh(a) ** 2], exp: a => [Math.exp(a), Math.exp(a)], ln: a => [Math.log(a), 1 / a], sqrt: a => [Math.sqrt(a), 0.5 / Math.sqrt(a)], abs: a => [Math.abs(a), Math.sign(a)] };
const VARS = { pi: () => [Math.PI, 0, 0], x: (x, y) => [x, 1, 0], y: (x, y) => [y, 0, 1], r: (x, y) => { const r = Math.hypot(x, y); return [r, x / r, y / r]; }, e: () => [Math.E, 0, 0] };
function formula(text) {  // throws an error if the text is not a formula
  const s = text.replace(/\s+/g, "").replace(/,/g, ".").replace(/[\u2212\u2013]/g, "-").replace(/[·×]/g, "*").replace(/²/g, "^2").replace(/³/g, "^3").replace(/π/g, "pi").toLowerCase(); let i = 0;
  const next = c => s[i] === c && ++i > 0, bad = () => { throw new Error("no formula: " + text); };
  const mul = (a, b) => (x, y) => { const p = a(x, y), q = b(x, y); return [p[0] * q[0], p[1] * q[0] + p[0] * q[1], p[2] * q[0] + p[0] * q[2]]; };
  const pow = (a, b) => (x, y) => {
    const p = a(x, y), q = b(x, y), v = p[0] ** q[0];
    if (q[1] === 0 && q[2] === 0) { const d = q[0] === 0 ? 0 : q[0] * p[0] ** (q[0] - 1); return [v, d * p[1], d * p[2]]; }
    const l = Math.log(p[0]); return [v, v * (q[1] * l + q[0] * p[1] / p[0]), v * (q[2] * l + q[0] * p[2] / p[0])];
  };
  const sum = () => { let a = product(); for (;;) { const plus = next("+"); if (!plus && !next("-")) return a; const l = a, r = product(), k = plus ? 1 : -1; a = (x, y) => { const p = l(x, y), q = r(x, y); return [p[0] + k * q[0], p[1] + k * q[1], p[2] + k * q[2]]; }; } };
  const product = () => { let a = sign(); for (;;) { if (next("*")) a = mul(a, sign()); else if (next("/")) a = mul(a, pow(sign(), () => [-1, 0, 0])); else if (i < s.length && /[a-z0-9.(]/.test(s[i])) a = mul(a, power()); else return a; } };
  const sign = () => { if (next("+")) return sign(); if (!next("-")) return power(); const a = sign(); return (x, y) => a(x, y).map(v => -v); };
  const power = () => { const a = atom(); return next("^") ? pow(a, sign()) : a; };
  const atom = () => {
    if (next("(")) { const a = sum(); return next(")") ? a : bad(); }
    const m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)/); if (m) { i += m[0].length; const v = +m[0]; return () => [v, 0, 0]; }
    for (const [f, d] of Object.entries(FUNS).sort((a, b) => b[0].length - a[0].length)) if (s.startsWith(f + "(", i)) { i += f.length + 1; const a = sum(); if (!next(")")) bad(); return (x, y) => { const p = a(x, y), [v, k] = d(p[0]); return [v, k * p[1], k * p[2]]; }; }
    for (const [v, f] of Object.entries(VARS)) if (s.startsWith(v, i)) { i += v.length; return f; }
    return bad();
  };
  const a = sum(); if (i < s.length) bad(); a(0.3, 0.4); return a;
}
const ownField = (p, q) => { const a = formula(p), b = formula(q); return (x, y) => { const u = a(x, y), v = b(x, y), o = [u[0], v[0], u[1], u[2], v[1], v[2]]; for (let i = 0; i < 6; i++) if (!Number.isFinite(o[i])) o[i] = 0; return o; }; };

// vortex or source of the strength 1 whose curl or divergence is spread over a Gaussian of the radius a: exp(-r^2/a^2) / (pi a^2)
function blob(x, y, a, turn) {
  const s = x * x + y * y, q = s / (a * a), e = Math.exp(-q), small = q < 1e-4, g = small ? (1 - q / 2) / (TAU * a * a) : (1 - e) / (TAU * s), d = small ? -1 / (2 * TAU * a ** 4) : (e / (a * a) - (1 - e) / s) / (TAU * s);
  const xx = g + 2 * x * x * d, yy = g + 2 * y * y * d, xy = 2 * x * y * d;
  return turn ? [-y * g, x * g, -xy, -yy, xx, xy] : [x * g, y * g, xx, xy, xy, yy];
}
const STRENGTH = tr("strength", "Stärke"), RADIUS = tr("radius of the core", "Radius des Kerns");
const FIELDS = {  // par: name, smallest, largest, start value; at: centre at the start, can be moved in the picture
  vortex: { name: tr("vortex", "Wirbel"), at: [0.5, 0.25], par: { q: [STRENGTH, -10, 10, 6], a: [RADIUS, 0.2, 2, 0.9] }, f: (x, y, p) => blob(x, y, p.a, true).map(v => p.q * v) },
  pair: { name: tr("two opposite vortices", "zwei gegenläufige Wirbel"), at: [0, 0], par: { q: [STRENGTH, 0, 10, 6], a: [RADIUS, 0.2, 1.5, 0.6], d: [tr("distance", "Abstand"), 0.4, 4, 2] }, f: (x, y, p) => { const l = blob(x + p.d / 2, y, p.a, true), r = blob(x - p.d / 2, y, p.a, true); return l.map((v, i) => p.q * (v - r[i])); } },
  rotation: { name: tr("rigid rotation", "starre Drehung"), at: [0, 0], par: { w: [tr("angular velocity ω", "Winkelgeschwindigkeit ω"), -1, 1, 0.5] }, f: (x, y, p) => [-p.w * y, p.w * x, 0, -p.w, p.w, 0] },
  shear: { name: tr("shear flow", "Scherströmung"), at: [0, 0], par: { s: [tr("velocity gradient", "Geschwindigkeitsgradient"), -1.5, 1.5, 1] }, f: (x, y, p) => [-p.s * y, 0, 0, -p.s, 0, 0] },
  source: { name: tr("source", "Quelle"), at: [0.5, 0.25], par: { q: [STRENGTH, -10, 10, 6], a: [RADIUS, 0.2, 2, 0.9] }, f: (x, y, p) => blob(x, y, p.a, false).map(v => p.q * v) },
  saddle: { name: tr("saddle", "Sattel"), at: [0, 0], par: { k: [STRENGTH, -1, 1, 0.6] }, f: (x, y, p) => [p.k * x, -p.k * y, p.k, 0, 0, -p.k] },
  own: { name: tr("own formula", "eigene Formel"), par: {} },
};

// ---- closed curves ----
const ring = (n, f) => Array.from({ length: n }, (_, i) => f(TAU * i / n));
const SHAPES = {  // corner points or points of a smooth curve, counterclockwise
  organ: { name: tr("organ", "Organ"), pts: [[1.5, 0.1], [1.45, 1], [0.7, 1.55], [-0.3, 1.45], [-1.15, 1.2], [-1.75, 0.45], [-1.6, -0.6], [-0.9, -1.35], [-0.2, -1.1], [0.15, -0.45], [0.75, -0.6]] },
  circle: { name: tr("circle", "Kreis"), pts: ring(12, a => [1.5 * Math.cos(a), 1.5 * Math.sin(a)]) },
  square: { name: tr("square", "Quadrat"), sharp: true, pts: [[1.4, -1.4], [1.4, 1.4], [-1.4, 1.4], [-1.4, -1.4]] },
  cshape: { name: tr("C shape", "C-Form"), pts: [[1.9, 0.95], [0.9, 1.75], [-0.6, 1.85], [-1.75, 1], [-1.95, -0.4], [-1.1, -1.6], [0.5, -1.85], [1.75, -1.25], [1.35, -0.65], [0.1, -0.95], [-0.85, -0.35], [-0.75, 0.55], [0.15, 0.85], [1.15, 0.35]] },
  eight: { name: tr("figure eight", "Acht"), pts: ring(16, a => [2 * Math.sin(a), 1.3 * Math.sin(2 * a)]) },
};
function spline(p) {  // second derivatives of the closed cubic spline through the points; the iteration converges to all digits
  const n = p.length, m = new Float64Array(n); for (let k = 0; k < 40; k++) for (let i = 0; i < n; i++) m[i] = (6 * (p[(i + n - 1) % n] - 2 * p[i] + p[(i + 1) % n]) - m[(i + n - 1) % n] - m[(i + 1) % n]) / 4; return m;
}
function closedCurve(pts, sharp, ccw = true, total = 720) {
  const n = pts.length, per = Math.max(2, Math.round(total / n)), X = pts.map(p => p[0]), Y = pts.map(p => p[1]), mx = sharp ? null : spline(X), my = sharp ? null : spline(Y), x = [], y = [];
  const val = (v, m, i, t) => { const j = (i + 1) % n; return (1 - t) * v[i] + t * v[j] - (m ? t * (1 - t) / 6 * ((2 - t) * m[i] + (1 + t) * m[j]) : 0); };
  for (let i = 0; i < n; i++) for (let k = 0; k < per; k++) { x.push(val(X, mx, i, k / per)); y.push(val(Y, my, i, k / per)); }
  if (!ccw) { x.reverse(); y.reverse(); }
  const s = [0]; for (let i = 0; i < x.length; i++) { const j = (i + 1) % x.length; s.push(s[i] + Math.hypot(x[j] - x[i], y[j] - y[i])); }
  return { x, y, n: x.length, s, length: s.at(-1), x0: Math.min(...x), x1: Math.max(...x), y0: Math.min(...y), y1: Math.max(...y) };
}
const outline = (g, c, X, Y, to = c.n) => { g.beginPath(); for (let i = 0; i <= to; i++) g[i ? "lineTo" : "moveTo"](X(c.x[i % c.n]), Y(c.y[i % c.n])); };
function pointOn(c, s) {  // position and direction after the path s
  let a = 0, b = c.n; while (b - a > 1) { const m = (a + b) >> 1; if (c.s[m] <= s) a = m; else b = m; }
  const j = (a + 1) % c.n, d = c.s[a + 1] - c.s[a] || 1, t = Math.min((s - c.s[a]) / d, 1);
  return { i: a, x: c.x[a] + t * (c.x[j] - c.x[a]), y: c.y[a] + t * (c.y[j] - c.y[a]), u: (c.x[j] - c.x[a]) / d, v: (c.y[j] - c.y[a]) / d };
}
function winding(c, x, y) {  // how many times the curve runs around the point, counterclockwise positive
  let w = 0; for (let i = 0; i < c.n; i++) { const j = (i + 1) % c.n, a = c.y[i], b = c.y[j]; if (a <= y !== b <= y && c.x[i] + (y - a) / (b - a) * (c.x[j] - c.x[i]) > x) w += b > a ? 1 : -1; } return w;
}

// ---- the two sides of the theorem ----
const piece = { along: (F, dx, dy) => F[0] * dx + F[1] * dy, out: (F, dx, dy) => F[0] * dy - F[1] * dx };
const density = { along: F => F[4] - F[3], out: F => F[2] + F[5] };
function around(c, f, form) {  // running sum along the curve, one value per point
  const o = [0], q = piece[form]; for (let i = 0; i < c.n; i++) { const j = (i + 1) % c.n; o.push(o[i] + q(f((c.x[i] + c.x[j]) / 2, (c.y[i] + c.y[j]) / 2), c.x[j] - c.x[i], c.y[j] - c.y[i])); } return o;
}
function crossings(c, y) {  // where the curve crosses a horizontal line: [x, +1 upwards or -1 downwards], from left to right
  const o = []; for (let i = 0; i < c.n; i++) { const j = (i + 1) % c.n, a = c.y[i], b = c.y[j]; if (a <= y !== b <= y) o.push([c.x[i] + (y - a) / (b - a) * (c.x[j] - c.x[i]), b > a ? 1 : -1]); } return o.sort((p, q) => p[0] - q[0]);
}
function across(c, f, form, rows = 600) {  // running sum over the area, line by line from the bottom to the top
  const o = [0], q = density[form], dy = (c.y1 - c.y0) / rows;
  for (let r = 0; r < rows; r++) {
    const y = c.y0 + (r + 0.5) * dy, k = crossings(c, y); let s = 0, w = 0;
    for (let i = k.length - 1; i > 0; i--) {  // between two crossings the area counts as often as the curve runs around it
      w += k[i][1]; if (!w) continue;
      const a = k[i - 1][0], n = Math.max(1, Math.ceil((k[i][0] - a) / dy / 4)), dx = (k[i][0] - a) / n; for (let m = 0; m < n; m++) s += w * q(f(a + (m + 0.5) * dx, y)) * dx;
    }
    o.push(o[r] + s * dy);
  }
  return o;
}

// ---- drawing ----
function arrow(g, x0, y0, x1, y1, col, w = 1.5, head = 7) {
  const L = Math.hypot(x1 - x0, y1 - y0); if (L < 1.5) return; const u = (x1 - x0) / L, v = (y1 - y0) / L, h = Math.min(head, 0.65 * L);
  g.strokeStyle = g.fillStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - 0.8 * u * h, y1 - 0.8 * v * h); g.stroke();
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - u * h - 0.5 * v * h, y1 - v * h + 0.5 * u * h); g.lineTo(x1 - u * h + 0.5 * v * h, y1 - v * h - 0.5 * u * h); g.fill();
}
const dot = (g, x, y, r, fill, line = "#000", w = 1.5) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = w; g.stroke(); } };
function write(g, t, x, y, { col = "#000", size = 14, align = "center", bold = false, back = false } = {}) {
  g.font = `${bold ? "bold " : ""}${size}px Arial, Helvetica, sans-serif`; g.textAlign = align; g.textBaseline = "middle";
  if (back) { const w = g.measureText(t)?.width ?? 0; g.fillStyle = "rgba(255, 255, 255, 0.85)"; g.fillRect(align === "center" ? x - w / 2 - 3 : align === "right" ? x - w - 3 : x - 3, y - size * 0.62, w + 6, size * 1.24); }
  g.fillStyle = col; g.fillText(t, x, y);
}
function arrows(g, f, { X, Y, x0, x1, y0, y1, d, k, most, col = "#b5b5b5", w = 1.1 }) {  // field on a grid; k: length per unit of the field, at most "most"
  for (let y = y0 + d / 2; y < y1; y += d) for (let x = x0 + d / 2; x < x1; x += d) { const F = f(x, y), L = Math.hypot(F[0], F[1]), q = L ? Math.min(k * L, most) / L / 2 : 0; arrow(g, X(x) - q * F[0], Y(y) + q * F[1], X(x) + q * F[0], Y(y) - q * F[1], col, w, 5); }
}
const nice = v => { const e = 10 ** Math.floor(Math.log10(v)), m = v / e; return (m <= 1 ? 1 : m <= 1.5 ? 1.5 : m <= 2 ? 2 : m <= 3 ? 3 : m <= 4 ? 4 : m <= 5 ? 5 : m <= 6 ? 6 : m <= 8 ? 8 : 10) * e; };
const stepOf = r => { const e = 10 ** Math.floor(Math.log10(r / 4)), m = r / 4 / e; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e; };
function span(lo, hi) {  // axis from lo to hi, widened to whole steps
  if (hi - lo < 1e-6) { lo -= 1; hi += 1; } const s = stepOf(hi - lo); return { a: Math.floor(lo / s + 1e-9) * s, b: Math.ceil(hi / s - 1e-9) * s, step: s, minor: s / 5 };
}
// a, b: values between which an area is coloured: orange above zero, grey below
function shade(f, pts, zero = 0) {
  const path = k => { const q = pts.map(([x, v]) => [x, k > 0 ? Math.max(v, zero) : Math.min(v, zero)]); return `M${f.x(pts[0][0]).toFixed(1)} ${f.y(zero).toFixed(1)}` + q.map(([x, v]) => `L${f.x(x).toFixed(1)} ${f.y(v).toFixed(1)}`).join("") + `L${f.x(pts.at(-1)[0]).toFixed(1)} ${f.y(zero).toFixed(1)}Z`; };
  return `<path d="${path(1)}" fill="${ORANGE}" fill-opacity="0.3"/><path d="${path(-1)}" fill="#464646" fill-opacity="0.25"/>`;
}
// dragging in a picture drawn in units of w x h. pick(x, y) returns null or a function move(x, y, first)
function drag(c, w, h, pick, hover = true) {
  const at = e => { const b = c.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * w, (e.clientY - b.top) / b.height * h]; }; let go = null;
  c.addEventListener("pointerdown", e => { const p = at(e); go = pick(...p) || null; if (go) { c.setPointerCapture(e.pointerId); go(...p, true); if (hover) c.style.cursor = "grabbing"; } });
  c.addEventListener("pointermove", e => { const p = at(e); if (go) go(...p, false); else if (hover) c.style.cursor = pick(...p) ? "grab" : ""; });
  for (const t of ["pointerup", "pointercancel"]) c.addEventListener(t, () => { go?.end?.(); go = null; });
  c.addEventListener("touchstart", e => { if (go) e.preventDefault(); }, { passive: false });  // the page scrolls unless something is held
}
const halves = host => {  // two panels side by side; label(text a, text b) writes their titles
  const d = el("div", { className: "two" }), P = [0, 1].map(() => { const text = el("p", { className: "panelname" }), pic = el("div"); d.append(el("div", {}, text, pic)); return [text, pic]; });
  host.append(d); return [P[0][1], P[1][1], (...q) => q.forEach((v, i) => (P[i][0].innerHTML = v))];
};
