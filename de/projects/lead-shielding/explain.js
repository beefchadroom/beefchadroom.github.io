// Graphs and animations of the Physics pop-up. Drawn when it is opened for the first time; an animation runs only while it
// is visible. Curves come from the functions of the simulation, from explain-data.js and (electron cloud) from explain-worker.js.
const XC = { water: "#2f6fb3", lead: "#555", compton: "#2f6fb3", pair: "#c0392b", photo: "#2e8b57", scat: "#2f6fb3", el: "#c0392b", cont: "#b8860b" };
const paint = c => `rgb(${c.map(Math.round).join()})`;
const XST = [["water", 10], ["lead", 3], ["water", 5]], XL = 18;
const X = { E: 10, B: "15X", T0: 5, theta: 40, single: false, anim: [] };

// ---- axes as in the graph of D_max (sim.js): closed frame, major and minor ticks inside on all four sides, grid ----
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
const DEPTH = { a: 0, b: XL, step: 5, minor: 1 };
const layers = (px, y, h) => { let s = "", z = 0; for (const [m, t] of XST) { s += `<rect x="${px(z)}" y="${y}" width="${px(z + t) - px(z)}" height="${h}" fill="${paint(tint(m))}"/>`; z += t; } return s; };

// ---- heading above a graph: "Fig. n." and what is plotted, for which set-up, against what; numbered in the order of the page ----
function heading(host) {
  let p = host.querySelector(".figtitle"), last = null;
  if (!p) { p = document.createElement("p"); p.className = "figtitle"; p.append(document.createElement("span"), ...(ALG[host.id] ? [" ", algButton(host.id)] : [])); host.prepend(p); }
  const no = [...document.querySelectorAll("figure.fig")].indexOf(host) + 1;
  return t => { if (t !== last) p.firstChild.innerHTML = `${tr("Fig.", "Abb.")} ${no}. ${(last = t).replace(/(\d) (MeV|MV|MU|cm)/g, "$1\u00a0$2")}`; };  // animations call it for every picture; a number stays with its unit
}
const layerText = list => { const t = list.map(([m, d]) => `${fn(+d.toFixed(2))} cm ${matName(m)}`); return t.length > 1 ? t.slice(0, -1).join(", ") + tr(" and ", " und ") + t.at(-1) : t[0]; };
const beamText = B => tr(`${beamName(B)} photon beam`, `${beamName(B).replace(" ", "-")}-Photonenstrahl`);
const FIELDTEXT = tr("field 10 × 10 cm², SSD 100 cm, 100 MU", "Feld 10 × 10 cm², SSD 100 cm, 100 MU");  // of explain-data.js

// ---- controls: choice of a value, and play / pause with a slider for the time ----
function choice(host, values, key, unit, redraw) {
  const box = document.createElement("div"); box.className = "figctl";
  for (const v of values) {
    const l = document.createElement("label"), i = document.createElement("input");
    i.type = "radio"; i.name = host.id + key; i.value = v; i.checked = X[key] === v;
    i.addEventListener("change", () => { X[key] = v; document.querySelectorAll(`#physics .fig input[data-key="${key}"]`).forEach(o => (o.checked = o.value === String(v))); redraw(); });
    i.dataset.key = key; l.append(i, unit ? ` ${v} ${unit}` : ` ${beamName(v)}`); box.append(l);
  }
  host.append(box);
}
const controls = host => host.querySelector(".figctl") || host.appendChild(Object.assign(document.createElement("div"), { className: "figctl" }));
const slider = max => { const r = document.createElement("input"); r.type = "range"; r.min = 0; r.max = max; r.step = "any"; return r; };
function animate(host, seconds, draw) {  // draw(t), t from 0 to 1; holds the end for a moment, then starts again
  const box = controls(host), b = document.createElement("button"), r = slider(1), still = matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  b.type = "button"; r.setAttribute("aria-label", tr("time", "Zeit")); box.append(b, r);
  const a = { t: still ? 1 : 0, on: !still, seen: false, last: 0, raf: 0 };
  const show = () => { const t = Math.min(a.t, 1); r.value = t; draw(t); }, name = () => (b.textContent = a.on ? tr("pause", "Pause") : tr("play", "Start"));
  const tick = now => {
    a.raf = 0;
    if (!a.on || !a.seen) return;
    if (a.last) a.t += Math.min(now - a.last, 100) / 1000 / seconds;
    a.last = now;
    if (a.t > 1 + 1.5 / seconds) { a.t = 0; a.again?.(); }
    show(); a.raf = requestAnimationFrame(tick);
  };
  a.go = () => { a.last = 0; if (!a.raf && a.on && a.seen) a.raf = requestAnimationFrame(tick); };
  a.show = show; a.host = host;
  b.addEventListener("click", () => { a.on = !a.on; if (a.on && a.t >= 1) { a.t = 0; a.again?.(); } name(); a.go(); });
  r.addEventListener("input", () => { a.on = false; a.t = +r.value; name(); show(); });
  name(); show(); X.anim.push(a);
  return a;
}
const canvasHost = host => { const d = document.createElement("div"); host.append(d); return d; };

// ---- photons through the layers: photon i of 40 interacts where the exponential law reaches the share (i + 1/2) / 40 ----
function figAtten(host) {
  const title = heading(host), pic = canvasHost(host), W = 900, x0 = 60, w = 824, N = 40, Y = 24, G = 252, px = z => x0 + w * z / XL, yr = i => Y + 8 + i * 4.6;  // Y, G: top of the paths and of the graph
  let stop = [];
  const path = z => depthPath(X.E, z, XST), prep = () => {
    stop = Array.from({ length: N }, (_, k) => { const q = -Math.log(1 - ((k * 17 % N) + 0.5) / N); if (q > path(XL)) return Infinity; let a = 0, b = XL; for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if (path(c) < q) a = c; else b = c; } return a; });
  };
  prep();
  const draw = t => {
    title(tr(`Attenuation of primary photons of ${X.E} MeV as a function of depth, in ${layerText(XST)}, without the inverse square law`, `Schwächung von Primärphotonen mit ${X.E} MeV in Abhängigkeit von der Tiefe, in ${layerText(XST)}, ohne Abstandsquadratgesetz`));
    const z = t * XL, f = frame({ x0, y0: G, w, h: 150, title: tr("Primary fluence, relative to the surface", "Primärfluenz, relativ zur Oberfläche"), x: DEPTH, y: { a: 0, b: 1, step: 0.2, minor: 0.1 }, xlab: tr("depth (cm)", "Tiefe (cm)"), ylab: "Φ / Φ₀", back: layers(px, G, 150) });
    let s = words(x0 + w / 2, Y - 7, `<tspan font-size="13">${tr("Paths of 40 primary photons up to their first interaction", "Bahnen von 40 Primärphotonen bis zur ersten Wechselwirkung")}</tspan>`, "#000", "middle") + layers(px, Y, 194) + `<rect x="${x0}" y="${Y}" width="${w}" height="194" fill="none" stroke="#000" stroke-width="1.4"/>`;
    stop.forEach((d, i) => {
      const e = Math.min(z, d), y = yr(i);
      s += `<path d="M${x0} ${y}H${px(e)}" stroke="#000" stroke-opacity="0.25"/>`;
      s += d <= z ? `<circle cx="${px(d)}" cy="${y}" r="3" fill="#fff" stroke="#c0392b" stroke-width="1.4"/>` : `<circle cx="${px(e)}" cy="${y}" r="2.2"/>`;
    });
    const pts = []; for (let q = 0; q <= z + 1e-9; q += 0.1) pts.push([q, Math.exp(-path(q))]); pts.push([z, Math.exp(-path(z))]);
    s += legend(px(XL) - 208, Y + 8, [[tr("primary photon", "Primärphoton"), "dot", "#000"], [tr("interaction", "Wechselwirkung"), "ring", XC.pair]], 200);
    s += f.s + f.line(pts, "#000") + legend(px(XL) - 208, G + 8, [[tr("primary fluence", "Primärfluenz") + `: ${fx(100 * Math.exp(-path(z)), 0)} %`, "line", "#000"]], 200);
    pic.innerHTML = svg(W, 442, s);
  };
  choice(host, [6, 10, 15], "E", "MeV", redraw);
  const a = animate(host, 6, draw);
  return () => { prep(); a.show(); };
}

