// Figures of the chapters on Green's theorem. Everything is calculated in the page.
document.querySelectorAll("figure.fig").forEach((h, i) => (h.dataset.no = i + 2));  // Fig. 1 is the picture at the top
const heading = (host, title) => t => { title(t); host.querySelector(".figtitle span").innerHTML = `${tr("Fig.", "Abb.")} ${host.dataset.no}. ${t}`; };
const line2 = (host, id) => { const p = el("p", { className: "values" }); host.append(p); return t => (p.innerHTML = t); };  // a line with the values below the panels
const spot = (f, x, y, col = "#000", r = 5) => `<circle cx="${f.x(x)}" cy="${f.y(y)}" r="${r}" fill="${col}" stroke="#fff" stroke-width="1.5"/>`;

// ---- line integral around a circle: uniform field and rotation ----
figure("fig-line", (host, t0) => {
  const title = heading(host, t0), [left, right, label] = halves(host), W = 420, H = 400, K = 82, [c, g] = canvas(left, W, H), p = { R: 1.5, u: 1.3, w: 0.5, a: 3.9 };
  label(tr("Field (grey) and its component along the path: orange with, dark grey against the direction of travel", "Feld (grau) und seine Komponente entlang des Weges: orange mit der Laufrichtung, dunkelgrau gegen sie"), tr("Component along the path as a function of the path length s", "Komponente entlang des Weges in Abhängigkeit von der Weglänge s"));
  const X = x => W / 2 + K * x, Y = y => H / 2 - K * y, F = (x, y) => [p.u - p.w * y, p.w * x], along = a => p.w * p.R - p.u * Math.sin(a), say = line2(host);
  const draw = () => {
    title(tr(`Circulation around a circle with the radius R = ${sg(p.R)} in a uniform field (${sg(p.u)}) with a superimposed rotation (ω = ${sg(p.w)})`, `Zirkulation um einen Kreis mit dem Radius R = ${sg(p.R)} in einem homogenen Feld (${sg(p.u)}) mit überlagerter Drehung (ω = ${sg(p.w)})`));
    g.clearRect(0, 0, W, H); arrows(g, F, { X, Y, x0: -2.5, x1: 2.5, y0: -2.4, y1: 2.4, d: 0.4, k: 14, most: 30, col: "#c4c4c4" });
    g.beginPath(); g.arc(X(0), Y(0), K * p.R, 0, 7); g.strokeStyle = "#000"; g.lineWidth = 2; g.stroke();
    for (let i = 0; i < 24; i++) { const a = TAU * i / 24, v = along(a), x = X(p.R * Math.cos(a)), y = Y(p.R * Math.sin(a)), k = 26 * v; arrow(g, x, y, x - k * Math.sin(a), y - k * Math.cos(a), v > 0 ? ORANGE : "#555", 3, 9); }
    const x = p.R * Math.cos(p.a), y = p.R * Math.sin(p.a), f = F(x, y), v = along(p.a); arrow(g, X(x), Y(y), X(x) + 40 * f[0], Y(y) - 40 * f[1], "#000", 2, 9); arrow(g, X(x), Y(y), X(x) - 40 * v * Math.sin(p.a), Y(y) - 40 * v * Math.cos(p.a), v > 0 ? ORANGE : "#555", 5, 13); dot(g, X(x), Y(y), 6, "#000", "#fff", 2);
    const b = TAU * p.R, q = Array.from({ length: 121 }, (_, i) => [b * i / 120, along(TAU * i / 120)]), k = p.w * p.R, fr = { x0: 56, y0: 8, w: 372, h: 340, x: { a: 0, b, step: stepOf(b) }, y: { a: -4, b: 4, step: 1, minor: 0.5 }, xlab: tr("path length s", "Weglänge s"), ylab: tr("component along the path", "Komponente entlang des Weges") }, z = frame(fr);
    right.innerHTML = svg(440, 400, frame({ ...fr, back: shade(z, q) }).s + z.line([[0, 0], [b, 0]], "#000", 'stroke-width="1"') + z.line([[0, k], [b, k]], GREY, DASH) + z.line(q, ORANGE) + spot(z, b * p.a / TAU, v) + legend(66, 18, [[tr("component of F along the path", "Komponente von F entlang des Weges"), "line", ORANGE], [tr("mean value ωR", "Mittelwert ωR"), "dash", GREY]], 262));
    say(tr(`Uniform part: <b>0</b>. Rotation: ωR · 2πR = <b>${sg(k * b)}</b>. Curl times area: 2ω · πR² = <b>${sg(2 * p.w * Math.PI * p.R ** 2)}</b>.`, `Homogener Anteil: <b>0</b>. Drehung: ωR · 2πR = <b>${sg(k * b)}</b>. Rotation des Feldes mal Fläche: 2ω · πR² = <b>${sg(2 * p.w * Math.PI * p.R ** 2)}</b>.`));
  };
  const box = controls(host); for (const [k, name, min, max] of [["u", tr("uniform field", "homogenes Feld"), 0, 1.5], ["w", tr("rotation ω", "Drehung ω"), -1, 1], ["R", tr("radius R", "Radius R"), 0.4, 2]]) slider(box, { min, max, step: 0.05, value: p[k], label: name, show: v => sg(v) }, v => { p[k] = v; draw(); });
  drag(c, W, H, (x, y) => (Math.abs(Math.hypot(x - X(0), y - Y(0)) - K * p.R) < 22 ? (x, y) => { p.a = (Math.atan2(Y(0) - y, x - X(0)) + TAU) % TAU; draw(); } : null)); draw();
});

