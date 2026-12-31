// The picture at the top of the page: a field and a closed curve, both adjustable. A point runs along the curve while the enclosed
// area is swept from the bottom to the top; the graph shows both sums, which end at the same value.
{
  const START = { form: "along", field: "vortex", u: 0, v: 0, shape: "organ", ccw: true, size: 1, cell: 0.25, own: ["-y*exp(-x^2)", "x^2/2"] };
  const S = { ...START, t: 1, par: Object.fromEntries(Object.entries(FIELDS).map(([k, F]) => [k, Object.fromEntries(Object.entries(F.par).map(([n, p]) => [n, p[3]]))])), at: Object.fromEntries(Object.entries(FIELDS).filter(([, F]) => F.at).map(([k, F]) => [k, [...F.at]])) };
  const VIEW = 3, W = 600, K = W / 2 / VIEW, X = x => W / 2 + K * x, Y = y => W / 2 - K * y, [c, g] = canvas($("picture"), W, W);
  let pts, sharp, free = null, drawing = false, f, C, sumC, sumA, cells, top, playing = false;

  const points = () => { const q = SHAPES[S.shape]; pts = q.pts.map(p => [...p]); sharp = !!q.sharp; free = null; S.size = 1; };
  function field() {
    const F = FIELDS[S.field], p = S.par[S.field], [cx, cy] = S.at[S.field] ?? [0, 0]; let own = null;
    if (S.field === "own") { try { own = ownField(...S.own); $("ownfield").classList.remove("bad"); } catch { $("ownfield").classList.add("bad"); return; } }  // an unfinished formula: the old field stays
    f = own ? (x, y) => { const q = own(x, y); q[0] += S.u; q[1] += S.v; return q; } : (x, y) => { const q = F.f(x - cx, y - cy, p); q[0] += S.u; q[1] += S.v; return q; };
  }
  function calculate() {
    C = free ? closedCurve(free, true, S.ccw === free.ccw, 720) : closedCurve(pts, sharp, S.ccw); sumC = around(C, f, S.form); sumA = across(C, f, S.form);
    cells = []; top = 0; const h = S.cell, q = density[S.form];
    for (let y = Math.floor(C.y0 / h) * h; y < C.y1; y += h) for (let x = Math.floor(C.x0 / h) * h; x < C.x1; x += h) {
      let w = 0; for (const [a, b] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) if (!w) w = winding(C, x + a * h, y + b * h);
      if (w) { const d = w * q(f(x + h / 2, y + h / 2)); cells.push([x, y, d]); top = Math.max(top, Math.abs(d)); }
    }
  }
  function picture() {
    const h = S.cell, sweep = C.y0 + S.t * (C.y1 - C.y0), n = Math.round(S.t * C.n), form = S.form; g.clearRect(0, 0, W, W); g.lineJoin = "round";
    g.save(); outline(g, C, X, Y); g.closePath(); g.clip(); if (S.t < 1) { g.beginPath(); g.rect(0, Y(sweep), W, W); g.clip(); }
    for (const [x, y, d] of cells) { if (top > 1e-9) { g.fillStyle = mix(d > 0 ? ORANGE : GREY, (d > 0 ? 0.75 : 0.5) * Math.abs(d) / top); g.fillRect(X(x), Y(y + h), K * h, K * h); } g.strokeStyle = "rgba(0, 0, 0, 0.16)"; g.lineWidth = 0.8; g.strokeRect(X(x), Y(y + h), K * h, K * h); }
    g.restore();
    let most = 0; for (let y = -2.8; y < 3; y += 0.4) for (let x = -2.8; x < 3; x += 0.4) { const F = f(x, y); most = Math.max(most, Math.hypot(F[0], F[1])); }
    arrows(g, f, { X, Y, x0: -3, x1: 3, y0: -3, y1: 3, d: 0.4, k: most ? 36 / most : 0, most: 36, col: "#8c8c8c" });
    if (S.t < 1) { outline(g, C, X, Y); g.strokeStyle = "#bbb"; g.lineWidth = 2; g.stroke(); g.save(); outline(g, C, X, Y); g.clip(); g.beginPath(); g.moveTo(0, Y(sweep)); g.lineTo(W, Y(sweep)); g.strokeStyle = ORANGE; g.lineWidth = 2.5; g.stroke(); g.restore(); }
    outline(g, C, X, Y, n); g.strokeStyle = "#000"; g.lineWidth = 3.2; g.stroke();
    for (let i = 0; i < 6; i++) { const p = pointOn(C, (i + 0.5) / 6 * C.length); arrow(g, X(p.x) - 6 * p.u, Y(p.y) + 6 * p.v, X(p.x) + 8 * p.u, Y(p.y) - 8 * p.v, (i + 0.5) / 6 <= S.t ? "#000" : "#bbb", 1, 14); }
    if (!free) for (const [x, y] of pts) dot(g, X(x), Y(y), 4.5, "#fff");
    if (S.at[S.field] && !["shear", "saddle"].includes(S.field)) { const [x, y] = S.at[S.field].map((v, i) => (i ? Y(v) : X(v))); g.strokeStyle = "#000"; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 7, y); g.lineTo(x + 7, y); g.moveTo(x, y - 7); g.lineTo(x, y + 7); g.stroke(); }
    const p = pointOn(C, Math.min(S.t, 0.99999) * C.length), F = f(p.x, p.y), k = most ? 80 / most : 0, a = form === "along" ? [p.u, p.v] : [p.v, -p.u], q = F[0] * a[0] + F[1] * a[1];  // field at the point and its component along or across the curve
    if (S.t < 1) { g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(p.x) + k * F[0], Y(p.y) - k * F[1]); g.lineTo(X(p.x) + k * q * a[0], Y(p.y) - k * q * a[1]); g.strokeStyle = "#000"; g.lineWidth = 1; g.stroke(); g.setLineDash([]); arrow(g, X(p.x), Y(p.y), X(p.x) + k * F[0], Y(p.y) - k * F[1], "#000", 2, 10); arrow(g, X(p.x), Y(p.y), X(p.x) + k * q * a[0], Y(p.y) - k * q * a[1], "#000", 5, 14); }
    dot(g, X(p.x), Y(p.y), 6, "#000", "#fff", 2);
    g.strokeStyle = "#000"; g.lineWidth = 1.4; g.strokeRect(0.7, 0.7, W - 1.4, W - 1.4);
  }
  function graph() {
    const n = C.n, r = sumA.length - 1, to = S.t, ax = span(Math.min(0, ...sumC, ...sumA), Math.max(0, ...sumC, ...sumA)), out = S.form === "out", i = Math.round(to * n), j = Math.round(to * r);
    const F = frame({ x0: 62, y0: 10, w: 440, h: 236, x: { a: 0, b: 100, step: 20, minor: 5 }, y: ax, xlab: tr("part of the curve and of the area (%)", "Anteil der Kurve und der Fläche (%)"), ylab: tr("sum up to this point", "Summe bis hierher") });
    const a = sumC.slice(0, i + 1).map((v, k) => [100 * k / n, v]), b = sumA.slice(0, j + 1).map((v, k) => [100 * k / r, v]);
    $("sums").innerHTML = svg(512, 290, F.s + F.line(b, ORANGE) + F.line(a, "#000") + `<circle cx="${F.x(100 * to)}" cy="${F.y(b.at(-1)[1])}" r="5" fill="${ORANGE}"/><circle cx="${F.x(100 * to)}" cy="${F.y(a.at(-1)[1])}" r="3.4" fill="#000"/>` + legend(ax.b > -ax.a ? 76 : 76, ax.b > -ax.a ? 22 : 196, [[out ? tr("through the curve", "durch die Kurve") : tr("along the curve", "entlang der Kurve"), "line", "#000"], [tr("over the area", "über die Fläche"), "line", ORANGE]], 158));
    $("valC").textContent = sg(a.at(-1)[1]); $("valA").textContent = sg(b.at(-1)[1]);
    const gap = Math.abs(sumC.at(-1) - sumA.at(-1)); $("singular").hidden = !(S.field === "own" && gap > 0.02 * Math.max(0.5, Math.abs(sumC.at(-1))));
    const F0 = FIELDS[S.field], list = S.field === "own" ? `P = ${S.own[0]}, Q = ${S.own[1]}`.replace(/</g, "&lt;") : Object.entries(F0.par).map(([k, q]) => `${q[0]} ${sg(S.par[S.field][k])}`).join(", ");
    head.innerHTML = `${tr("Fig.", "Abb.")} 1. ` + (out ? tr("Flux through a closed curve and divergence over the enclosed area, both added up step by step.", "Fluss durch eine geschlossene Kurve und Divergenz über die eingeschlossene Fläche, beide schrittweise summiert.") : tr("Circulation along a closed curve and curl over the enclosed area, both added up step by step.", "Zirkulation entlang einer geschlossenen Kurve und Rotation über die eingeschlossene Fläche, beide schrittweise summiert.")) + ` ${tr("Field", "Feld")}: ${F0.name} (${list}${S.u || S.v ? `; ${tr("uniform part", "homogener Anteil")} (${sg(S.u)}, ${sg(S.v)})` : ""}).`;
  }
  const show = () => { picture(); graph(); };
  const change = () => { field(); calculate(); show(); };
  const head = $("stagetitle"), progress = slider($("run"), { min: 0, max: 1, step: 0.001, value: 1, label: tr("part", "Anteil"), show: v => Math.round(100 * v) + " %" }, v => { stop(); S.t = v; show(); });
  const play = el("button", { type: "button", textContent: tr("run", "Start") }), run = loop(dt => { S.t = Math.min(1, S.t + dt / 9); progress.set(S.t); show(); if (S.t >= 1) stop(); });
  const stop = () => { run.on = false; play.textContent = tr("run", "Start"); };
  play.addEventListener("click", () => { if (run.on) return stop(); if (S.t >= 1) S.t = 0; run.on = true; play.textContent = tr("pause", "Pause"); });
  $("run").prepend(play); run.seen = true;

  // ---- controls ----
  const params = () => {
    const box = $("fieldpar"); box.replaceChildren(); $("ownfield").hidden = S.field !== "own";
    for (const [n, [name, min, max]] of Object.entries(FIELDS[S.field].par)) slider(box, { min, max, step: 0.05, value: S.par[S.field][n], label: name, show: v => sg(v) }, v => { S.par[S.field][n] = v; change(); });
  };
  const names = () => { const out = S.form === "out"; document.querySelectorAll("[data-form]").forEach(e => (e.hidden = e.dataset.form !== S.form)); $("plus").textContent = out ? tr("divergence > 0", "Divergenz > 0") : tr("curl > 0", "Rotation > 0"); $("minus").textContent = out ? tr("divergence < 0", "Divergenz < 0") : tr("curl < 0", "Rotation < 0"); };
  choice($("forms"), "form", [["along", tr("circulation and curl", "Zirkulation und Rotation")], ["out", tr("flux and divergence", "Fluss und Divergenz")]], S.form, v => { S.form = v; names(); change(); });
  const select = (box, list, now, go) => { const s = el("select"); s.append(...Object.entries(list).map(([k, v]) => el("option", { value: k, textContent: v.name }))); s.value = now; s.addEventListener("change", () => go(s.value)); $(box).append(s); return s; };
  select("fieldsel", FIELDS, S.field, v => { S.field = v; params(); change(); }).setAttribute("aria-label", tr("field", "Feld"));
  const uniform = $("uniform"); for (const [k, name] of [["u", tr("uniform part, x", "homogener Anteil, x")], ["v", tr("uniform part, y", "homogener Anteil, y")]]) slider(uniform, { min: -2, max: 2, step: 0.05, value: 0, label: name, show: v => sg(v) }, v => { S[k] = v; change(); });
  ["formP", "formQ"].forEach((id, i) => { $(id).value = S.own[i]; $(id).addEventListener("input", () => { S.own[i] = $(id).value; change(); }); });
  const shapes = select("shapesel", { ...SHAPES, own: { name: tr("own curve", "eigene Kurve") } }, S.shape, v => { if (v === "own") return pencil.click(); S.shape = v; points(); size.set(1); pencil.classList.remove("now"); drawing = false; change(); }); shapes.setAttribute("aria-label", tr("curve", "Kurve"));
  const pencil = button($("shapesel"), tr("draw", "zeichnen"), () => { drawing = !drawing; pencil.classList.toggle("now", drawing); if (!free) shapes.value = drawing ? "own" : S.shape; });
  const scaleBy = k => { const list = free ?? pts, m = list.reduce((s, p) => [s[0] + p[0] / list.length, s[1] + p[1] / list.length], [0, 0]); for (const p of list) for (const i of [0, 1]) p[i] = m[i] + k * (p[i] - m[i]); };
  const size = slider($("curvepar"), { min: 0.2, max: 1.6, step: 0.02, value: 1, label: tr("size", "Größe"), show: v => sg(v) }, v => { scaleBy(v / S.size); S.size = v; change(); });
  slider($("curvepar"), { min: 0.1, max: 1, step: 0.05, value: S.cell, label: tr("size of the cells", "Größe der Zellen"), show: v => sg(v) }, v => { S.cell = v; change(); });
  choice($("sense"), "sense", [[true, tr("counterclockwise", "gegen den Uhrzeigersinn")], [false, tr("clockwise", "im Uhrzeigersinn")]], true, v => { S.ccw = v; change(); });

  // the corner points, the centre of the field and the whole curve can be moved; with "draw" the mouse draws a new curve
  const limit = v => Math.min(Math.max(v, -2.95), 2.95), wx = x => (x - W / 2) / K, wy = y => (W / 2 - y) / K;
  const signed = list => list.reduce((s, p, i) => { const q = list[(i + 1) % list.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  drag(c, W, W, (x, y) => {
    if (drawing) {
      const line = []; const go = (x, y, first) => {
        const p = [limit(wx(x)), limit(wy(y))], q = line.at(-1); if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.04) return; line.push(p);
        picture(); g.beginPath(); line.forEach(([a, b], i) => g[i ? "lineTo" : "moveTo"](X(a), Y(b))); g.strokeStyle = ORANGE; g.lineWidth = 3; g.stroke();
      };
      go.end = () => { drawing = false; pencil.classList.remove("now"); if (line.length > 5 && Math.abs(signed(line)) > 0.02) { free = line; free.ccw = signed(line) > 0; S.size = 1; size.set(1); } shapes.value = free ? "own" : S.shape; change(); };
      return go;
    }
    const near = (p, r) => Math.hypot(X(p[0]) - x, Y(p[1]) - y) < r, a = S.at[S.field];
    if (a && !["shear", "saddle"].includes(S.field) && near(a, 13)) return (x, y) => { a[0] = limit(wx(x)); a[1] = limit(wy(y)); change(); };
    const q = free ? null : pts.find(p => near(p, 13)); if (q) return (x, y) => { q[0] = limit(wx(x)); q[1] = limit(wy(y)); change(); };
    if (!winding(C, wx(x), wy(y))) return null;
    let px = wx(x), py = wy(y); return (x, y) => { const dx = wx(x) - px, dy = wy(y) - py; if (C.x0 + dx < -3 || C.x1 + dx > 3 || C.y0 + dy < -3 || C.y1 + dy > 3) return; px += dx; py += dy; for (const p of free ?? pts) { p[0] += dx; p[1] += dy; } change(); };
  });
  points(); params(); names(); change();
  if (!calm()) { S.t = 0; run.on = true; play.textContent = tr("pause", "Pause"); }
}