// ---- interaction coefficients ----
const pairXS = (m, E) => {  // from the table, interpolated without the steep factor (E - 2 m c^2)^2 of the threshold
  const { E: a, pair: y } = MAT[m].xs, q = v => (v - 2 * ME) ** 2; let i = a.findIndex((v, k) => v > E && y[k] > 0); if (i < 0) i = a.length - 1;
  if (E <= 2 * ME) return 0;
  if (!(y[i - 1] > 0)) return y[i] / q(a[i]) * q(E);
  const t = Math.log(E / a[i - 1]) / Math.log(a[i] / a[i - 1]);
  return Math.exp((1 - t) * Math.log(y[i - 1] / q(a[i - 1])) + t * Math.log(y[i] / q(a[i]))) * q(E);
};
const comptonXS = (m, E) => NA * MAT[m].ZA * sigC(E) * xsAt(m, "bound", E);
function figXs(host) {
  heading(host)(tr("Mass attenuation coefficient of water and lead as a function of the photon energy, by type of interaction, without coherent scattering", "Massenschwächungskoeffizient von Wasser und Blei in Abhängigkeit von der Photonenenergie, nach Art der Wechselwirkung, ohne kohärente Streuung"));
  let s = "";
  ["water", "lead"].forEach((m, k) => {
    const f = frame({ x0: 62 + k * 444, y0: 24, w: 376, h: 290, x: { a: 0.1, b: 20, log: true }, y: { a: 1e-3, b: 10, log: true }, title: matName(m), xlab: tr("photon energy (MeV)", "Photonenenergie (MeV)"), ylab: k ? "" : "μ/ρ (cm²/g)" });
    const E = geo(0.1, 20, 160), c = E.map(e => comptonXS(m, e)), p = E.map(e => pairXS(m, e)), h = E.map(e => xsAt(m, "photo", e)), at = v => E.map((e, i) => [e, v[i]]);
    s += f.s + f.line(at(c.map((v, i) => v + p[i] + h[i])), "#000") + f.line(at(c), XC.compton) + f.line(at(p), XC.pair) + f.line(at(h), XC.photo);
    if (!k) s += legend(f.x(20) - 158, 34, [[tr("total", "gesamt"), "line", "#000"], ["Compton", "line", XC.compton], [tr("pair production", "Paarbildung"), "line", XC.pair], [tr("photoelectric effect", "Photoeffekt"), "line", XC.photo]], 148);
  });
  canvasHost(host).innerHTML = svg(900, 356, s);
}

// ---- Compton kinematics with the angle as a slider ----
function figCompton(host) {
  const title = heading(host), pic = canvasHost(host), wave = (x, y, L, dir) => {  // photon as a wavy line
    const n = Math.max(Math.round(L / 1.5), 2), c = Math.cos(dir), q = Math.sin(dir); let d = "";
    for (let i = 0; i <= n; i++) { const r = L * i / n, a = 4 * Math.sin(r / 2.2) * Math.min(1, r / 6, (L - r) / 6); d += `${i ? "L" : "M"}${(x + r * c + a * q).toFixed(1)} ${(y - r * q + a * c).toFixed(1)}`; }
    return `<path d="${d}" fill="none" stroke="${XC.compton}" stroke-width="1.6"/>`;
  };
  const draw = () => {
    const th = X.theta * Math.PI / 180, e = X.E / ME, Ep = X.E / (1 + e * (1 - Math.cos(th))), T = X.E - Ep, cx = 215, cy = 150, L = 190;
    const te = T > 1e-9 ? Math.acos(comptonCos(X.E, T)) : Math.PI / 2, deg = v => fx(v * 180 / Math.PI, 0) + "°";
    title(tr(`Compton scattering of a ${X.E} MeV photon by a free electron, for a photon scattering angle of θ = ${fx(X.theta, 0)}°`, `Compton-Streuung eines Photons mit ${X.E} MeV an einem freien Elektron, für einen Streuwinkel des Photons von θ = ${fx(X.theta, 0)}°`));
    let s = words(219, 17, `<tspan font-size="13">${tr("Directions and energies, line length proportional to energy", "Richtungen und Energien, Linienlänge proportional zur Energie")}</tspan>`, "#000", "middle") + `<path d="M${cx} ${cy}H415" stroke="#999" stroke-dasharray="2 4"/>` + wave(cx - L, cy, L - 6, 0) + wave(cx, cy, Math.max(L * Ep / X.E, 5), th);
    s += `<path d="M${cx} ${cy}l${L * T / X.E * Math.cos(te)} ${L * T / X.E * Math.sin(te)}" stroke="#c0392b" stroke-width="2.4"/><circle cx="${cx}" cy="${cy}" r="4"/>`;
    s += legend(24, 296, [[tr("incident photon", "einfallendes Photon") + `: E = ${X.E} MeV`, "wave", XC.compton], [tr("scattered photon", "gestreutes Photon") + `: E′ = ${fx(Ep, 2)} MeV, θ = ${fx(X.theta, 0)}°`, "wave", XC.compton], [tr("electron", "Elektron") + `: T = ${fx(T, 2)} MeV, θₑ = ${deg(te)}`, "line", XC.pair]], 390);
    // d sigma / d theta, scaled to its maximum
    const p = a => { const u = 1 - Math.cos(a), xi = 1 / (1 + e * u); return Math.sin(a) * xi * xi * (xi + 1 / xi - Math.sin(a) ** 2); };
    const pts = Array.from({ length: 361 }, (_, i) => [i / 2, p(i * Math.PI / 360)]), top = Math.max(...pts.map(q => q[1]));
    const f = frame({ x0: 496, y0: 24, w: 388, h: 290, title: tr("Distribution of the scattering angle (Klein–Nishina)", "Verteilung des Streuwinkels (Klein–Nishina)"), x: { a: 0, b: 180, step: 45, minor: 15 }, y: { a: 0, b: 1, step: 0.2, minor: 0.1 }, xlab: tr("photon scattering angle θ (°)", "Streuwinkel θ des Photons (°)"), ylab: "dσ/dθ (" + tr("max.", "Max.") + " = 1)" });
    s += f.s + f.line(pts.map(([a, v]) => [a, v / top]), "#000") + `<circle cx="${f.x(X.theta)}" cy="${f.y(p(th) / top)}" r="5" fill="${XC.compton}"/><circle class="grab" cx="${f.x(X.theta)}" cy="${f.y(p(th) / top)}" r="14" fill="none" pointer-events="all"/>` + legend(f.x(180) - 186, 34, [["Klein–Nishina", "line", "#000"], [tr("selected angle", "gewählter Winkel"), "dot", XC.compton]], 176);
    pic.innerHTML = svg(900, 362, s);
  };
  choice(host, [6, 10, 15], "E", "MeV", redraw);
  const box = controls(host), r = slider(180); r.value = X.theta; r.setAttribute("aria-label", tr("photon scattering angle", "Streuwinkel des Photons"));
  r.addEventListener("input", () => { X.theta = +r.value; draw(); }); box.append("0°", r, "180°");
  pic.addEventListener("pointerdown", ev => {  // the point in the graph sets the same angle: 180° are 388 units of the 900 wide figure
    if (!ev.target.classList.contains("grab")) return;
    ev.preventDefault(); pic.setPointerCapture(ev.pointerId);
    const deg = e => e.clientX * 900 / pic.getBoundingClientRect().width / 388 * 180, d = X.theta - deg(ev);
    const move = e => { r.value = X.theta = Math.min(Math.max(deg(e) + d, 0), 180); draw(); };
    const end = () => { pic.removeEventListener("pointermove", move); pic.removeEventListener("pointerup", end); pic.removeEventListener("pointercancel", end); };
    pic.addEventListener("pointermove", move); pic.addEventListener("pointerup", end); pic.addEventListener("pointercancel", end);
  });
  draw();
  return draw;
}