// ---- one square: the four sides and the derivatives of the field ----
figure("fig-square", (host, t0) => {
  const title = heading(host, t0), [left, right, label] = halves(host), W = 420, H = 400, K = 170, [c, g] = canvas(left, W, H), p = { P0: 0.3, Q0: 0.2, Px: 0, Py: -0.6, Qx: 0.9, Qy: 0 }; let form = "along";
  const X = x => W / 2 + K * x, Y = y => H / 2 - K * y, F = (x, y) => [p.P0 + p.Px * x + p.Py * y, p.Q0 + p.Qx * x + p.Qy * y];
  const SIDES = [[tr("bottom", "unten"), 0, -0.5, 1, 0], [tr("right", "rechts"), 0.5, 0, 0, 1], [tr("top", "oben"), 0, 0.5, -1, 0], [tr("left", "links"), -0.5, 0, 0, -1]];  // centre and direction of travel, counterclockwise
  const draw = () => {
    const out = form === "out"; title(out ? tr("Flux through the four sides of a square with the side 1 in a linear field", "Fluss durch die vier Seiten eines Quadrats mit der Seite 1 in einem linearen Feld") : tr("Circulation around a square with the side 1 in a linear field: contribution of each side", "Zirkulation um ein Quadrat mit der Seite 1 in einem linearen Feld: Beitrag jeder Seite"));
    label(out ? tr("Component across each side: orange outwards, dark grey inwards", "Komponente quer zu jeder Seite: orange nach außen, dunkelgrau nach innen") : tr("Component along each side: orange with, dark grey against the direction of travel", "Komponente entlang jeder Seite: orange mit der Laufrichtung, dunkelgrau gegen sie"), tr("Contributions of the sides", "Beiträge der Seiten"));
    g.clearRect(0, 0, W, H); arrows(g, F, { X, Y, x0: -1.2, x1: 1.2, y0: -1.15, y1: 1.15, d: 0.23, k: 14, most: 34, col: "#c4c4c4" });
    g.strokeStyle = "#000"; g.lineWidth = 2; g.strokeRect(X(-0.5), Y(0.5), K, K);
    const val = SIDES.map(([name, x, y, u, v]) => {
      const [a, b] = out ? [v, -u] : [u, v], q = F(x, y), s = q[0] * a + q[1] * b;
      for (const t of [-0.375, -0.125, 0.125, 0.375]) { const px = x + t * u, py = y + t * v, f = F(px, py), z = f[0] * a + f[1] * b, k = Math.min(38, 34 * Math.abs(z)) * Math.sign(z); arrow(g, X(px) - k * a / 2, Y(py) + k * b / 2, X(px) + k * a / 2, Y(py) - k * b / 2, z > 0 ? ORANGE : "#555", 3.5, 10); }
      write(g, (s > 0.004 ? "+" : "") + sg(s), X(x + (x ? 0.2 * Math.sign(x) : 0)), Y(y + (y ? 0.14 * Math.sign(y) : 0)), { bold: true, size: 15, back: true }); return s;
    });
    const [bo, ri, to, le] = val, sum = bo + ri + to + le; write(g, "Σ = " + sg(sum), X(0), Y(0), { bold: true, size: 17, back: true });
    const row = (n, a, v, cls = "") => `<tr${cls}><td>${n}</td><td>${a}</td><td class="c">${sg(v)}</td></tr>`, [A, B, C1, D] = out ? ["−Q", "+P", "+Q", "−P"] : ["+P", "+Q", "−P", "−Q"], both = tr("together", "zusammen");
    right.innerHTML = `<table class="small sides"><tr><th>${tr("side", "Seite")}</th><th>${tr("counts", "zählt")}</th><th class="c">${tr("contribution", "Beitrag")}</th></tr>` + row(tr("right", "rechts"), B, ri) + row(tr("left", "links"), D, le) + row(both, out ? "∂P/∂x · h²" : "∂Q/∂x · h²", ri + le, ' class="sum"') + row(tr("bottom", "unten"), A, bo) + row(tr("top", "oben"), C1, to) + row(both, out ? "∂Q/∂y · h²" : "−∂P/∂y · h²", bo + to, ' class="sum"') + row(tr("all four sides", "alle vier Seiten"), out ? "(∂P/∂x + ∂Q/∂y) · h²" : "(∂Q/∂x − ∂P/∂y) · h²", sum, ' class="sum all"') + "</table>";
  };
  const box = controls(host); choice(box, "squareform", [["along", tr("along the sides (curl)", "entlang der Seiten (Rotation)")], ["out", tr("through the sides (divergence)", "durch die Seiten (Divergenz)")]], form, v => { form = v; draw(); });
  const grid = host.appendChild(el("div", { className: "figctl grid" })); for (const [k, name] of [["Qx", "∂Q/∂x"], ["Py", "∂P/∂y"], ["Px", "∂P/∂x"], ["Qy", "∂Q/∂y"], ["P0", tr("P in the centre", "P in der Mitte")], ["Q0", tr("Q in the centre", "Q in der Mitte")]]) slider(grid, { min: -1.5, max: 1.5, step: 0.05, value: p[k], label: name, show: v => sg(v) }, v => { p[k] = v; draw(); });
  draw();
});