// ---- start energies ----
function figSpec(host) {
  const title = heading(host), pic = canvasHost(host), draw = () => {
    title(tr(`Energy spectrum of the electrons and positrons released by ${X.E} MeV photons in water and lead, per interacting photon, without photoelectrons`, `Energiespektrum der von Photonen mit ${X.E} MeV in Wasser und Blei freigesetzten Elektronen und Positronen, pro wechselwirkendem Photon, ohne Photoelektronen`));
    let s = "";
    ["water", "lead"].forEach((m, k) => {
      const E = X.E, M = MAT[m], n = 150, tot = muTot(m, E), curve = (kind, tm, per) => spectrum(m, E, kind, n).map(([T, w]) => [T, w * n / tm * M[kind][E] / tot * per]);
      const c = curve("compton", comptonTmax(E), 1), p = curve("pair", E - 2 * ME, 2), cw = MAT.water.compton[E] / muTot("water", E), most = cw * n / comptonTmax(E) * spectrum("water", E, "compton", n).at(-1)[1], top = [0.4, 0.6, 0.8, 1, 1.2, 1.6, 2].find(v => v > most);
      const f = frame({ x0: 62 + k * 444, y0: 24, w: 376, h: 230, x: { a: 0, b: E, step: E === 15 ? 5 : 2, minor: 1 }, y: { a: 0, b: top, step: 0.2, minor: 0.1 }, title: matName(m), xlab: tr("kinetic energy T (MeV)", "kinetische Energie T (MeV)"), ylab: k ? "" : tr("electrons per MeV", "Elektronen pro MeV") });
      s += f.s + f.line(c, XC.compton) + f.line(p, XC.pair);
      if (k) s += legend(f.x(0) + 12, 34, [[tr("Compton electrons", "Compton-Elektronen"), "line", XC.compton], [tr("pairs (e⁻ and e⁺)", "Paare (e⁻ und e⁺)"), "line", XC.pair]], 166);
    });
    pic.innerHTML = svg(900, 298, s);
  };
  choice(host, [6, 10, 15], "E", "MeV", redraw);
  draw();
  return draw;
}

// ---- stopping power, range and length over which the direction is forgotten (lambda from the worker) ----
function figStop(host, lam) {  // drawn again when lambda is there
  heading(host)(tr("Stopping power, range and transport mean free path of electrons in water and lead as a function of their kinetic energy", "Bremsvermögen, Reichweite und Transportweglänge von Elektronen in Wasser und Blei in Abhängigkeit von ihrer kinetischen Energie"));
  const T = geo(0.1, 20, 80), at = g => T.map(t => [t, g(t)]), ax = { a: 0.1, b: 20, log: true }, xlab = tr("kinetic energy T (MeV)", "kinetische Energie T (MeV)"), W = matName("water"), P = matName("lead");
  const l = frame({ x0: 62, y0: 24, w: 376, h: 290, title: tr("Mass stopping power: collisions and radiation", "Massenbremsvermögen: Stöße und Strahlung"), x: ax, y: { a: 0.001, b: 100, log: true }, xlab, ylab: "S/ρ (MeV cm²/g)" });
  const r = frame({ x0: 506, y0: 24, w: 376, h: 290, title: tr("CSDA range R and transport mean free path λ", "CSDA-Reichweite R und Transportweglänge λ"), x: ax, y: { a: 0.001, b: 100, log: true }, xlab, ylab: "R, λ (g/cm²)" });
  let s = l.s + r.s;
  for (const m of ["water", "lead"]) {
    s += l.line(at(t => sCol(m, t)), XC[m]) + l.line(at(t => sRad(m, t)), XC[m], DASH) + r.line(at(t => range(m, t)), XC[m]);
    if (lam) s += r.line(lam.T.map((t, i) => [t, lam[m][i]]), XC[m], DASH);
  }
  const four = (a, b) => [[`${a}, ${W}`, "line", XC.water], [`${a}, ${P}`, "line", XC.lead], [`${b}, ${W}`, "dash", XC.water], [`${b}, ${P}`, "dash", XC.lead]];
  s += legend(74, 34, four("S_col", "S_rad").map(([n, ...q]) => [n.replace(/_(...)/, (_, i) => `<tspan dy="3" font-size="9">${i}</tspan><tspan dy="-3">\u200b</tspan>`), ...q]), 118) + legend(518, 34, four("R", "λ"), 104);
  (host.querySelector("div") ?? canvasHost(host)).innerHTML = svg(900, 356, s);
}

// ---- electrons from a point: position of the electrons (black) and deposited energy (colour), water and lead side by side ----
function figCloud(host, ask) {
  const title = heading(host), row = document.createElement("div"); row.className = "clouds"; host.append(row);
  const { W, H, Z0, span, steps } = CLOUD, F = 4, BX = { x0: 56, y0: 24, w: 376, h: 376 * H / W }, SW = 440, SH = BX.y0 + BX.h + 42;  // F: enlargement; BX: frame in the picture
  const parts = ["water", "lead"].map(m => {
    const d = document.createElement("div"), c = document.createElement("canvas"), o = document.createElement("div"), small = document.createElement("canvas");
    small.width = W; small.height = H; c.width = W * F; c.height = H * F;
    c.style.cssText = `left:${100 * BX.x0 / SW}%;top:${100 * BX.y0 / SH}%;width:${100 * BX.w / SW}%;height:${100 * BX.h / SH}%`;
    d.append(c, o); row.append(d);
    return { m, small, o: small.getContext("2d"), g: c.getContext("2d"), pic: o, runs: {}, paths: {}, next: {} };  // paths: the electrons shown, next: those of the next run, by energy
  });
  const over = (p, R, T, paths) => {  // frame, grid and markers; axes in cm (water) or mm (lead)
    const mm = p.m === "lead", u = R * (mm ? 10 : 1), step = [0.1, 0.2, 0.5, 1, 2, 5].find(v => v > u * span / 7), hh = span * H / W / 2;
    const f = frame({ ...BX, x: { a: -Z0 * u, b: (span - Z0) * u, step }, y: { a: -hh * u, b: hh * u, step }, title: `${matName(p.m)}, ${typeof T === "number" ? `T = ${fx(T, 1)} MeV` : T}`, xlab: tr("depth", "Tiefe") + (mm ? " (mm)" : " (cm)"), ylab: tr("lateral", "lateral") + (mm ? " (mm)" : " (cm)") });
    p.pic.innerHTML = svg(SW, SH, f.s + (paths ? `<clipPath id="cut-${p.m}"><rect x="${BX.x0}" y="${BX.y0}" width="${BX.w}" height="${BX.h}"/></clipPath><g clip-path="url(#cut-${p.m})">${paths(v => f.x(v * (mm ? 10 : 1)), v => f.y(v * (mm ? 10 : 1)))}</g>` : "") + `<path d="M${f.x(u)} ${BX.y0}V${BX.y0 + BX.h}" stroke="#000" stroke-width="1.4" stroke-dasharray="2 4"/><circle cx="${f.x(0)}" cy="${f.y(0)}" r="4" fill="none" stroke="#000" stroke-width="1.4"/>`);
  };
  const draw = t => {
    title(X.single ? tr(`Paths of 20 electrons with an initial energy of ${X.T0} MeV, emitted from a point in water and in lead`, `Bahnen von 20 Elektronen mit einer Anfangsenergie von ${X.T0} MeV, von einem Punkt in Wasser und in Blei emittiert`)
      : tr(`Position and deposited energy of electrons with an initial energy of ${X.T0} MeV, emitted from a point in water and in lead`, `Ort und deponierte Energie von Elektronen mit einer Anfangsenergie von ${X.T0} MeV, von einem Punkt in Wasser und in Blei emittiert`));
    for (const p of parts) {
      const q = p.runs[X.T0], ways = p.paths[X.T0];
      if (!q || !p.g || (X.single && !ways)) { p.pic.innerHTML = svg(SW, SH, `<rect x="${BX.x0}" y="${BX.y0}" width="${BX.w}" height="${BX.h}" fill="none" stroke="#000" stroke-width="1.4"/>` + words(BX.x0 + BX.w / 2, BX.y0 - 7, matName(p.m) + tr(": computing …", ": rechnet …"), "#000", "middle")); p.g?.clearRect?.(0, 0, W * F, H * F); continue; }
      if (X.single) {  // 20 paths up to the path length s, each with its electron; the end: the longest of the 20 paths
        const g = p.g, s = t * Math.max(...ways.map(w => w.at(-1)[0])), mm = p.m === "lead";
        g.fillStyle = paint(tint(p.m)); g.fillRect(0, 0, W * F, H * F);
        over(p, q.R, tr("path length", "Weglänge") + ` ${fx(s * (mm ? 10 : 1), 2)} ${mm ? "mm" : "cm"}`, (x, y) => ways.map(w => {
          const n = w.findIndex(r => r[0] > s), done = n < 0, a = w[n - 1], b = w[n], v = done ? 0 : (s - a[0]) / (b[0] - a[0]), end = done ? w.at(-1) : a.map((c, k) => c + v * (b[k] - c));
          const pts = [...(done ? w : w.slice(0, n)), end].map(r => `${x(r[1]).toFixed(1)} ${y(r[2]).toFixed(1)}`);
          return `<path d="M${pts.join("L")}" fill="none" stroke="${XC.el}" stroke-width="1.1" stroke-linejoin="round"/><circle cx="${x(end[1])}" cy="${y(end[2])}" r="2.6" ${done ? `fill="#fff" stroke="#000"` : ""}/>`;
        }).join(""));
        continue;
      }
      const k = Math.round(t * steps), at = a => a.subarray(k * W * H, (k + 1) * W * H), im = p.o.createImageData(W, H), D = at(q.dep), N = at(q.now), bg = tint(p.m);
      let peak = 0; for (const v of N) peak = Math.max(peak, v);
      for (let i = 0; i < W * H; i++) {
        const f = Math.min(Math.sqrt(D[i] / q.top), 1), a = Math.min(f * 1.6, 0.9), c = turbo(f), e = 0.85 * Math.sqrt(N[i] / peak) * Math.min(1, 1.25 - t);
        for (let b = 0; b < 3; b++) im.data[4 * i + b] = (bg[b] * (1 - a) + c[b] * a) * (1 - e);
        im.data[4 * i + 3] = 255;
      }
      p.o.putImageData(im, 0, 0); p.g.imageSmoothingEnabled = true; p.g.imageSmoothingQuality = "high"; p.g.drawImage(p.small, 0, 0, W * F, H * F);
      over(p, q.R, q.T[k]);
    }
  };
  // legend with the colour scale
  const key = document.createElement("div"), grad = Array.from({ length: 11 }, (_, i) => `<stop offset="${i / 10}" stop-color="${paint(turbo(i / 10))}"/>`).join("");
  const names = () => (key.innerHTML = svg(900, 28, `<defs><linearGradient id="dep">${grad}</linearGradient><radialGradient id="den"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><rect x="56" y="1" width="826" height="26" fill="#fff" stroke="#000" stroke-width="0.8"/>`
    + (X.single ? `<path d="M66 14h40" stroke="${XC.el}" stroke-width="1.4"/>` + words(114, 18, tr("path of an electron", "Bahn eines Elektrons")) + `<circle cx="292" cy="14" r="3"/>` + words(302, 18, tr("electron", "Elektron")) + `<circle cx="412" cy="14" r="3" fill="#fff" stroke="#000"/>` + words(422, 18, tr("stopped electron", "gestopptes Elektron"))
      : `<rect x="66" y="8" width="70" height="12" fill="url(#dep)" stroke="#000" stroke-width="0.6"/>` + words(144, 18, tr("deposited energy, 0 to max. (√ scale)", "deponierte Energie, 0 bis Max. (√-Skala)"))
    + `<ellipse cx="412" cy="14" rx="13" ry="9" fill="url(#den)"/>` + words(432, 18, tr("electrons", "Elektronen")))
    + `<circle cx="566" cy="14" r="4" fill="none" stroke="#000" stroke-width="1.4"/>` + words(578, 18, tr("emission point", "Emissionspunkt")) + `<path d="M712 5v18" stroke="#000" stroke-width="1.4" stroke-dasharray="2 4"/>` + words(722, 18, tr("CSDA range", "CSDA-Reichweite"))));
  names(); host.append(key);
  let a = null;
  const want = () => { for (const p of parts) if (!p.runs[X.T0]) ask(p.m, X.T0, d => { p.runs[d.T0] = d.frames; a?.show(); }); more(); };
  // new electrons for every run: the next ones are drawn while the present ones are shown
  const more = () => { if (X.single) for (const p of parts) if (!p.next[X.T0]) ask(p.m, X.T0, d => { if (p.paths[d.T0]) p.next[d.T0] = d.frames; else { p.paths[d.T0] = d.frames; a?.show(); more(); } }, true); };
  const again = () => { if (X.single && parts.every(p => p.next[X.T0])) { for (const p of parts) { p.paths[X.T0] = p.next[X.T0]; p.next[X.T0] = null; } more(); } };
  choice(host, [2, 5, 10], "T0", "MeV", () => { want(); if (a.on) { a.t = 0; again(); } a.show(); });
  const view = document.createElement("div"); view.className = "figctl";
  [[false, tr("distribution", "Verteilung")], [true, tr("20 single electrons", "20 einzelne Elektronen")]].forEach(([v, name]) => {
    const l = document.createElement("label"), i = document.createElement("input"); i.type = "radio"; i.name = host.id + "view"; i.checked = X.single === v;
    i.addEventListener("change", () => { X.single = v; names(); more(); a.show(); }); l.append(i, " " + name); view.append(l);
  });
  a = animate(host, 7, draw); a.again = again;
  host.append(view);
  want();
}