// ---- squares next to each other: common sides cancel ----
figure("fig-cells", (host, t0) => {
  const title = heading(host, t0), NX = 5, NY = 3, PITCH = 132, W = 680, H = 412, x0 = (W - NX * PITCH) / 2, y0 = (H - NY * PITCH) / 2, [c, g] = canvas(canvasHost(host), W, H), say = line2(host), A = 0.5;  // A: side of a square
  const on = new Set(["1,0", "2,0", "1,1", "2,1", "3,1"]); let gap = 0.28, kind = "vortex", power = 4;
  const field = () => ({ vortex: (x, y) => blob(x - 1.3, y - 0.7, 0.8, true).map(v => power * v), shear: (x, y) => [-power / 4 * y, 0, 0, -power / 4, 0, 0], uniform: () => [power / 4, power / 8, 0, 0, 0, 0] })[kind];
  const has = (i, j) => on.has(`${i},${j}`), ease = v => Math.min(1, v / 0.12);
  const draw = () => {
    const f = field(), P = (i, j) => { let s = 0; for (let k = 0; k < 8; k++) s += f((i + (k + 0.5) / 8) * A, j * A)[0] * A / 8; return s; }, Q = (i, j) => { let s = 0; for (let k = 0; k < 8; k++) s += f(i * A, (j + (k + 0.5) / 8) * A)[1] * A / 8; return s; };  // along the lower and along the left side of a square
    const where = { vortex: tr("in the field of a vortex", "im Feld eines Wirbels"), shear: tr("in a shear flow", "in einer Scherströmung"), uniform: tr("in a uniform field", "in einem homogenen Feld") }[kind];
    title(tr(`Circulation around adjacent squares with the side ${sg(A, 1)} ${where} (strength ${sg(power, 1)}): contribution of each side, each square passed counterclockwise`, `Zirkulation um benachbarte Quadrate mit der Seite ${sg(A, 1)} ${where} (Stärke ${sg(power, 1)}): Beitrag jeder Seite, jedes Quadrat gegen den Uhrzeigersinn umlaufen`));
    g.clearRect(0, 0, W, H); let cells = 0, outer = 0, n = 0, m = 0, inner = 0; const d = PITCH * (1 - gap), o = (PITCH - d) / 2;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { g.strokeStyle = "#ddd"; g.lineWidth = 1; g.strokeRect(x0 + i * PITCH, y0 + (NY - 1 - j) * PITCH, PITCH, PITCH); }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) if (has(i, j)) {
      const x = x0 + i * PITCH + o, y = y0 + (NY - 1 - j) * PITCH + o, side = [[P(i, j), i, j - 1], [Q(i + 1, j), i + 1, j], [-P(i, j + 1), i, j + 1], [-Q(i, j), i - 1, j]], sum = side.reduce((s, q) => s + q[0], 0), e = f((i + 0.5) * A, (j + 0.5) * A), curl = e[4] - e[3];
      n++; cells += sum; g.fillStyle = mix(curl >= 0 ? ORANGE : GREY, Math.min(0.55, 0.3 * Math.abs(curl))); g.fillRect(x, y, d, d);
      side.forEach(([v, a, b], k) => {
        const common = has(a, b), alpha = common ? ease(gap) : 1; if (common) inner++; else { outer += v; m++; } if (!alpha) return; g.globalAlpha = alpha;
        const q = 10, L = d / 2 - 16, [mx, my, u, w] = [[x + d / 2, y + d - q, 1, 0], [x + d - q, y + d / 2, 0, -1], [x + d / 2, y + q, -1, 0], [x + q, y + d / 2, 0, 1]][k];
        if (common) { g.strokeStyle = "#aaa"; g.lineWidth = 1; } else { g.strokeStyle = "#000"; g.lineWidth = 2.6; } g.beginPath(); g.moveTo(...[[x, y + d], [x + d, y + d], [x + d, y], [x, y]][k]); g.lineTo(...[[x + d, y + d], [x + d, y], [x, y], [x, y + d]][k]); g.stroke();
        arrow(g, mx - L * u, my - L * w, mx + L * u, my + L * w, common ? "#999" : "#000", common ? 1.6 : 2.4, 8);
        g.save(); g.translate(mx - (u ? 0 : Math.sign(mx - x - d / 2) * 13), my - (w ? 0 : Math.sign(my - y - d / 2) * 13)); if (w) g.rotate(-Math.PI / 2); write(g, (v > 0.0049 ? "+" : "") + sg(v), 0, 0, { size: 13, col: common ? "#777" : "#000" }); g.restore(); g.globalAlpha = 1;
      });
      write(g, sg(sum), x + d / 2, y + d / 2, { size: 16, bold: true, col: "#a34e00" });
    }
    say(n ? tr(`Sum over ${n} ${n > 1 ? "squares" : "square"}: <b class="or">${sg(cells, 3)}</b>. Sum over the ${m} outer sides: <b>${sg(outer, 3)}</b>. ${inner / 2} common ${inner === 2 ? "side, passed" : "sides, each passed"} twice: <b>0</b>.`, `Summe über ${n} ${n > 1 ? "Quadrate" : "Quadrat"}: <b class="or">${sg(cells, 3)}</b>. Summe über die ${m} äußeren Seiten: <b>${sg(outer, 3)}</b>. ${inner / 2} gemeinsame ${inner === 2 ? "Seite, zweimal" : "Seiten, je zweimal"} durchlaufen: <b>0</b>.`) : "&nbsp;");
  };
  const box = controls(host); slider(box, { min: 0, max: 0.3, step: 0.01, value: gap, label: tr("gap between the squares", "Abstand der Quadrate"), show: v => Math.round(100 * v) + " %" }, v => { gap = v; draw(); });
  choice(box, "cellfield", [["vortex", tr("vortex", "Wirbel")], ["shear", tr("shear flow", "Scherströmung")], ["uniform", tr("uniform field", "homogenes Feld")]], kind, v => { kind = v; draw(); });
  slider(box, { min: -8, max: 8, step: 0.5, value: power, label: STRENGTH, show: v => sg(v, 1) }, v => { power = v; draw(); });
  button(box, tr("all", "alle"), () => { for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) on.add(`${i},${j}`); draw(); }); button(box, tr("none", "keine"), () => { on.clear(); draw(); });
  const cell = (x, y) => { const i = Math.floor((x - x0) / PITCH), j = NY - 1 - Math.floor((y - y0) / PITCH); return i >= 0 && i < NX && j >= 0 && j < NY ? `${i},${j}` : null; };
  drag(c, W, H, (x, y) => { const k = cell(x, y); if (!k) return null; const add = !on.has(k); return (x, y) => { const q = cell(x, y); if (q && on.has(q) !== add) { add ? on.add(q) : on.delete(q); draw(); } }; }, false); c.style.cursor = "pointer"; draw();
});