// ---- volume integral, evaluated up to the starting depth z' ----
function figBuild(host) {
  const title = heading(host), pic = canvasHost(host), D = EXPLAIN, n = D.cut.length - 1, nz = D.z.length;
  const val = (B, i, j) => { const [a, v] = D.from[B][i]; return v[j - a] ?? 0; };
  const draw = t => {
    title(tr(`Dose and collision kerma of the primary photons on the central axis as a function of depth, for a ${beamText(X.B)} in ${layerText(XST)}, ${FIELDTEXT}`, `Dosis und Stoßkerma der Primärphotonen auf der Zentralachse in Abhängigkeit von der Tiefe, für einen ${beamText(X.B)} in ${layerText(XST)}, ${FIELDTEXT}`));
    const B = X.B, z = t * XL; let i = 0; while (i < n - 1 && D.cut[i + 1] <= z) i++;
    const part = Math.min((z - D.cut[i]) / (D.cut[i + 1] - D.cut[i]), 1), top = 250, sum = new Float64Array(nz);
    for (let q = 0; q <= i; q++) for (let j = 0; j < nz; j++) sum[j] += val(B, q, j) * (q < i ? 1 : part);
    const f = frame({ x0: 60, y0: 10, w: 824, h: 300, x: DEPTH, y: { a: 0, b: top, step: 50, minor: 10 }, xlab: tr("depth (cm)", "Tiefe (cm)"), ylab: tr("dose (cGy)", "Dosis (cGy)"), back: layers(z => 60 + 824 * z / XL, 10, 300) });
    const k = 100 / CALIB.cal[[B, 100, 10, 10, 0, false].join()], own = D.z.map((_, j) => val(B, i, j)), scale = 60 / Math.max(...own);
    const kerma = [0, 1, 2].map(l => { const a = [0, 10, 13][l], b = Math.min([10, 13, 18][l], z); return b <= a ? [] : Array.from({ length: 41 }, (_, q) => { const zz = Math.min(Math.max(a + (b - a) * q / 40, a + 1e-6), b - 1e-6); return [zz, k * perFluence(B + "@0", zz, XST, { primary: true }, 100)]; }); });
    let s = f.s + `<path d="M${f.x(0)} ${f.y(0)}${D.z.map((zz, j) => `L${f.x(zz).toFixed(1)} ${f.y(Math.min(sum[j], top)).toFixed(1)}`).join("")}L${f.x(XL)} ${f.y(0)}Z" fill="#000" fill-opacity="0.18"/>`;
    s += kerma.map(p => f.line(p, "#000", DASH)).join("") + f.line(D.z.map((zz, j) => [zz, sum[j]]), "#000");
    if (t < 1) s += f.line(D.z.map((zz, j) => [zz, own[j] * scale]).filter(p => p[1] > 0.05), XC.pair) + `<path d="M${f.x(z)} 10v300" stroke="${XC.pair}" stroke-width="1"/>` + words(f.x(z) + (z > 16 ? -5 : 5), 302, "z′", XC.pair, z > 16 ? "end" : "start");
    s += legend(f.x(XL) - 282, 20, [[tr("dose, starting depths up to z′", "Dosis, Starttiefen bis z′"), "line", "#000"], [tr("contribution of the depth z′ (scaled)", "Beitrag der Tiefe z′ (skaliert)"), "line", XC.pair], [tr("collision kerma up to z′", "Stoßkerma bis z′"), "dash", "#000"]], 272);
    pic.innerHTML = svg(900, 350, s);
  };
  choice(host, ["6X", "10X", "15X"], "B", "", redraw);
  const a = animate(host, 10, draw);
  return () => a.show();
}

// ---- dose by kind of photon ----
function figParts(host) {
  const title = heading(host), pic = canvasHost(host), draw = () => {
    title(tr(`Contributions to the dose on the central axis as a function of depth, for a ${beamText(X.B)} in ${layerText(XST)}, ${FIELDTEXT}`, `Beiträge zur Dosis auf der Zentralachse in Abhängigkeit von der Tiefe, für einen ${beamText(X.B)} in ${layerText(XST)}, ${FIELDTEXT}`));
    const D = EXPLAIN, P = D.parts[X.B], f = frame({ x0: 60, y0: 10, w: 824, h: 300, x: DEPTH, y: { a: 0, b: 250, step: 50, minor: 10 }, xlab: tr("depth (cm)", "Tiefe (cm)"), ylab: tr("dose (cGy)", "Dosis (cGy)"), back: layers(z => 60 + 824 * z / XL, 10, 300) });
    const at = v => D.z.map((z, j) => [z, v[j]]);
    const s = f.s + f.line(at(P[0].map((_, j) => P.reduce((q, p) => q + p[j], 0))), "#000") + f.line(at(P[0]), "#000", DASH) + f.line(at(P[1]), XC.photo) + f.line(at(P[2]), XC.scat) + f.line(at(P[3]), XC.el) + f.line(at(P[4]), XC.cont)
      + legend(f.x(XL) - 282, 20, [[tr("total", "gesamt"), "line", "#000"], [tr("primary photons", "Primärphotonen"), "dash", "#000"], [tr("head scatter", "Kopfstreuung"), "line", XC.photo], [tr("phantom scatter", "Phantomstreuung"), "line", XC.scat], [tr("contaminant electrons", "Kontaminationselektronen"), "line", XC.cont], [tr("bremsstrahlung and annihilation photons", "Brems- und Vernichtungsphotonen"), "line", XC.el]], 272);
    pic.innerHTML = svg(900, 350, s);
  };
  choice(host, ["6X", "10X", "15X"], "B", "", redraw);
  draw();
  return draw;
}