// ---- squares against a circle: circulation and length of the staircase ----
figure("fig-stair", (host, t0) => {
  const title = heading(host, t0), [left, right, label] = halves(host), W = 420, H = 400, K = 150, [c, g] = canvas(left, W, H), f = (x, y) => blob(x - 0.3, y - 0.2, 0.7, true).map(v => 5 * v), curl = (x, y) => { const F = f(x, y); return F[4] - F[3]; }, say = line2(host); let h = 0.25;
  const circle = closedCurve(ring(48, a => [Math.cos(a), Math.sin(a)]), false, true, 1920), exact = around(circle, f, "along").at(-1);
  const stairs = (h, dx = 0, dy = 0, q = [1 / 6, 0.5, 5 / 6]) => {  // squares whose centre lies in the circle: sum of their circulations and number of outer sides
    const n = Math.ceil(1.3 / h), inside = (i, j) => ((i + 0.5) * h + dx) ** 2 + ((j + 0.5) * h + dy) ** 2 < 1; let s = 0, m = 0;
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) if (inside(i, j)) { for (const a of q) for (const b of q) s += curl((i + a) * h + dx, (j + b) * h + dy) * h * h / q.length ** 2; m += !inside(i + 1, j) + !inside(i - 1, j) + !inside(i, j + 1) + !inside(i, j - 1); }
    return [s, m * h];
  };
  const rnd = (k => () => ((k = (Math.imul(k, 1664525) + 1013904223) >>> 0) / 2 ** 32))(5), HS = geo(0.02, 0.5, 14), mean = HS.map(h => { let e = 0, l = 0; const n = Math.round(Math.min(400, Math.max(60, 4000 * h))); for (let i = 0; i < n; i++) { const [s, m] = stairs(h, rnd() * h, rnd() * h, h < 0.1 ? [0.5] : [0.25, 0.75]); e += (s / exact - 1) ** 2; l += m / TAU - 1; } return [h, 100 * Math.sqrt(e / n), 100 * l / n]; });
  label(tr("Squares with their centre in the circle", "Quadrate, deren Mittelpunkt im Kreis liegt"), tr("Deviation of the staircase from the circle as a function of the side h", "Abweichung der Treppe vom Kreis in Abhängigkeit von der Seite h"));
  const draw = () => {
    title(tr(`Staircase of squares with the side h = ${sg(h)} in place of a circle with the radius 1, in the field of a vortex`, `Treppe aus Quadraten mit der Seite h = ${sg(h)} anstelle eines Kreises mit dem Radius 1, im Feld eines Wirbels`));
    const X = x => W / 2 + K * x, Y = y => H / 2 - K * y, n = Math.ceil(1.3 / h), inside = (i, j) => ((i + 0.5) * h) ** 2 + ((j + 0.5) * h) ** 2 < 1, [s, len] = stairs(h); g.clearRect(0, 0, W, H); arrows(g, f, { X, Y, x0: -1.4, x1: 1.4, y0: -1.33, y1: 1.33, d: 0.2, k: 18, most: 28, col: "#c4c4c4" });
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) if (inside(i, j)) { const x = X(i * h), y = Y((j + 1) * h), q = K * h; g.fillStyle = mix(ORANGE, Math.min(0.75, 0.22 * curl((i + 0.5) * h, (j + 0.5) * h))); g.fillRect(x, y, q, q); if (h > 0.05) { g.strokeStyle = "rgba(0,0,0,0.15)"; g.lineWidth = 0.8; g.strokeRect(x, y, q, q); } }
    g.strokeStyle = ORANGE; g.lineWidth = 3; g.beginPath(); for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) if (inside(i, j)) for (const [a, b, x0, y0, x1, y1] of [[1, 0, 1, 0, 1, 1], [-1, 0, 0, 0, 0, 1], [0, 1, 0, 1, 1, 1], [0, -1, 0, 0, 1, 0]]) if (!inside(i + a, j + b)) { g.moveTo(X((i + x0) * h), Y((j + y0) * h)); g.lineTo(X((i + x1) * h), Y((j + y1) * h)); } g.stroke();
    g.beginPath(); g.arc(X(0), Y(0), K, 0, 7); g.strokeStyle = "#000"; g.lineWidth = 2; g.stroke();
    const e = 100 * Math.abs(s / exact - 1), z = frame({ x0: 60, y0: 8, w: 368, h: 340, x: { a: 0.02, b: 0.5, log: true, fmt: v => fn(v) }, y: { a: 0.01, b: 100, log: true, fmt: v => fn(v) }, xlab: tr("side h of the squares", "Seite h der Quadrate"), ylab: tr("deviation (%)", "Abweichung (%)") });
    right.innerHTML = svg(440, 400, z.s + z.line(mean.map(q => [q[0], q[2]]), "#000") + z.line(mean.map(q => [q[0], q[1]]), ORANGE) + spot(z, h, 100 * (len / TAU - 1)) + (e > 0.01 ? spot(z, h, e, ORANGE) : "") + legend(196, 296, [[tr("length of the staircase", "Länge der Treppe"), "line", "#000"], [tr("circulation (rms)", "Zirkulation (rms)"), "line", ORANGE]], 194) + ["0.02", "0.05", "0.2", "0.5"].map(v => `<text x="${z.x(+v)}" y="364" text-anchor="middle">${fn(+v)}</text>`).join(""));
    say(tr(`Circulation: staircase <b class="or">${sg(s, 3)}</b>, circle <b>${sg(exact, 3)}</b>. Length: staircase <b class="or">${sg(len)}</b>, circle <b>${sg(TAU)}</b>.`, `Zirkulation: Treppe <b class="or">${sg(s, 3)}</b>, Kreis <b>${sg(exact, 3)}</b>. Länge: Treppe <b class="or">${sg(len)}</b>, Kreis <b>${sg(TAU)}</b>.`));
  };
  slider(controls(host), { min: Math.log(0.02), max: Math.log(0.5), value: Math.log(h), label: tr("side h", "Seite h"), show: v => sg(Math.exp(v), 3) }, v => { h = Math.exp(v); draw(); }); draw();
});

// ---- proof: fundamental theorem of calculus on every line ----
figure("fig-proof", (host, t0) => {
  const title = heading(host, t0), [left, right, label] = halves(host), W = 420, H = 400, K = 92, [c, g] = canvas(left, W, H), f = (x, y) => blob(x - 0.2, y - 0.1, 1.1, true).map(v => 6 * v), say = line2(host); let q = "Q", at = 0.55, shape = "organ";
  const draw = () => {
    const isQ = q === "Q", C0 = closedCurve(SHAPES[shape].pts, SHAPES[shape].sharp), C = isQ ? C0 : { ...C0, x: C0.y, y: C0.x, x0: C0.y0, x1: C0.y1, y0: C0.x0, y1: C0.x1 };  // for P the axes are exchanged: vertical lines
    const val = isQ ? (s, l) => f(s, l)[1] : (s, l) => f(l, s)[0], X = x => W / 2 + K * x, Y = y => H / 2 - K * y, place = (s, l) => (isQ ? [X(s), Y(l)] : [X(l), Y(s)]), k = crossings(C, at), pairs = []; for (let i = 0; i + 1 < k.length; i += 2) pairs.push([k[i][0], k[i + 1][0]]);
    const diff = l => { const z = crossings(C, l); let s = 0; for (let i = 0; i + 1 < z.length; i += 2) s += val(z[i + 1][0], l) - val(z[i][0], l); return s; }, sum = across(C0, isQ ? (x, y) => [0, 0, 0, 0, f(x, y)[4], 0] : (x, y) => [0, 0, 0, f(x, y)[3], 0, 0], "along").at(-1);  // P: "along" takes it with the minus sign of the theorem
    title(isQ ? tr(`Q on the horizontal line y = ${sg(at)} through the enclosed area, in the field of a vortex`, `Q auf der waagerechten Linie y = ${sg(at)} durch die eingeschlossene Fläche, im Feld eines Wirbels`) : tr(`P on the vertical line x = ${sg(at)} through the enclosed area, in the field of a vortex`, `P auf der senkrechten Linie x = ${sg(at)} durch die eingeschlossene Fläche, im Feld eines Wirbels`));
    label(isQ ? tr("Line through the area; the boundary runs upwards at its right end and downwards at its left end", "Linie durch die Fläche; der Rand läuft an ihrem rechten Ende aufwärts, an ihrem linken abwärts") : tr("Line through the area; the boundary runs to the right at its lower end and to the left at its upper end", "Linie durch die Fläche; der Rand läuft an ihrem unteren Ende nach rechts, an ihrem oberen nach links"), isQ ? tr("Q along this line, and the difference of Q between its ends for all lines", "Q entlang dieser Linie und die Differenz von Q zwischen den Enden für alle Linien") : tr("P along this line, and the difference of P between its ends for all lines", "P entlang dieser Linie und die Differenz von P zwischen den Enden für alle Linien"));
    g.clearRect(0, 0, W, H); arrows(g, f, { X, Y, x0: -2.2, x1: 2.2, y0: -2.1, y1: 2.1, d: 0.35, k: 16, most: 28, col: "#c4c4c4" }); outline(g, C0, X, Y); g.fillStyle = "rgba(255,122,0,0.13)"; g.fill(); g.strokeStyle = "#000"; g.lineWidth = 2.4; g.stroke();
    for (const [a, b] of pairs) { g.beginPath(); g.moveTo(...place(a, at)); g.lineTo(...place(b, at)); g.strokeStyle = ORANGE; g.lineWidth = 4; g.stroke(); }
    for (const [a, b] of pairs) [[a, -1], [b, 1]].forEach(([s, d]) => { const [x, y] = place(s, at), e = isQ ? [0, -d] : [-d, 0]; arrow(g, x - 20 * e[0], y - 20 * e[1], x + 24 * e[0], y + 24 * e[1], "#000", 4, 13); dot(g, x, y, 4.5, "#fff"); });
    const A = { x0: 60, w: 368, h: 138 }, ls = Array.from({ length: 121 }, (_, i) => C.y0 + (C.y1 - C.y0) * (i + 0.5) / 121), all = ls.map(l => [l, diff(l)]), s0 = C.x0 - 0.3, s1 = C.x1 + 0.3, prof = Array.from({ length: 121 }, (_, i) => { const s = s0 + (s1 - s0) * i / 120; return [s, val(s, at)]; }), v = prof.map(z => z[1]), ya = span(Math.min(...v, 0), Math.max(...v, 0)), yb = span(Math.min(0, ...all.map(z => z[1])), Math.max(0, ...all.map(z => z[1]))), [sx, lx] = isQ ? ["x", "y"] : ["y", "x"];
    const f1 = frame({ ...A, y0: 8, x: { a: -2, b: 2, step: 1, minor: 0.2 }, y: ya, xlab: sx, ylab: isQ ? "Q" : "P" }), d2 = { ...A, y0: 212, x: { a: -2, b: 2, step: 1, minor: 0.2 }, y: yb, xlab: lx, ylab: tr("difference", "Differenz") }, f2 = frame(d2);
    right.innerHTML = svg(440, 400, f1.s + f1.line(prof.filter(z => z[0] >= -2 && z[0] <= 2), "#000") + pairs.map(([a, b]) => f1.line(prof.filter(z => z[0] > a && z[0] < b), ORANGE) + spot(f1, a, val(a, at)) + spot(f1, b, val(b, at)) + `<path d="M${f1.x(a)} ${f1.y(val(a, at))}H${f1.x(b)}V${f1.y(val(b, at))}" fill="none" stroke="#000" stroke-dasharray="4 3"/>`).join("") + frame({ ...d2, back: shade(f2, all) }).s + f2.line(all, ORANGE) + `<path d="M${f2.x(at)} 212V350" stroke="#000" stroke-dasharray="4 3"/>` + spot(f2, at, diff(at)));
    const one = pairs.map(([a, b]) => `${sg(val(b, at))} − (${sg(val(a, at))})`).join(" + "), line = around(C0, isQ ? (x, y) => [0, f(x, y)[1]] : (x, y) => [f(x, y)[0], 0], "along").at(-1);
    say(isQ ? tr(`On this line: ${one} = <b>${sg(diff(at))}</b>. Over all lines (orange area): ∬ ∂Q/∂x dA = <b class="or">${sg(sum)}</b>. Along the boundary: ∮ Q dy = <b>${sg(line)}</b>.`, `Auf dieser Linie: ${one} = <b>${sg(diff(at))}</b>. Über alle Linien (orange Fläche): ∬ ∂Q/∂x dA = <b class="or">${sg(sum)}</b>. Entlang des Randes: ∮ Q dy = <b>${sg(line)}</b>.`) : tr(`On this line: ${one} = <b>${sg(diff(at))}</b>. Over all lines, with the minus sign: −∬ ∂P/∂y dA = <b class="or">${sg(sum)}</b>. Along the boundary: ∮ P dx = <b>${sg(line)}</b>.`, `Auf dieser Linie: ${one} = <b>${sg(diff(at))}</b>. Über alle Linien, mit dem Minuszeichen: −∬ ∂P/∂y dA = <b class="or">${sg(sum)}</b>. Entlang des Randes: ∮ P dx = <b>${sg(line)}</b>.`));
  };
  const box = controls(host); choice(box, "proof", [["Q", tr("Q, horizontal lines", "Q, waagerechte Linien")], ["P", tr("P, vertical lines", "P, senkrechte Linien")]], q, v => { q = v; at = 0.3; pos.set(at); draw(); });
  const pos = slider(box, { min: -1.2, max: 1.4, step: 0.01, value: at, label: tr("position of the line", "Lage der Linie"), show: v => sg(v) }, v => { at = v; draw(); }), pick = el("select"); pick.append(...["organ", "circle", "square"].map(k => el("option", { value: k, textContent: SHAPES[k].name }))); pick.setAttribute("aria-label", tr("curve", "Kurve")); pick.addEventListener("change", () => { shape = pick.value; draw(); }); box.append(pick);
  drag(c, W, H, () => (x, y) => { at = Math.min(Math.max(q === "Q" ? (H / 2 - y) / K : (x - W / 2) / K, -1.2), 1.4); pos.set(at); draw(); }, false); draw();
});