// ---- output factors: head scatter, phantom scatter and both, with the measured ones ----
const MEASURED = {  // S_cp of a Versa HD at 10 cm depth, SSD 100 cm (Saenz et al. 2016, table 2)
  "6X": [[5, 0.906], [7, 0.951], [8, 0.97], [10, 1], [12, 1.026], [15, 1.058], [20, 1.096], [25, 1.122], [30, 1.141], [35, 1.153], [40, 1.159]],
  "10X": [[5, 0.923], [7, 0.959], [8, 0.975], [10, 1], [12, 1.022], [15, 1.047], [20, 1.076], [25, 1.094], [30, 1.108], [35, 1.117], [40, 1.12]],
};
function figScp(host) {
  const title = heading(host), pic = canvasHost(host), draw = () => {
    title(tr(`Output factors of the ${beamName(X.B)} beam of a Versa HD with IQM as a function of the field width: head scatter in air, phantom scatter and total in water at 10 cm depth, SSD 100 cm`, `Streufaktoren des ${beamName(X.B).replace(" ", "-")}-Strahls eines Versa HD mit IQM in Abhängigkeit von der Feldbreite: Kopfstreuung in Luft, Phantomstreuung und gesamt in Wasser in 10 cm Tiefe, SSD 100 cm`));
    const D = EXPLAIN.scp[X.B], kerma = id => photonsOf(id).reduce((q, [e, share]) => q + share * e * MAT.water.men[e], 0), n = kerma(X.B), Sc = w => kerma(`${X.B}@${w}`) / n, ws = Array.from({ length: 77 }, (_, i) => 2 + i / 2), sub = (a, b) => `${a}<tspan dy="3" font-size="9">${b}</tspan><tspan dy="-3">\u200b</tspan>`;
    const f = frame({ x0: 60, y0: 10, w: 824, h: 300, x: { a: 0, b: 40, step: 5, minor: 1 }, y: { a: 0.8, b: 1.2, step: 0.1, minor: 0.02 }, xlab: tr("field width w (cm)", "Feldbreite w (cm)"), ylab: tr("relative to 10 × 10 cm²", "relativ zu 10 × 10 cm²") });
    let s = f.s + f.line(D.w.map((w, i) => [w, D.cp[i]]), "#000") + f.line(D.w.map((w, i) => [w, D.p[i]]), XC.scat) + f.line(ws.map(w => [w, Sc(w)]), XC.photo);
    const M = MEASURED[X.B]; if (M) s += M.map(([w, v]) => `<circle cx="${f.x(w)}" cy="${f.y(v)}" r="4" fill="#fff" stroke="#000" stroke-width="1.5"/>`).join("");
    s += legend(f.x(40) - 252, 210, [[tr("total, ", "gesamt, ") + sub("S", "cp"), "line", "#000"], ...(M ? [[tr("measured without IQM, ", "gemessen ohne IQM, ") + sub("S", "cp"), "ring", "#000"]] : []), [tr("phantom scatter, ", "Phantomstreuung, ") + sub("S", "p"), "line", XC.scat], [tr("head scatter, ", "Kopfstreuung, ") + sub("S", "c"), "line", XC.photo]], 242);
    pic.innerHTML = svg(900, 350, s);
  };
  choice(host, ["6X", "10X", "15X"], "B", "", redraw);
  draw();
  return draw;
}

// ---- spectra of the beams ----
function figBeams(host) {
  heading(host)(tr("Spectral fluence of the primary photons as a function of the photon energy, for the 6, 10 and 15 MV beams of a Versa HD with IQM, on the central axis below the IQM", "Spektrale Fluenz der Primärphotonen in Abhängigkeit von der Photonenenergie, für die 6-, 10- und 15-MV-Strahlen eines Versa HD mit IQM, auf der Zentralachse unterhalb des IQM"));
  const f = frame({ x0: 60, y0: 10, w: 824, h: 260, x: { a: 0, b: 12, step: 2, minor: 0.5 }, y: { a: 0, b: 1, step: 0.2, minor: 0.1 }, xlab: tr("photon energy E (MeV)", "Photonenenergie E (MeV)"), ylab: tr("Φ<tspan dy='3' font-size='9'>E</tspan><tspan dy='-3'> (max. = 1)</tspan>", "Φ<tspan dy='3' font-size='9'>E</tspan><tspan dy='-3'> (Max. = 1)</tspan>") });
  const col = { "6X": XC.photo, "10X": XC.scat, "15X": XC.pair };
  canvasHost(host).innerHTML = svg(900, 312, f.s + Object.entries(col).map(([k, c]) => f.line([...BEAMS[k].curve, [BEAMS[k].E0, 0]], c)).join("")
    + legend(f.x(12) - 262, 20, Object.entries(col).map(([k, c]) => [`${BEAMS[k].name}: E₀ = ${fx(BEAMS[k].E0, 1)} MeV, Ē = ${fx(BEAMS[k].mean, 1)} MeV`, "line", c]), 252));
}