// ---- flux form: energy balance of an organ in a photon beam ----
// two dimensions: source at the distance ssd above the surface z = 0; energy fluence 1 at the surface on the axis, decreasing as 1/r and with exp(-mu * path in water)
figure("fig-beam", (host, t0) => {
  const title = heading(host, t0), [left, right, label] = halves(host), W = 420, H = 400, K = 16.6, TOP = 50, [c, g] = canvas(left, W, H), p = { mu: 0.05, ssd: 100, w: 10, R: 3, x: 1.2, z: 8 }, say = line2(host);
  const X = x => W / 2 + K * x, Y = z => TOP + K * z, psi = (x, z) => { const h = p.ssd + z, r = Math.hypot(x, h); if (Math.abs(x) * p.ssd > p.w / 2 * h) return [0, 0, 0]; const v = p.ssd / r * Math.exp(-p.mu * r * Math.max(z, 0) / h); return [v * x / r, v * h / r, v]; };  // x and z component, magnitude
  const draw = () => {
    title(tr(`Energy balance of a round region (radius ${sg(p.R, 1)} cm) in water: primary photons, μ = ${sg(p.mu, 3)} 1/cm, field width ${sg(p.w, 1)} cm, source ${sg(p.ssd, 0)} cm above the surface`, `Energiebilanz eines runden Gebiets (Radius ${sg(p.R, 1)} cm) in Wasser: primäre Photonen, μ = ${sg(p.mu, 3)} 1/cm, Feldbreite ${sg(p.w, 1)} cm, Quelle ${sg(p.ssd, 0)} cm über der Oberfläche`));
    label(tr("Beam from above; boundary black where energy enters, orange where it leaves", "Strahl von oben; Rand schwarz, wo Energie eintritt, orange, wo sie austritt"), tr("Energy fluence through the boundary as a function of the angle, from the right side counterclockwise", "Energiefluenz durch den Rand in Abhängigkeit vom Winkel, von rechts gegen den Uhrzeigersinn"));
    g.clearRect(0, 0, W, H); g.fillStyle = "rgb(222, 236, 248)"; g.fillRect(0, Y(0), W, H); const n = 60;
    for (let i = 0; i < n; i++) { const z = -3 + 24 * i / n; for (const s of [0]) { const a = p.w / 2 * (p.ssd + z) / p.ssd, b = p.w / 2 * (p.ssd + z + 24 / n) / p.ssd; g.fillStyle = `rgba(70, 70, 70, ${0.42 * psi(0, z + 12 / n)[2]})`; g.beginPath(); g.moveTo(X(-a), Y(z)); g.lineTo(X(a), Y(z)); g.lineTo(X(b), Y(z + 24 / n)); g.lineTo(X(-b), Y(z + 24 / n)); g.fill(); } }
    g.strokeStyle = "#000"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(W, Y(0)); g.stroke();
    arrows(g, (x, y) => { const q = psi(x, -y); return [q[0], -q[1]]; }, { X, Y: y => Y(-y), x0: -12, x1: 12, y0: -20, y1: 2, d: 2, k: 24, most: 30, col: "#555" });
    const N = 720, q = Array.from({ length: N }, (_, i) => { const a = TAU * (i + 0.5) / N, f = psi(p.x + p.R * Math.cos(a), p.z - p.R * Math.sin(a)); return [360 * (i + 0.5) / N, f[0] * Math.cos(a) - f[1] * Math.sin(a)]; }), ds = TAU * p.R / N, into = -q.reduce((s, v) => s + Math.min(v[1], 0), 0) * ds, away = q.reduce((s, v) => s + Math.max(v[1], 0), 0) * ds;
    let lost = 0; const M = 120, e = 2 * p.R / M; for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) { const x = -p.R + (i + 0.5) * e, z = -p.R + (j + 0.5) * e; if (x * x + z * z < p.R ** 2 && p.z + z > 0) lost += p.mu * psi(p.x + x, p.z + z)[2] * e * e; }
    g.beginPath(); g.arc(X(p.x), Y(p.z), K * p.R, 0, 7); g.fillStyle = "rgba(255, 122, 0, 0.28)"; g.fill(); g.lineWidth = 5;
    for (let i = 0; i < N; i += 6) { const v = q[i + 3][1]; g.beginPath(); g.arc(X(p.x), Y(p.z), K * p.R, -TAU * (i + 6.3) / N, -TAU * i / N); g.strokeStyle = Math.abs(v) < 1e-9 ? "#bbb" : v > 0 ? ORANGE : "#000"; g.stroke(); }
    write(g, tr("water", "Wasser"), 10, Y(0) + 14, { align: "left", size: 13 });
    const fr = { x0: 60, y0: 8, w: 368, h: 340, x: { a: 0, b: 360, step: 90, minor: 15 }, y: { a: -1, b: 1, step: 0.5, minor: 0.1, fmt: v => sg(v, 1) }, xlab: tr("angle (°)", "Winkel (°)"), ylab: tr("Ψ · n (surface on the axis: 1)", "Ψ · n (Oberfläche auf der Achse: 1)") }, z = frame(fr), pc = v => sg(into ? 100 * v / into : 0, 1) + " %";
    right.innerHTML = svg(440, 400, frame({ ...fr, back: shade(z, q) }).s + z.line([[0, 0], [360, 0]], "#000", 'stroke-width="1"') + z.line(q, "#000") + words(z.x(270), z.y(0.88), tr("leaves (bottom)", "tritt aus (unten)"), "#a34e00", "middle") + words(z.x(90), z.y(-0.94), tr("enters (top)", "tritt ein (oben)"), "#000", "middle"));
    say(tr(`Entering: 100 %. Leaving: ${pc(away)}. Difference along the boundary: <b>${pc(into - away)}</b>. μΨ, added up over the area: <b class="or">${pc(lost)}</b>.`, `Eintretend: 100 %. Austretend: ${pc(away)}. Differenz entlang des Randes: <b>${pc(into - away)}</b>. μΨ, summiert über die Fläche: <b class="or">${pc(lost)}</b>.`));
  };
  const box = controls(host); for (const [k, name, min, max, step, d, unit] of [["mu", "μ", 0, 0.3, 0.005, 3, " 1/cm"], ["R", tr("radius", "Radius"), 0.5, 6, 0.1, 1, " cm"], ["w", tr("field width", "Feldbreite"), 2, 20, 0.5, 1, " cm"], ["ssd", tr("distance of the source", "Abstand der Quelle"), 10, 200, 5, 0, " cm"]]) slider(box, { min, max, step, value: p[k], label: name, show: v => sg(v, d) + unit }, v => { p[k] = v; draw(); });
  drag(c, W, H, (x, y) => { if (Math.hypot(x - X(p.x), y - Y(p.z)) > K * p.R + 6) return null; const dx = X(p.x) - x, dy = Y(p.z) - y; return (x, y) => { p.x = Math.min(Math.max((x + dx - W / 2) / K, -12), 12); p.z = Math.min(Math.max((y + dy - TOP) / K, p.R), 20); draw(); }; }); draw();
});

// ---- area of a contour from its points ----
const KIDNEY = [[2.6, 0.3], [2.3, 1.7], [0.9, 2.5], [-0.9, 2.3], [-2.3, 1.2], [-2.6, -0.5], [-1.9, -1.9], [-0.7, -2.1], [-0.35, -1.1], [0.4, -0.75], [1.6, -1.1]];
figure("fig-area", (host, t0) => {
  const title = heading(host, t0), [left, right, label] = halves(host), W = 420, H = 400, K = 52, [c, g] = canvas(left, W, H), full = closedCurve(KIDNEY, false, true, 1100), area = around(full, (x, y) => [-y / 2, x / 2], "along").at(-1), say = line2(host); let n = 20, t = 1, O = [-3.1, -2.9];
  const X = x => W / 2 + K * x, Y = y => H / 2 - K * y; label(tr("Triangles between the origin (cross) and the sides: orange positive, dark grey negative", "Dreiecke zwischen dem Ursprung (Kreuz) und den Seiten: orange positiv, dunkelgrau negativ"), tr("Sum of the triangles as a function of the number of sides passed", "Summe der Dreiecke in Abhängigkeit von der Zahl der durchlaufenen Seiten"));
  const draw = () => {
    title(tr(`Area of an organ contour with ${n} points, calculated from the coordinates of the points`, `Fläche einer Organkontur mit ${n} Punkten, berechnet aus den Koordinaten der Punkte`));
    const P = Array.from({ length: n }, (_, i) => { const q = pointOn(full, i / n * full.length); return [q.x, q.y]; }), tri = P.map((a, i) => { const b = P[(i + 1) % n]; return ((a[0] - O[0]) * (b[1] - O[1]) - (b[0] - O[0]) * (a[1] - O[1])) / 2; }), m = Math.round(t * n), sum = [0]; for (const v of tri) sum.push(sum.at(-1) + v);
    g.clearRect(0, 0, W, H); for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % n]; g.beginPath(); g.moveTo(X(O[0]), Y(O[1])); g.lineTo(X(a[0]), Y(a[1])); g.lineTo(X(b[0]), Y(b[1])); g.closePath(); g.fillStyle = mix(tri[i] > 0 ? ORANGE : GREY, tri[i] > 0 ? 0.3 : 0.42); g.fill(); g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 0.7; g.stroke(); }
    outline(g, full, X, Y); g.strokeStyle = "#999"; g.lineWidth = 1.2; g.stroke(); g.beginPath(); P.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](X(x), Y(y))); g.closePath(); g.strokeStyle = "#000"; g.lineWidth = 2.2; g.stroke(); for (const [x, y] of P) dot(g, X(x), Y(y), n > 40 ? 2.2 : 3.4, "#000", null);
    g.lineWidth = 2; g.beginPath(); g.moveTo(X(O[0]) - 8, Y(O[1])); g.lineTo(X(O[0]) + 8, Y(O[1])); g.moveTo(X(O[0]), Y(O[1]) - 8); g.lineTo(X(O[0]), Y(O[1]) + 8); g.stroke();
    const ax = span(Math.min(0, ...sum), Math.max(area * 1.1, ...sum)), s = stepOf(n), z = frame({ x0: 60, y0: 8, w: 368, h: 340, x: { a: 0, b: n, step: Math.max(1, s), minor: Math.max(1, s / 5) }, y: ax, xlab: tr("sides passed", "durchlaufene Seiten"), ylab: tr("sum of the triangles (cm²)", "Summe der Dreiecke (cm²)") });
    right.innerHTML = svg(440, 400, z.s + z.line([[0, area], [n, area]], "#000") + z.line(sum.slice(0, m + 1).map((v, i) => [i, v]), ORANGE) + spot(z, m, sum[m], ORANGE) + legend(72, 296 + (ax.a < 0 ? -278 : 0), [[tr("area within the smooth contour", "Fläche in der glatten Kontur"), "line", "#000"], [tr("sum of the triangles", "Summe der Dreiecke"), "line", ORANGE]], 230));
    say(tr(`Polygon: <b class="or">${sg(sum[n])} cm²</b>. Smooth contour: <b>${sg(area)} cm²</b>. Deviation: ${sg(100 * (sum[n] / area - 1))} %.`, `Polygon: <b class="or">${sg(sum[n])} cm²</b>. Glatte Kontur: <b>${sg(area)} cm²</b>. Abweichung: ${sg(100 * (sum[n] / area - 1))} %.`));
  };
  const box = controls(host), run = loop(dt => { t = Math.min(1, t + dt / 6); part.set(t); if (t >= 1) { run.on = false; b.textContent = tr("run", "Start"); } draw(); }), b = button(box, tr("run", "Start"), () => { if (t >= 1) t = 0; run.on = !run.on; b.textContent = run.on ? tr("pause", "Pause") : tr("run", "Start"); });
  const part = slider(box, { min: 0, max: 1, value: 1, label: tr("part", "Anteil"), show: v => Math.round(100 * v) + " %" }, v => { t = v; run.on = false; b.textContent = tr("run", "Start"); draw(); }); slider(box, { min: 3, max: 80, step: 1, value: n, label: tr("number of points", "Zahl der Punkte"), show: v => v }, v => { n = v; draw(); });
  drag(c, W, H, (x, y) => (Math.hypot(x - X(O[0]), y - Y(O[1])) < 24 ? (x, y) => { O = [Math.min(Math.max((x - W / 2) / K, -3.8), 3.8), Math.min(Math.max((H / 2 - y) / K, -3.6), 3.6)]; draw(); } : null)); draw(); return on => (run.seen = on);
});