// ---- comparison with Monte Carlo and literature (compare.js), in a pop-up of its own: values above, deviation of this page below ----
function figCompare(host) {
  const title = heading(host), pic = canvasHost(host), C = COMPARE, X0 = 62, W = 820, own = tr("this page", "diese Seite");
  let set = "mc"; const beam = { mc: "15X", mij: 15 };
  const at = (x, r) => v => { let i = 0; while (i < x.length - 2 && v > x[i + 1]) i++; const u = Math.min(Math.max(Math.log(v / x[i]) / Math.log(x[i + 1] / x[i]), 0), 1); return r[i] + u * (r[i + 1] - r[i]); };  // between calculated depths, in the logarithm
  const percent = (a, b) => 100 * (a / b - 1), mids = (bin, i) => (bin[i] + bin[i + 1]) / 2;
  const plots = {  // points: [name, kind, [[x, value, its uncertainty, deviation of this page (%), its uncertainty]]]
    mc() {
      const { layers: L, bin, z } = C.mc, q = C.mc[beam.mc], top = Math.max(...q.d, ...q.mc) * 1.05, step = top > 12 ? 5 : 2, k = W / 7;
      return { x: { a: 8, b: 15, step: 1, minor: 0.2 }, xlab: tr("depth (cm)", "Tiefe (cm)"), y: { a: 0, b: step * Math.ceil(top / step), step, minor: step / 5 }, ylab: "D/Φ (pGy cm²)", head: tr("Dose per photon fluence", "Dosis pro Photonenfluenz"),
        title: tr(`Depth dose on the central axis of a parallel ${beamName(beam.mc)} photon beam, 10 × 10 cm², in ${layerText(L)}, calculated on this page and with Monte Carlo`, `Tiefendosis auf der Zentralachse eines parallelen ${beamName(beam.mc).replace(" ", "-")}-Photonenstrahls, 10 × 10 cm², in ${layerText(L)}, berechnet auf dieser Seite und mit Monte Carlo`),
        back: (y, h) => { let a = 0; return L.map(([m, t]) => { const u = Math.max(a, 8), v = Math.min(a += t, 15); return `<rect x="${X0 + (u - 8) * k}" y="${y}" width="${(v - u) * k}" height="${h}" fill="${paint(tint(m))}" fill-opacity="0.6"/>`; }).join(""); },
        curve: z.map((v, i) => [v, q.d[i]]), points: [[tr("Monte Carlo ± 1 standard deviation", "Monte Carlo ± 1 Standardabw."), "dot", q.mc.map((v, i) => [mids(bin, i), v, v * q.s[i] / 100, percent(q.sol[i], v), q.s[i]])]] };
    },
    mij() {
      const q = C.mij[beam.mij], f = at(q.x, q.r);
      return { x: { a: 0.003, b: 40, log: true }, xlab: tr("depth behind the lead (mm)", "Tiefe hinter dem Blei (mm)"), y: { a: 0.8, b: 1.3, step: 0.1, minor: 0.02 }, ylab: tr(`relative to ${q.ref} cm depth`, `relativ zu ${q.ref} cm Tiefe`), head: tr("Reading of the ionisation chamber", "Anzeige der Ionisationskammer"),
        title: tr(`Reading of an ionisation chamber in polystyrene as a function of the depth behind 1.6 mm of lead, for a ${beam.mij} MV photon beam, field 10 × 10 cm², calculated on this page and measured by Mijnheer et al.`, `Anzeige einer Ionisationskammer in Polystyrol in Abhängigkeit von der Tiefe hinter 1,6 mm Blei, für einen ${beam.mij}-MV-Photonenstrahl, Feld 10 × 10 cm², berechnet auf dieser Seite und gemessen von Mijnheer et al.`),
        curve: q.x.map((v, i) => [10 * v, q.r[i]]), points: [[tr("measured ± 1 %", "gemessen ± 1 %"), "ring", q.lit.map(([v, r]) => [10 * v, r, 0.01 * r, percent(f(v), r), 1])]] };
    },
    li() {
      const q = C.li, f = at(q.x, q.r);
      return { x: { a: 0, b: 10, step: 1, minor: 0.2 }, xlab: tr("distance in front of the lead (mm)", "Abstand vor dem Blei (mm)"), y: { a: 1, b: 1.8, step: 0.2, minor: 0.05 }, ylab: tr("relative to no lead", "relativ zu ohne Blei"), range: 15, head: tr("Dose in the water in front of the lead", "Dosis im Wasser vor dem Blei"),
        title: tr("Dose in the water in front of 1 mm of lead relative to water without lead, as a function of the distance from the lead, for a 15 MV photon beam, calculated on this page, with Monte Carlo and by Li et al. with EGS4", "Dosis im Wasser vor 1 mm Blei relativ zu Wasser ohne Blei, in Abhängigkeit vom Abstand zum Blei, für einen 15-MV-Photonenstrahl, berechnet auf dieser Seite, mit Monte Carlo und von Li et al. mit EGS4"),
        curve: q.x.map((v, i) => [v, q.r[i]]), points: [[tr("Monte Carlo ± 1 standard deviation", "Monte Carlo ± 1 Standardabw."), "dot", q.mc.map((v, i) => [mids(q.bin, i), v, v * q.s[i] / 100, percent(q.sol[i], v), q.s[i]])], [tr("EGS4 (Li et al.)", "EGS4 (Li et al.)"), "ring", q.lit.map(([v, r]) => [v, r, 0, percent(f(v), r), 0])]] };
    },
  };
  const draw = () => {
    const p = plots[set](), R = p.range ?? 10, f = frame({ x0: X0, y0: 28, w: W, h: 230, x: { ...p.x, none: true }, y: p.y, ylab: p.ylab, back: p.back?.(28, 230) }), g = frame({ x0: X0, y0: 298, w: W, h: 130, x: p.x, y: { a: -R, b: R, step: 5, minor: 1 }, xlab: p.xlab, ylab: tr("deviation (%)", "Abweichung (%)"), back: p.back?.(298, 130) });
    const marks = (h, lo, hi, v, e) => p.points.map(([, kind, q]) => q.map(o => { const x = h.x(o[0]).toFixed(1), y = w => h.y(Math.min(Math.max(w, lo), hi)).toFixed(1), out = o[v] < lo || o[v] > hi; return (o[e] ? `<path d="M${x} ${y(o[v] - o[e])}V${y(o[v] + o[e])}" stroke="#000"/>` : "") + (out ? "" : `<circle cx="${x}" cy="${y(o[v])}" ${kind === "dot" ? 'r="2.6"' : 'r="3.5" fill="#fff" stroke="#000" stroke-width="1.5"'}/>`); }).join("")).join("");
    const items = [[own, "line", XC.el], ...p.points.map(([name, kind]) => [name, kind, "#000"])];
    title(p.title);
    pic.innerHTML = svg(900, 472, words(472, 16, p.head, "#000", "middle") + words(472, 286, tr("Deviation of this page from the comparison values", "Abweichung dieser Seite von den Vergleichswerten"), "#000", "middle") + f.s + f.line(p.curve, XC.el) + marks(f, p.y.a, p.y.b, 1, 2) + g.s + `<path d="M${X0} ${g.y(0)}h${W}" stroke="${XC.el}" stroke-width="3.1"/>` + marks(g, -R, R, 3, 4) + legend(X0 + W - 244, 38, items, 232));
    document.querySelectorAll("#cmppop [data-cmp]").forEach(e => (e.hidden = e.dataset.cmp !== set));
  };
  const row = (name, list, now, then) => { const box = document.createElement("div"); box.className = "figctl"; for (const [v, text] of list) { const l = document.createElement("label"), i = document.createElement("input"); i.type = "radio"; i.name = name; i.checked = v === now; i.addEventListener("change", () => then(v)); l.append(i, ` ${text}`); box.append(l); } return box; };
  let beams = row("cmpbeam", [], 0);
  const show = () => {  // the beams belong to the comparison
    const list = { mc: ["6X", "10X", "15X"].map(v => [v, beamName(v)]), mij: [[8, "8 MV"], [15, "15 MV"]], li: [] }[set], box = row("cmpbeam", list, beam[set], v => { beam[set] = v; draw(); });
    beams.replaceWith(box); beams = box; draw();
  };
  host.append(row("cmpset", [["mc", "Monte Carlo"], ["mij", tr("measurement (Mijnheer et al. 1988)", "Messung (Mijnheer et al. 1988)")], ["li", tr("EGS4 calculation (Li et al. 1999)", "EGS4-Rechnung (Li et al. 1999)")]], set, v => { set = v; show(); }), beams);
  show();
}
$("cmplink").addEventListener("click", e => { e.preventDefault(); if (!$("fig-cmp").firstChild) figCompare($("fig-cmp")); $("cmppop").showModal(); });
$("cmppop").querySelector(".close").addEventListener("click", () => $("cmppop").close());

const redraws = [];
const redraw = () => redraws.forEach(f => f && f());
function explain() {  // on first opening
  if (X.done) return;
  X.done = true;
  if (typeof S.Es[0] === "number") X.E = S.Es[0]; else { X.B = S.Es[0]; X.E = parseFloat(X.B); }
  let w = null; const waiting = [];
  if (typeof Worker === "function") {
    w = new Worker("explain-worker.js");
    w.onmessage = ({ data }) => { const i = waiting.findIndex(q => q.m === data.m && q.T0 === data.T0 && q.paths === data.paths); if (i >= 0) waiting.splice(i, 1)[0].then(data); };
  }
  const ask = (m, T0, then, paths = false) => { if (!w || waiting.some(q => q.m === m && q.T0 === T0 && q.paths === paths)) return; waiting.push({ m, T0, then, paths }); w.postMessage({ m, T0, paths }); };
  redraws.push(figAtten($("fig-atten")), figCompton($("fig-compton")), figSpec($("fig-spec")), figScp($("fig-scp")), figBuild($("fig-build")), figParts($("fig-parts")));
  figBeams($("fig-beams")); figXs($("fig-xs")); figStop($("fig-stop"));
  figCloud($("fig-cloud"), ask);
  ask("lambda", 0, d => figStop($("fig-stop"), d.frames));
  if (typeof IntersectionObserver === "function") {
    const io = new IntersectionObserver(es => es.forEach(e => { const a = X.anim.find(q => q.host === e.target); a.seen = e.isIntersecting; a.go(); }), { root: $("physics"), threshold: 0.3 });
    X.anim.forEach(a => io.observe(a.host));
  }
}
$("physlink").addEventListener("click", explain);