// ---- planimeter: arm of the length L, one end on a rail (x = 0), the other on the contour; the wheel turns only across the arm ----
figure("fig-plani", (host, t0) => {
  const title = heading(host, t0), [left, right, label] = halves(host), W = 420, H = 400, K = 31, [c, g] = canvas(left, W, H), p = { L: 9, wheel: 0.7, size: 1, x: 4.7, y: 1.3 }, say = line2(host); let t = 1, C, roll, area;
  const X = x => 40 + K * x, Y = y => H / 2 + 40 - K * y, foot = (x, y) => y - Math.sqrt(Math.max(p.L ** 2 - x * x, 0));  // y of the end on the rail
  const calculate = () => { C = closedCurve(KIDNEY.map(q => [p.x + p.size * q[0], p.y + p.size * q[1]]), false, true, 1100); area = around(C, (x, y) => [-y / 2, x / 2], "along").at(-1); roll = [0];
    for (let i = 0; i < C.n; i++) { const j = (i + 1) % C.n, a = [C.x[i], C.y[i]], b = [C.x[j], C.y[j]], e = foot(...a), f = foot(...b), at = (q, r) => [p.wheel * q[0], r + p.wheel * (q[1] - r)], u = at(a, e), v = at(b, f), mx = (a[0] + b[0]) / 2, h = Math.sqrt(p.L ** 2 - mx * mx); roll.push(roll[i] + (-(v[0] - u[0]) * h + (v[1] - u[1]) * mx) / p.L); } };  // motion of the wheel perpendicular to the arm
  label(tr("Arm between the rail (left) and the contour, with the measuring wheel", "Arm zwischen der Schiene (links) und der Kontur, mit dem Messrad"), tr("Rolled distance of the wheel times the length of the arm, as a function of the path along the contour", "Abrollweg des Rades mal Armlänge in Abhängigkeit vom Weg entlang der Kontur"));
  const draw = () => {
    title(tr(`Planimeter with an arm of the length L = ${sg(p.L, 1)} cm, guided once around the contour`, `Planimeter mit einem Arm der Länge L = ${sg(p.L, 1)} cm, einmal um die Kontur geführt`));
    g.clearRect(0, 0, W, H); const q = pointOn(C, Math.min(t, 0.99999) * C.length), i = Math.round(t * C.n), e = foot(q.x, q.y), wx = p.wheel * q.x, wy = e + p.wheel * (q.y - e), ux = q.x / p.L, uy = (q.y - e) / p.L, now = roll[i];
    arrows(g, (x, y) => (Math.abs(x) < p.L ? [-Math.sqrt(p.L ** 2 - x * x) / p.L, x / p.L] : [0, 0]), { X, Y, x0: 0.6, x1: 12, y0: -5.4, y1: 7.4, d: 1.15, k: 18, most: 18, col: "#c8c8c8" });
    g.strokeStyle = "#000"; g.lineWidth = 1.4; for (const d of [-5, 5]) { g.beginPath(); g.moveTo(X(0) + d, 0); g.lineTo(X(0) + d, H); g.stroke(); }
    outline(g, C, X, Y); g.fillStyle = "rgba(255, 122, 0, 0.16)"; g.fill(); g.strokeStyle = "#aaa"; g.lineWidth = 2; g.stroke(); outline(g, C, X, Y, i); g.strokeStyle = "#000"; g.lineWidth = 3; g.stroke();
    g.beginPath(); g.moveTo(X(0), Y(e)); g.lineTo(X(q.x), Y(q.y)); g.strokeStyle = "#000"; g.lineWidth = 4; g.stroke(); dot(g, X(0), Y(e), 6, "#fff"); dot(g, X(q.x), Y(q.y), 5, "#000", "#fff", 2);
    g.save(); g.translate(X(wx), Y(wy)); g.rotate(-Math.atan2(uy, ux)); g.fillStyle = "#fff"; g.strokeStyle = ORANGE; g.lineWidth = 2.5; g.fillRect(-6, -17, 12, 34); g.strokeRect(-6, -17, 12, 34); g.beginPath(); g.rect(-6, -17, 12, 34); g.clip(); g.lineWidth = 1.5; for (let m = -6; m < 7; m++) { const y = m * 8 - ((K * now) % 8 + 8) % 8; g.beginPath(); g.moveTo(-6, y); g.lineTo(6, y); g.stroke(); } g.restore();  // wheel seen from above; its marks move with the rolled distance
    const v = roll.map(z => z * p.L), ax = span(Math.min(0, ...v), Math.max(area * 1.1, ...v)), z = frame({ x0: 60, y0: 8, w: 368, h: 340, x: { a: 0, b: 100, step: 20, minor: 5 }, y: ax, xlab: tr("part of the path (%)", "Anteil des Weges (%)"), ylab: tr("rolled distance × L (cm²)", "Abrollweg × L (cm²)") });
    right.innerHTML = svg(440, 400, z.s + z.line([[0, area], [100, area]], "#000") + z.line(v.slice(0, i + 1).filter((_, k) => k % 5 === 0 || k === i).map((q, k, l) => [k === l.length - 1 ? 100 * i / C.n : 500 * k / C.n, q]), ORANGE) + spot(z, 100 * i / C.n, v[i], ORANGE) + legend(196, 296, [[tr("area", "Fläche"), "line", "#000"], [tr("rolled distance × L", "Abrollweg × L"), "line", ORANGE]], 180));
    say(tr(`Rolled distance: ${sg(now)} cm. Times L: <b class="or">${sg(now * p.L)} cm²</b>. Area: <b>${sg(area)} cm²</b>.`, `Abrollweg: ${sg(now)} cm. Mal L: <b class="or">${sg(now * p.L)} cm²</b>. Fläche: <b>${sg(area)} cm²</b>.`));
  };
  const box = controls(host), run = loop(dt => { t = Math.min(1, t + dt / 9); part.set(t); if (t >= 1) { run.on = false; b.textContent = tr("run", "Start"); } draw(); }), b = button(box, tr("run", "Start"), () => { if (t >= 1) t = 0; run.on = !run.on; b.textContent = run.on ? tr("pause", "Pause") : tr("run", "Start"); }), part = slider(box, { min: 0, max: 1, value: 1, label: tr("part", "Anteil"), show: v => Math.round(100 * v) + " %" }, v => { t = v; run.on = false; b.textContent = tr("run", "Start"); draw(); });
  const again = () => { calculate(); draw(); }, most = () => p.x + 2.75 * p.size;
  for (const [k, name, min, max, d, show] of [["L", tr("arm length L", "Armlänge L"), 8.2, 14, 0.1, v => sg(v, 1) + " cm"], ["wheel", tr("position of the wheel", "Lage des Rades"), 0.15, 0.9, 0.05, v => Math.round(100 * v) + " %"], ["size", tr("size of the contour", "Größe der Kontur"), 0.4, 1.25, 0.05, v => sg(v)]]) slider(box, { min, max, step: d, value: p[k], label: name, show }, v => { p[k] = v; again(); });
  drag(c, W, H, (x, y) => { if (!winding(C, (x - 40) / K, (H / 2 + 40 - y) / K)) return null; const dx = X(p.x) - x, dy = Y(p.y) - y; return (x, y) => { p.x = Math.min(Math.max((x + dx - 40) / K, 0.4 + 2.75 * p.size), 8 - 2.75 * p.size); p.y = Math.min(Math.max((H / 2 + 40 - y - dy) / K, -1.5), 4.5); again(); }; });
  calculate(); draw(); return on => (run.seen = on);
});