// ---- drawing of the set-up, to scale, beam from above: for "Beam geometry" and the calibration ----
// o: { ssd, sad (0: none), layers: [[material, cm]], phantom: width, half: d => half field width at the distance d from the source,
//      field: its text, at the plane where it is defined, parallel, mlc, iqm, ref: depth of the reference point, dose: its text }
function drawSetup(host, o) {
  const depth = o.layers.reduce((q, l) => q + l[1], 0), end = o.ssd + depth, far = Math.max(end, o.sad), k = 500 / far, top = 16;
  const wide = Math.max(o.phantom / 2, o.half(far), o.mlc ? o.half(40.8) + 7 : 0, o.iqm ? o.half(59) + 4 : 0) * k, cx = Math.max(wide, 70) + 185, y = d => top + d * k, x = v => cx + v * k, right = [];
  const name = (d, from, t) => right.push({ y: y(d), from, t });  // text right of the part, with a thin line from it
  let s = "", z = o.ssd, inside = "";
  for (const [m, t] of o.layers) {
    s += `<rect x="${x(-o.phantom / 2)}" y="${y(z)}" width="${o.phantom * k}" height="${t * k}" fill="${paint(tint(m))}"/>`;
    if (t * k >= 11) inside += words(x(-o.phantom / 2) + 5, y(z + t / 2) + 4, m ? matName(m) : tr("vacuum", "Vakuum"));
    z += t;
  }
  s += `<rect x="${x(-o.phantom / 2)}" y="${y(o.ssd)}" width="${o.phantom * k}" height="${depth * k}" fill="none" stroke="#000"/>`;
  s += `<path d="M${x(-o.half(0))} ${y(0)}L${x(-o.half(end))} ${y(end)}H${x(o.half(end))}L${x(o.half(0))} ${y(0)}Z" fill="#f2b600" fill-opacity="0.35"/>` + inside;
  if (o.parallel) name(0, x(o.half(0)), tr("parallel beam", "paralleler Strahl"));
  else { s += `<circle cx="${cx}" cy="${y(0)}" r="5"/>`; name(0, cx + 5, tr("source", "Quelle")); }
  if (o.mlc && o.ssd > 41) {
    for (const q of [1, -1]) s += `<path d="M${x(q * o.half(31.8))} ${y(31.8)}L${x(q * o.half(40.8))} ${y(40.8)}H${x(q * (o.half(40.8) + 7))}V${y(31.8)}Z" fill="#555"/>`;
    name(36.3, x(o.half(40.8) + 7), "MLC");
  }
  if (o.iqm && o.ssd >= 60) {
    for (const d of [55.6, 57.3, 59]) s += `<path d="M${x(-o.half(d) - 4)} ${y(d)}H${x(o.half(d) + 4)}" stroke="${XC.scat}" stroke-width="2"/>`;
    name(57.3, x(o.half(59) + 4), "IQM");
  }
  const edge = x(o.phantom / 2), same = o.ref !== undefined && o.sad && Math.abs(o.ssd + o.ref - o.sad) < 0.01, iso = tr("isocentre", "Isozentrum"), point = tr("reference point", "Referenzpunkt");
  // field width: a dimension line across the beam in the plane where it is defined; the names of this plane stand below its size
  const plane = o.sad || o.ssd, fw = o.half(plane) * k;
  s += `<path d="M${cx - fw} ${y(plane)}H${cx + fw}M${cx - fw} ${y(plane) - 6}v12M${cx + fw} ${y(plane) - 6}v12" stroke="#000" stroke-width="1.8"/>`;
  name(plane, cx + fw, o.field);
  if (o.sad) { s += `<path d="M${cx - 7} ${y(o.sad)}h14M${cx} ${y(o.sad) - 9}v18" stroke="#000" stroke-width="1.6"/>`; name(o.sad, null, same ? `${iso} = ${point}` : iso); }
  else name(o.ssd, null, tr("surface", "Oberfläche"));
  if (o.ref !== undefined) { s += `<circle cx="${cx}" cy="${y(o.ssd + o.ref)}" r="4.5"/>`; name(o.ssd + o.ref, same ? null : cx + 5, same ? o.dose : `${point}, ${o.dose}`); }
  // names from top to bottom, at least one line apart
  right.sort((a, b) => a.y - b.y);
  let last = -99;
  for (const n of right) {
    const ty = Math.max(n.y, last + 17), tx = n.y > y(o.ssd) - 1 || ty !== n.y ? Math.max(edge, n.from ?? 0) + 22 : n.from + 22; last = ty;
    s += (n.from === null ? "" : `<path d="M${n.from + 2} ${n.y}L${tx - 4} ${ty}" stroke="#000" stroke-width="0.7"/>`) + words(tx, ty + 4, n.t);
  }
  // distances on the left
  const dim = (q, a, b, t) => `<path d="M${q - 4} ${y(a)}h8M${q} ${y(a)}V${y(b)}M${q - 4} ${y(b)}h8" stroke="#000" fill="none"/>` + words(q - 8, (y(a) + y(b)) / 2 + 4, t, "#000", "end"), l = cx - wide - 14;
  s += dim(l, 0, o.ssd, `SSD ${fn(+o.ssd.toFixed(1))} cm`);
  if (o.ref > 0) s += dim(l, o.ssd, o.ssd + o.ref, `${fn(+o.ref.toFixed(1))} cm`);
  if (o.sad) s += dim(l - 88, 0, o.sad, `SAD ${fn(+o.sad.toFixed(1))} cm`);
  const w = cx + Math.max(wide, 70) + 215;
  host.innerHTML = `<svg viewBox="0 0 ${w} 530" width="${w}" font-family="Arial, Helvetica, sans-serif" font-size="13">${s}</svg>`;
}
const fieldText = w => `${tr("field", "Feld")} ${fn(+(+w).toFixed(1))} × ${fn(+(+w).toFixed(1))} cm²`;
// the set-ups to choose from, as buttons in place of the list
function setups(host, select, own) {
  const list = $(select);
  if (!host.children.length) for (const { value, textContent } of list.options) {
    const l = document.createElement("label"), i = document.createElement("input");
    i.type = "radio"; i.name = select + "-choice"; i.value = value; l.append(i, " " + (value === "custom" ? own : textContent)); host.append(l);
    i.addEventListener("change", () => { list.value = value; list.dispatchEvent(new Event("change", { bubbles: true })); });
  }
  host.querySelectorAll("input").forEach(i => (i.checked = i.value === list.value));
}
function geoFigure() {
  const { sad, ssd, parallel } = GEO;
  setups($("geochoice"), "geolinac", tr("own", "eigene"));
  if (!(sad > 0 && ssd >= 0 && Number.isFinite(sad + ssd))) return;  // while a box is being edited
  drawSetup($("geofig"), { ssd, sad, parallel, half: d => (parallel ? S.beam / 2 : S.beam / 2 * d / sad), layers: stack(), phantom: S.phantom, field: fieldText(S.beam), mlc: GEO.linac === "versa", iqm: S.spectrum });
}
$("geolink").addEventListener("click", geoFigure);
for (const t of ["input", "change"]) $("geopop").addEventListener(t, geoFigure);  // after the handlers of the boxes themselves
function refFigure() {  // called by draw() while the pop-up is open; d_max of the first beam switched on
  setups($("refchoice"), "refmethod", tr("own", "eigene"));
  const E = inOrder(S.Es)[0], rp = refPoint(E);
  if (!rp || !(REF.field > 0) || !rp.every(v => Number.isFinite(v) && v >= 0)) { if (!rp) pending = true; return; }
  const at = REF.sad || rp[0];
  drawSetup($("reffig"), { ssd: rp[0], ref: rp[1], sad: REF.sad || 0, parallel: GEO.parallel, half: d => (GEO.parallel ? REF.field / 2 : REF.field / 2 * d / at), layers: [["water", rp[1] + 10]], phantom: 30, field: fieldText(REF.field), dose: `${fn(REF.cgy)} cGy/MU`, mlc: at === 100, iqm: typeof E !== "number" });
}
$("reflink").addEventListener("click", () => draw());
