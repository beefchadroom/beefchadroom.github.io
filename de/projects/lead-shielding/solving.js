// Graphs and drawings of the pop-up "Solving algorithm", drawn when it is opened for the first time; those with sliders again whenever one of their values changes (tune.js). Black: the physics (exact curve), orange: what
// the solver uses of it (red was too dark on the black curves), grey: treated together instead of one by one; no other colours. Curves come from the functions of the solver (electrons.js,
// photons.js) and from solving-data.js (calc/solving_data.mjs); frame, legend, svg, words, heading: explain.js.
// Everything stands in one block, because all scripts of the page share their names.
{
  const MODEL = "#ff7a00", GREY = "#e6e6e6", D = SOLVING, T0 = 4.93;  // T0: electron energy of the examples (MeV)
  const line = (x1, y1, x2, y2, w = 1, col = "#000", more = "") => `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${col}" stroke-width="${w}" fill="none" ${more}/>`;
  const dot = (x, y, r = 3, col = "#000") => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${col}"/>`, ring = (x, y, r = 4) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="#fff" stroke="#000" stroke-width="1.6"/>`;
  const box = (x, y, w, h, fill, more = "") => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" ${more}/>`;
  const deg = a => `${fx(a, 1)}°`, MeV = t => `${fx(t, 2)} MeV`, sup = n => `10<tspan dy="-4" font-size="9">${n < 0 ? "−" : ""}${Math.abs(n)}</tspan>`;
  // one panel: frame of 356 x 236 in a picture of 430 x 292
  const W = 430, H = 292, P = { x0: 60, y0: 8, w: 356, h: 236 }, panel = o => frame({ ...P, ...o }), right = P.x0 + P.w;
  const curve = (f, pts) => f.line(pts, "#000", `style="stroke-width:2.6"`);
  const stairs = (f, l) => `<path d="${l.map(([a, b, y], i) => `${i ? "L" : "M"}${f.x(a).toFixed(1)} ${f.y(y).toFixed(1)}L${f.x(b).toFixed(1)} ${f.y(y).toFixed(1)}`).join("")}" fill="none" stroke="${MODEL}" stroke-width="2.3"/>`;  // l: from, to, value
  const pics = (list, keys = []) => `<div class="draw">${list.map(([t, s, w = W, h = H], i) => `<div${keys[i] ? ` class="sy sy-${keys[i]}"` : ""}><p class="dt">${t}</p>${svg(w, h, s)}</div>`).join("")}</div>`, small = t => `<p class="muted cap">${t}</p>`;
  const made = {}, picture = host => (made[host.id] ??= canvasHost(host));  // one place per graph, also when it is drawn again
  const fig = (id, title, list, note, keys) => { const host = $(id); heading(host)(title); picture(host).innerHTML = pics(list, keys) + small(note); };  // keys: the panel lights up with the phrases of this name in the text
  const edgesOf = n => { const { w } = gaussLegendre(n), e = [0]; let c = 1; for (let j = n - 1; j > 0; j--) { c -= w[j]; e.push(Math.acos(c) * 180 / Math.PI); } return [...e, 180]; };  // limits of n directions (degrees)
  const beam = tr("15 MV, 10 cm of water, 0.75 cm of lead and 5 cm of water, field 10 × 10 cm², SSD 100 cm", "15 MV, 10 cm Wasser, 0,75 cm Blei und 5 cm Wasser, Feld 10 × 10 cm², SSD 100 cm");

  // ---- section 1: sum over all interactions around P, and over the width for one interaction (drawing) ----
  function drawWidth() {
    const cx = 215, d = 46, at = [-4, -3, -2, -1, 0, 1, 2, 3, 4], y0 = 78, y1 = 190, share = i => D.sideways[Math.abs(i)], w = i => Math.max(share(i) * 0.17, 0.6), back = box(2, 40, 426, 178, "#f1f1f1"), pc = i => `${share(i)} %`;
    const many = back + at.map(i => line(cx + i * d, 12, cx + i * d, y0) + line(cx + i * d, y0, cx, y1, w(i))).join("") + at.map(i => ring(cx + i * d, y0) + words(cx + i * d + 6, y0 - 12, pc(i))).join("") + dot(cx, y1, 5.5) + words(cx + 12, y1 + 14, "<tspan font-weight='bold'>P</tspan>");
    const one = back + line(cx, 12, cx, y0) + at.map(i => line(cx, y0, cx + i * d, y1, w(i))).join("") + ring(cx, y0) + at.map(i => dot(cx + i * d, y1) + words(cx + i * d, y1 + 20, pc(i), "#000", "middle")).join("")
      + words(cx + 8, 24, tr("photon", "Photon")) + words(cx + 12, y0 + 2, tr("interaction", "Wechselwirkung")) + words(cx - 150, 134, tr("electrons", "Elektronen"), "#000", "middle");
    $("dr-width").innerHTML = pics([[tr("All interactions give dose to P", "Alle Wechselwirkungen geben Dosis an P ab"), many, W, 220], [tr("One interaction gives dose to the whole width", "Eine Wechselwirkung gibt Dosis an die ganze Breite ab"), one, W, 220]])
      + small(tr("Both pictures contain the same shares, so both sums are equal. Shares of the dose at 5 cm depth in water, 15 MV, in strips 2 mm wide. The lines connect start and end; the real paths of the electrons are curved.",
        "Beide Bilder enthalten dieselben Anteile, deshalb sind beide Summen gleich. Anteile an der Dosis in 5 cm Tiefe in Wasser, 15 MV, in Streifen von 2 mm Breite. Die Linien verbinden Anfang und Ende; die wirklichen Bahnen der Elektronen sind gekrümmt."));
  }

  // ---- section 1: all cells of one slab, and some of them enlarged ----
  function figCells() {
    const { T, v } = D.map, raw = Uint8Array.from(atob(v), c => c.charCodeAt(0)), lo = 0.1, hi = 12.5, cv = document.createElement("canvas"), k = 2; cv.width = P.w * k; cv.height = P.h * k;
    const ctx = cv.getContext && cv.getContext("2d"), col = Array.from({ length: cv.width }, (_, i) => Math.max(D.edges.findIndex(e => e > (i + 0.5) / cv.width * 180) - 1, 0));
    let url = "";
    if (ctx) {
      const im = ctx.createImageData(cv.width, cv.height);
      for (let r = 0; r < cv.height; r++) { const t = hi * (lo / hi) ** ((r + 0.5) / cv.height); let q = T.findIndex(e => e <= t * 1.015); if (q < 0) q = T.length - 1; for (let i = 0; i < cv.width; i++) { const o = 4 * (r * cv.width + i); im.data[o] = im.data[o + 1] = im.data[o + 2] = 255 - raw[q * 32 + col[i]]; im.data[o + 3] = 255; } }
      ctx.putImageData(im, 0, 0); url = cv.toDataURL();
    }
    const f = panel({ x: { a: 0, b: 180, step: 30, minor: 10 }, y: { a: lo, b: hi, log: true }, xlab: tr("angle to the beam axis (°)", "Winkel zur Strahlachse (°)"), ylab: tr("energy (MeV)", "Energie (MeV)"), back: url && `<image href="${url}" x="${P.x0}" y="${P.y0}" width="${P.w}" height="${P.h}" preserveAspectRatio="none"/>` });
    const y1 = f.y(D.table[0][0] * 1.015), y2 = f.y(D.table[3][0] / 1.015), map = f.s + `<rect x="${f.x(0)}" y="${y1}" width="${f.x(D.edges[6]) - f.x(0)}" height="${y2 - y1}" fill="none" stroke="${MODEL}" stroke-width="2.4"/>`;
    const cw = 54, ch = 44, x0 = 78, t0 = 34, top = Math.max(...D.table.flatMap(r => r[1])); let s = words(x0 + 3 * cw, 256, tr("angle to the beam axis", "Winkel zur Strahlachse"), "#000", "middle");
    for (let i = 0; i < 6; i++) s += words(x0 + (i + 0.5) * cw, t0 + 4 * ch + 18, deg(D.angles[i]), "#000", "middle");
    D.table.forEach(([t, n], r) => {
      s += words(x0 - 8, t0 + (r + 0.5) * ch + 5, MeV(t), "#000", "end");
      n.forEach((q, i) => { s += box(x0 + i * cw, t0 + r * ch, cw, ch, "#000", `fill-opacity="${(0.4 * q / top).toFixed(2)}"`) + `<rect x="${x0 + i * cw}" y="${t0 + r * ch}" width="${cw}" height="${ch}" fill="none" stroke="#000" stroke-width="0.8"/><text x="${x0 + (i + 0.5) * cw}" y="${t0 + (r + 0.5) * ch + 5}" text-anchor="middle" font-size="14">${q}</text>`; });
    });
    s += `<rect x="${x0}" y="${t0}" width="${6 * cw}" height="${4 * ch}" fill="none" stroke="${MODEL}" stroke-width="2.4"/>`;
    fig("fig-cells", tr("Electrons in one slab at 5 cm depth in water as a function of direction and energy, 15 MV, finest grid", "Elektronen in einer Schicht in 5 cm Tiefe in Wasser in Abhängigkeit von Richtung und Energie, 15 MV, feinstes Gitter"),
      [[tr("All cells: the darker, the more electrons", "Alle Zellen: je dunkler, desto mehr Elektronen"), map], [tr("Marked part enlarged: one field is one cell", "Markierter Teil vergrößert: Ein Feld ist eine Zelle"), s]],
      tr("All cells: electrons per solid angle, logarithmic grey scale. Enlarged: number of electrons per 1 million photons.", "Alle Zellen: Elektronen pro Raumwinkel, logarithmische Grauskala. Vergrößert: Zahl der Elektronen pro 1 Million Photonen."), [null, "g1"]);
  }

  // ---- section 1: dose around the lead on the finest grid (curve) and its means in the slabs of the grid chosen ----
  function figSlabs() {
    const f = frame({ x0: 60, y0: 8, w: 824, h: 250, x: { a: 9.2, b: 11.4, step: 0.2, minor: 0.05 }, y: { a: 50, b: 200, step: 25, minor: 5 }, xlab: tr("depth (cm)", "Tiefe (cm)"), ylab: tr("dose (cGy)", "Dosis (cGy)"), back: box(60 + 0.8 / 2.2 * 824, 8, 0.75 / 2.2 * 824, 250, GREY) });
    const part = (l, a, b, z) => l.filter(q => z(q) > a && z(q) < b), cut = [[9.2, 10], [10, 10.75], [10.75, 11.4]], F = D.lead.fine, E = slabs([["water", 10], ["lead", 0.75], ["water", 5]], { min: chosen("primMin"), grow: chosen("primGrow"), max: chosen("primMax") }),
      mean = (u, v, l) => { let s = 0; const n = Math.max(Math.ceil((v - u) / 0.004), 4); for (let i = 0; i < n; i++) { const z = u + (i + 0.5) / n * (v - u); let k = l.findIndex(q => q[0] >= z); if (k < 0) k = l.length - 1; s += k ? l[k - 1][1] + Math.min((z - l[k - 1][0]) / (l[k][0] - l[k - 1][0]), 1) * (l[k][1] - l[k - 1][1]) : l[0][1]; } return s / n; }, i1 = F.findIndex(q => q[0] > 9.2), i2 = F.findIndex(q => q[0] > 11.4), at = (i, z) => [z, F[i - 1][1] + (z - F[i - 1][0]) / (F[i][0] - F[i - 1][0]) * (F[i][1] - F[i - 1][1])], fine = [at(i1, 9.2001), ...F.slice(i1, i2), at(i2, 11.3999)];
    const s = f.s + cut.map(([a, b]) => curve(f, part(fine, a, b, q => q[0]))).join("") + cut.map(([a, b]) => { const l = part(F, a, b, q => q[0]); return stairs(f, E.slice(1).map((v, i) => [Math.max(E[i], 9.2), Math.min(v, 11.4)]).filter(([u, v]) => v > u && (u + v) / 2 > a && (u + v) / 2 < b).map(([u, v]) => [u, v, mean(u, v, l)])); }).join("")
      + words(f.x(10.375), 26, matName("lead"), "#000", "middle") + words(f.x(9.5), 26, matName("water"), "#000", "middle") + legend(884 - 172, 18, [[tr("dose", "Dosis"), "line", "#000"], [tr("mean of each slab", "Mittel je Schicht"), "line", MODEL]], 162);
    const host = $("fig-slabs"); heading(host)(tr(`Dose on the central axis around the lead as a function of depth, and its means in the slabs of the finest grid, ${beam}, 100 MU`, `Dosis auf der Zentralachse in der Umgebung des Bleis in Abhängigkeit von der Tiefe, und ihre Mittelwerte in den Schichten des feinsten Gitters, ${beam}, 100 MU`));
    picture(host).innerHTML = svg(900, 302, s) + small(tr("Each orange step is one slab. The slabs are thinnest at the edges of the lead, where the dose changes fastest.", "Jede orangefarbene Stufe ist eine Schicht. Die Schichten sind an den Rändern des Bleis am dünnsten, wo sich die Dosis am schnellsten ändert."));
  }

  // ---- section 2: spectrum and attenuation, with the 15 photon energies ----
  function figEnergies() {
    const c = BEAMS["15X"].curve, all = c.reduce((s, [e, v], i) => s + v * ((c[i + 1] ?? c[i])[0] - (c[i - 1] ?? c[i])[0]) / 2, 0), n = chosen("energies"), w = n === STANDARD.energies ? BEAMS["15X"].w : otherEnergies(BEAMS["15X"], undefined, n), E = w.map(q => q[0]), end = BEAMS["15X"].E0, mid = i => (i < 0 ? 0.1 : i >= E.length - 1 ? end : Math.min((E[i] + E[i + 1]) / 2, end));
    const f = panel({ x: { a: 0, b: 12, step: 2, minor: 0.5 }, y: { a: 0, b: 0.25, step: 0.05, minor: 0.01 }, xlab: tr("photon energy (MeV)", "Photonenenergie (MeV)"), ylab: tr("share of the photons per MeV", "Anteil der Photonen pro MeV") }), bars = w.map(([e, v], i) => [mid(i - 1), mid(i), v / (mid(i) - mid(i - 1)), e]).filter(q => q[1] > q[0]);
    const left = f.s + bars.map(([a, b, v]) => box(f.x(a), f.y(v), f.x(b) - f.x(a), f.y(0) - f.y(v), MODEL, `fill-opacity="0.12" stroke="${MODEL}" stroke-width="1.7"`)).join("") + curve(f, [...c.map(([e, v]) => [e, v / all]), [end, 0]]) + bars.filter(q => q[3] <= 12).map(([, , v, e]) => dot(f.x(e), f.y(v), 3.2, MODEL)).join("")
      + legend(right - 178, 18, [[tr("spectrum", "Spektrum"), "line", "#000"], [tr("energies of the solver", "Energien des Lösers"), "dot", MODEL]], 168);
    const g = panel({ x: { a: 0.1, b: 20, log: true }, y: { a: 0.01, b: 10, log: true }, xlab: tr("photon energy (MeV)", "Photonenenergie (MeV)"), ylab: "μ/ρ (cm²/g)" }), tot = m => e => comptonXS(m, e) + pairXS(m, e) + xsAt(m, "photo", e);
    const second = g.s + ["lead", "water"].map(m => curve(g, geo(0.1, 20, 200).map(e => [e, tot(m)(e)])) + E.map(e => dot(g.x(e), g.y(tot(m)(e)), 3.6, MODEL)).join("")).join("") + words(g.x(0.34), g.y(0.75), matName("lead")) + words(g.x(0.16), g.y(0.085), matName("water"))
      + legend(right - 178, 18, [[tr("cross sections", "Wirkungsquerschnitte"), "line", "#000"], [tr("energies of the solver", "Energien des Lösers"), "dot", MODEL]], 168);
    fig("fig-energies", tr("Spectrum of the primary photons of the 15 MV beam and mass attenuation coefficient of water and lead as a function of the photon energy, with the energies of the solver", "Spektrum der Primärphotonen des 15-MV-Strahls und Massenschwächungskoeffizient von Wasser und Blei in Abhängigkeit von der Photonenenergie, mit den Energien des Lösers"),
      [[tr("Spectrum", "Spektrum"), left], [tr("Attenuation", "Schwächung"), second]], tr("Spectrum: each bar contains the photons that count as one energy. Attenuation: each of these energies has its own cross sections.", "Spektrum: Jeder Balken enthält die Photonen, die zu einer Energie zählen. Schwächung: Jede dieser Energien hat ihre eigenen Wirkungsquerschnitte."), ["g1", "g2"]);
  }

  // ---- section 3: energies of Compton electrons, start angles of photoelectrons ----
  function figRelease() {
    const E = 6, tm = comptonTmax(E), n = chosen("intervals"), parts = chosen("startAngles"), raw = Array.from({ length: 400 }, (_, i) => (i + 0.5) / 400 * tm), sum = raw.reduce((s, t) => s + kleinNishinaDT(E, t), 0) * tm / 400, mb = t => kleinNishinaDT(E, t) / sum * sigC(E) * 1e27;
    const f = panel({ x: { a: 0, b: 6, step: 1, minor: 0.2 }, y: { a: 0, b: 80, step: 20, minor: 5 }, xlab: tr("kinetic energy T of the electron (MeV)", "kinetische Energie T des Elektrons (MeV)"), ylab: "dσ/dT (mb/MeV)" });
    const left = f.s + curve(f, [...raw.map(t => [t, mb(t)]), [tm, mb(tm * 0.9999)], [tm, 0]]) + stairs(f, spectrum("water", E, "compton", n).map(([t, w]) => [t - tm / n / 2, t + tm / n / 2, w * sigC(E) * 1e27 / (tm / n)])) + legend(P.x0 + 12, 18, [["Klein–Nishina", "line", "#000"], [tr(`${n} intervals`, `${n} Intervalle`), "line", MODEL]], 132);
    const T = 1, g = T / ME + 1, b = Math.sqrt(1 - 1 / (g * g)), s = g * (g - 1) * (g - 2) / 2, p = a => { const c = Math.cos(a * Math.PI / 180); return (1 - c * c) / (1 - b * c) ** 4 * (1 + s * (1 - b * c)) * Math.sin(a * Math.PI / 180); };
    const N = 1800, A = Array.from({ length: N }, (_, i) => (i + 0.5) / N * 180), tot = A.reduce((q, a) => q + p(a), 0) * 180 / N, y = a => 100 * p(a) / tot, limits = []; let part = 0; for (const a of A) { part += p(a) / tot * 180 / N; if (limits.length < parts - 1 && part >= (limits.length + 1) / parts) limits.push(a); }
    const h = panel({ x: { a: 0, b: 120, step: 20, minor: 5 }, y: { a: 0, b: 6, step: 1, minor: 0.2 }, xlab: tr("angle to the photon (°)", "Winkel zum Photon (°)"), ylab: tr("electrons (% per degree)", "Elektronen (% pro Grad)") }), mean = Array.from(startCos("photo", T, parts), c => Math.acos(c) * 180 / Math.PI);
    const second = h.s + limits.map(a => line(h.x(a), h.y(0), h.x(a), h.y(y(a)), 1)).join("") + curve(h, A.filter(a => a < 120).map(a => [a, y(a)])) + mean.map(a => line(h.x(a), h.y(0), h.x(a), h.y(y(a)), 2.1, MODEL) + dot(h.x(a), h.y(y(a)), 3.6, MODEL)).join("") + legend(right - 178, 18, [[tr("distribution (Sauter)", "Verteilung (Sauter)"), "line", "#000"], [tr(`${parts} angle${parts > 1 ? "s" : ""} of the solver`, `${parts} Winkel des Lösers`), "dot", MODEL]], 168);
    fig("fig-release", tr("Energies of the Compton electrons released by 6 MeV photons and start angles of photoelectrons of 1 MeV", "Energien der von 6-MeV-Photonen freigesetzten Compton-Elektronen und Startwinkel von Photoelektronen mit 1 MeV"),
      [[tr("Energy of Compton electrons", "Energie der Compton-Elektronen"), left], [tr("Start angle of photoelectrons", "Startwinkel der Photoelektronen"), second]], tr("Start angle: the thin lines divide the electrons into equal parts; each part starts at its mean angle.", "Startwinkel: Die dünnen Linien teilen die Elektronen in gleiche Teile; jeder Teil startet unter seinem mittleren Winkel."), ["g1", "g2"]);
  }

  // ---- section 4: both propagators lead over every point of the step before (drawing) ----
  function drawProp() {
    const X3 = [70, 225, 380], y = i => 48 + i * 36, sub = (a, n) => `${a}<tspan dy="4" font-size="10">${n}</tspan>`, five = [0, 1, 2, 3, 4], mid = 2;
    const net = w => five.map(a => five.map(b => line(X3[0], y(a), X3[1], y(b), w(a, b))).join("") + line(X3[1], y(a), X3[2], y(mid), w(a, mid))).join("") + [0, 1].map(c => five.map(i => dot(X3[c], y(i), 4)).join("")).join("") + dot(X3[2], y(mid), 5.5);
    const qm = net(() => 0.9) + [0, 1, 2].map(c => words(X3[c], 24, tr("time ", "Zeit ") + sub("t", c), "#000", "middle")).join("") + `<text transform="translate(${X3[0] - 18} ${y(mid)}) rotate(-90)" text-anchor="middle">${tr("positions", "Orte")}</text>` + words(X3[2] + 10, y(mid) + 5, sub("x", 2));
    const so = net((a, b) => Math.max(D.K[a][b] * 0.011, 0.3)) + [4.93, 4.78, 4.64].map((t, c) => words(X3[c], 24, MeV(t), "#000", "middle")).join("") + five.map(i => words(X3[0] - 10, y(i) + 5, deg(D.angles[i]), "#000", "end")).join("") + words(X3[2] + 10, y(mid) + 5, deg(D.angles[mid]));
    $("dr-prop").innerHTML = pics([[tr("Quantum mechanics: from time to time", "Quantenmechanik: von Zeit zu Zeit"), qm, W, 212], [tr("Solver: from energy to energy", "Löser: von Energie zu Energie"), so, W, 212]])
      + small(tr("Each point collects from all points of the step before. Solver: scattering of electrons in water between the first 5 of 32 directions; the width of a line is the probability. Motion and newly released electrons are left out.",
        "Jeder Punkt sammelt von allen Punkten des vorherigen Schritts. Löser: Streuung von Elektronen in Wasser zwischen den ersten 5 von 32 Richtungen; die Breite einer Linie ist die Wahrscheinlichkeit. Bewegung und neu freigesetzte Elektronen sind weggelassen."));
  }

  // ---- section 5: differential cross sections, and what is treated together (grey) or as a jump into classes (orange) ----
  function figStep() {
    const rad = Math.PI / 180, tau = T0 / ME, pbc = T0 * (T0 + 2 * ME) / (T0 + ME), b2 = 1 - 1 / (tau + 1) ** 2, Z = 82, az = ALPHA * Z, eta = 0.25 * (ALPHA * Z ** (1 / 3) / 0.885) ** 2 / (tau * (tau + 2)) * (1.13 + 3.76 * az * az / b2);
    const el = u => Z * (Z + 1) * RE * RE * (ME / pbc) ** 2 * mott(Z, T0, u, -1) / (u + 2 * eta) ** 2 * 1e24, u = a => 1 - Math.cos(a * rad), mean = (a, b) => { let s = 0; const n = 60; for (let i = 0; i < n; i++) s += el(u(a) + (i + 0.5) / n * (u(b) - u(a))); return s / n; };  // barn per steradian and atom
    const nd = chosen("primDirs"), edges = edgesOf(nd), EL = chosen("limit"), nc = chosen("collisions"), nb = chosen("bremsstrahlung"), cut = Math.min(Math.acos(1 - chosen("cut") * gaussLegendre(nd).w[nd - 1] / 2) / rad, 180), say = (x, y, a, b, end) => words(x, y, a, "#000", end) + words(x, y + 16, b, "#000", end), grey = part => box(P.x0, P.y0, P.w * part, P.h, GREY);
    const f = panel({ x: { a: 0.05, b: 180, log: true, fmt: v => fn(v) }, y: { a: 0.01, b: 1e11, log: true, fmt: v => { const n = Math.round(Math.log10(v)); return n % 2 ? "" : sup(n); } }, xlab: tr("angle of deflection (°)", "Ablenkwinkel (°)"), ylab: "dσ/dΩ (b/sr)", back: grey(Math.log(cut / 0.05) / Math.log(3600)) });
    const one = f.s + curve(f, geo(0.05, 179.9, 240).map(a => [a, el(u(a))])) + stairs(f, edges.slice(1).map((b, i) => [Math.max(edges[i], cut), b]).filter(([a, b]) => b > a).map(([a, b]) => [a, b, mean(a, b)])) + say(f.x(0.075), 178, tr("small deflections:", "kleine Ablenkungen:"), tr("treated together", "gemeinsam behandelt")) + say(right - 8, 26, tr("large deflections:", "große Ablenkungen:"), tr("jumps to a new direction", "Sprünge in neue Richtung"), "end");
    const g = panel({ x: { a: 0, b: 90, step: 15, minor: 5 }, y: { a: 0, b: 10, step: 2, minor: 0.5 }, xlab: tr("angle to the beam axis (°)", "Winkel zur Strahlachse (°)"), ylab: tr("electrons (% per degree)", "Elektronen (% pro Grad)") });
    // the matrix of the solver for these directions: electrons that start at the smallest of the standard angles, between the two nearest directions
    const spread = m => {
      const K = expm(rateMatrix(m, T0, nd, -1, chosen("cut")), D.step[m].path / 10, nd), { x } = gaussLegendre(nd), c0 = Math.cos(D.angles[0] * rad); let j = 0; while (j < nd - 2 && x[j + 1] <= c0) j++;
      const v = Math.min(Math.max((c0 - x[j]) / (x[j + 1] - x[j]), 0), 1); return Array.from({ length: nd }, (_, b) => 100 * ((1 - v) * K[j * nd + nd - 1 - b] + v * K[(j + 1) * nd + nd - 1 - b]));
    };
    const all = g.s + ["water", "lead"].map(m => curve(g, D.step[m].exact.filter(q => q[0] <= 90)) + stairs(g, spread(m).map((v, i) => [edges[i], edges[i + 1], v / (edges[i + 1] - edges[i])]).filter(q => q[0] < 90).map(q => [q[0], Math.min(q[1], 90), q[2]]))).join("")
      + words(g.x(14), g.y(6.2), `${matName("water")}, ${fx(D.step.water.path, 2)} mm`) + words(g.x(38), g.y(2.4), `${matName("lead")}, ${fx(D.step.lead.path, 2)} mm`) + legend(right - 178, 18, [[tr("exact distribution", "exakte Verteilung"), "line", "#000"], [tr(`${nd} directions`, `${nd} Richtungen`), "line", MODEL]], 168);
    const col = e => mollerDiff(T0, e) / T0 * 1e24, lim = i => EL * (0.5 / EL) ** (i / nc), avg = (a, b) => { let s = 0; const n = 80; for (let i = 0; i < n; i++) s += col(a + (i + 0.5) / n * (b - a)); return s / n; };  // barn per MeV and electron
    const h = panel({ x: { a: 0.001, b: 0.5, log: true, fmt: v => fn(v) }, y: { a: 0.01, b: 1e5, log: true, fmt: v => sup(Math.round(Math.log10(v))) }, xlab: tr("energy loss W/T", "Energieverlust W/T"), ylab: "dσ/dW (b/MeV)", back: grey(Math.log(EL / 0.001) / Math.log(500)) });
    const loss = h.s + curve(h, geo(0.001, 0.4999, 200).map(e => [e, col(e)])) + stairs(h, Array.from({ length: nc }, (_, i) => [lim(i), lim(i + 1), avg(lim(i), lim(i + 1))])) + say(h.x(0.0013), 210, tr("small losses:", "kleine Verluste:"), tr("continuous", "kontinuierlich")) + say(right - 8, 26, tr("large losses: single", "große Verluste: einzeln"), tr(`events in ${nc} class${nc > 1 ? "es" : ""}`, `in ${nc} Klasse${nc > 1 ? "n" : ""}`), "end");
    const br = e => bremShape("lead", T0, e * T0), n = 400, sum = Array.from({ length: n }, (_, i) => br((i + 0.5) / n)).reduce((a, v) => a + v, 0) / n, lb = i => EL * (1 / EL) ** (i / nb), share = (a, b) => { let s = 0; for (let i = 0; i < 60; i++) s += br(a + (i + 0.5) / 60 * (b - a)) / 60; return s / sum; };
    const q = panel({ x: { a: 0, b: 1, step: 0.2, minor: 0.05 }, y: { a: 0, b: 2.5, step: 0.5, minor: 0.1 }, xlab: tr("photon energy k/T", "Photonenenergie k/T"), ylab: tr("k dσ/dk (relative)", "k dσ/dk (relativ)"), back: grey(EL) });
    const brems = q.s + curve(q, Array.from({ length: 199 }, (_, i) => [(i + 1) / 200, br((i + 1) / 200) / sum])) + stairs(q, Array.from({ length: nb }, (_, i) => [lb(i), lb(i + 1), share(lb(i), lb(i + 1))])) + say(right - 8, 26, tr(`above ${fn(+(100 * EL).toFixed(1))} %: single`, `über ${fn(+(100 * EL).toFixed(1))} %: einzeln`), tr(`events in ${nb} class${nb > 1 ? "es" : ""}`, `in ${nb} Klasse${nb > 1 ? "n" : ""}`), "end");
    fig("fig-step", tr(`Scattering and energy losses of electrons of ${T0} MeV: physics and solver`, `Streuung und Energieverluste von Elektronen mit ${fx(T0, 2)} MeV: Physik und Löser`),
      [[tr("One deflection, in lead", "Eine Ablenkung, in Blei"), one], [tr("All deflections of one energy step", "Alle Ablenkungen eines Energieschritts"), all], [tr("Energy loss in one collision", "Energieverlust in einem Stoß"), loss], [tr("Energy loss by bremsstrahlung, in lead", "Energieverlust durch Bremsstrahlung, in Blei"), brems]],
      tr("Black: physics (Mott, Goudsmit–Saunderson, Møller, Schiff). Orange: the values the solver uses. Grey: small events, too many to follow one by one. Together they turn the electrons slowly from one direction to the next, or take energy away continuously.",
        "Schwarz: Physik (Mott, Goudsmit–Saunderson, Møller, Schiff). Orange: die Werte, die der Löser verwendet. Grau: kleine Ereignisse, zu viele, um sie einzeln zu verfolgen. Gemeinsam drehen sie die Elektronen langsam von einer Richtung in die nächste oder entziehen ihnen kontinuierlich Energie."), ["g1", "g1", "g2", "g2"]);
  }

  // ---- section 6: the field edge with and without the lateral spread of the electrons ----
  function figEdge() {
    const host = $("fig-edge"), F = smooth(D.edge.map(q => q[0]), D.edge.map(q => q[1])); heading(host)(tr("Dose of the primary photons across the field edge, relative to the axis, for a 15 MV photon beam in water at 5 cm depth, field 10 × 10 cm², SSD 100 cm", "Dosis der Primärphotonen quer zum Feldrand, relativ zur Achse, für einen 15-MV-Photonenstrahl in Wasser in 5 cm Tiefe, Feld 10 × 10 cm², SSD 100 cm"));
    const f = frame({ x0: 60, y0: 8, w: 824, h: 210, x: { a: -12, b: 12, step: 4, minor: 1 }, y: { a: 0, b: 1.2, step: 0.2, minor: 0.1 }, xlab: tr("distance from the field edge (mm)", "Abstand vom Feldrand (mm)"), ylab: tr("relative dose", "relative Dosis") });
    picture(host).innerHTML = svg(900, 262, f.s + f.line([[-12, 1], [0, 1], [0, 0], [12, 0]], "#000", `${DASH} style="stroke-width:1.8"`) + f.line(Array.from({ length: 121 }, (_, i) => [i / 5 - 12, F(i / 5 - 12)]), "#000", `style="stroke-width:2.6"`)
      + legend(884 - 272, 18, [[tr("without lateral spread of the electrons", "ohne laterale Aufstreuung"), "dash", "#000"], [tr("with lateral spread", "mit lateraler Aufstreuung"), "line", "#000"]], 262));
  }

  // ---- section 7: angles of the first scattering, and the orders ----
  function figOrders() {
    const kn = (E, a) => { const u = 1 - Math.cos(a * Math.PI / 180), xi = 1 / (1 + E / ME * u); return RE * RE / 2 * xi * xi * (xi + 1 / xi - u * (2 - u)) * 1e27; };  // mb per steradian and electron
    const f = panel({ x: { a: 0, b: 180, step: 30, minor: 10 }, y: { a: 0.1, b: 100, log: true, fmt: v => fn(v) }, xlab: tr("scattering angle (°)", "Streuwinkel (°)"), ylab: "dσ/dΩ (mb/sr)" }), angle = u => Math.acos(Math.max(1 - u, -1)) * 180 / Math.PI;
    const n = chosen("firstAngles"), parts = E => { const e = E / ME, H1 = Math.log(1 + 2 * e) / n, u = i => (Math.exp(i * H1) - 1) / e; return comptonAngles(E, n).map((q, i) => [angle(u(i)), angle(u(i + 1)), q[2] * 1e27 / (2 * Math.PI * (u(i + 1) - u(i)))]); };
    const left = f.s + [1, 6].map(E => curve(f, Array.from({ length: 181 }, (_, i) => [i, kn(E, i)])) + stairs(f, parts(E))).join("") + words(f.x(126), f.y(10.6), "1 MeV") + words(f.x(126), f.y(2.35), "6 MeV") + legend(right - 178, 18, [["Klein–Nishina", "line", "#000"], [tr(`${n} intervals`, `${n} Intervalle`), "line", MODEL]], 168);
    const g = panel({ x: { a: 0, b: 11, step: 1, minor: 1 }, y: { a: 1e-5, b: 1, log: true, fmt: v => (v > 0.5 ? "1" : sup(Math.round(Math.log10(v)))) }, xlab: tr("number of scatterings", "Zahl der Streuungen"), ylab: tr("relative to the first order", "relativ zur ersten Ordnung") });
    const second = g.s + ["6X", "15X"].map(B => g.line(D.orders[B].map((v, i) => [i + 1, v]), "#000", `style="stroke-width:1.4"`) + D.orders[B].map((v, i) => (B === "6X" ? dot : ring)(g.x(i + 1), g.y(v), 4)).join("")).join("") + legend(right - 98, 18, [["6 MV", "dot", "#000"], ["15 MV", "ring", "#000"]], 88);
    fig("fig-orders", tr("Scattered photons: angular distribution of one Compton scattering for photons of 1 and 6 MeV, and energy absorbed from each order of scattering, 10 cm of water, 0.75 cm of lead and 5 cm of water, field 10 × 10 cm²", "Gestreute Photonen: Winkelverteilung einer Compton-Streuung für Photonen mit 1 und 6 MeV und absorbierte Energie jeder Streuordnung, 10 cm Wasser, 0,75 cm Blei und 5 cm Wasser, Feld 10 × 10 cm²"),
      [[tr("One scattering", "Eine Streuung"), left], [tr("Orders of scattering", "Streuordnungen"), second]], tr("One scattering: the solver uses the mean value of each interval. Orders: the calculation ends after 10 orders at 6 MV and 9 at 15 MV.", "Eine Streuung: Der Löser verwendet den Mittelwert jedes Intervalls. Ordnungen: Die Rechnung endet nach 10 Ordnungen bei 6 MV und 9 bei 15 MV."), ["g1", "g2"]);
  }

  // ---- section 11: the calculated set-ups of the graph of D_max (benefit.js) ----
  function figPoints() {
    const host = $("fig-points"), name = q => `D<tspan dy="3" font-size="9">max</tspan><tspan dy="-3">${q}</tspan>`; heading(host)(tr("Set-ups calculated for the graph of the D<sub>max</sub> ratio: lead thickness and water depth in front of the lead, for a 15 MV photon beam, field 10 × 10 cm², SSD 100 cm", "Für die Abbildung zum D<sub>max</sub>-Verhältnis berechnete Anordnungen: Bleidicke und Wassertiefe vor dem Blei, für einen 15-MV-Photonenstrahl, Feld 10 × 10 cm², SSD 100 cm"));
    const f = frame({ x0: 60, y0: 8, w: 824, h: 300, x: { a: 0, b: 40, step: 5, minor: 1 }, y: { a: 0, b: 1, step: 0.2, minor: 0.05 }, xlab: tr("water depth in front of the lead (cm)", "Wassertiefe vor dem Blei (cm)"), ylab: tr("lead thickness (cm)", "Bleidicke (cm)") }), eq = benCurve("15X"); let s = f.s;
    s += f.line(Array.from({ length: 161 }, (_, i) => [i / 4, eq(i / 4)]), "#000", `style="stroke-width:2.6"`);
    BENEFIT.a["15X"].forEach((a, i) => { if (a <= 40) BENEFIT.c["15X"][i][0].forEach((t, q) => { if (t > 0 && t <= 1) s += BENEFIT.c["15X"][i][1][q] > 0 ? dot(f.x(a), f.y(t), 3) : `<circle cx="${f.x(a).toFixed(1)}" cy="${f.y(t).toFixed(1)}" r="2.7" fill="#fff" stroke="#000" stroke-width="1.1"/>`; }); });
    picture(host).innerHTML = svg(900, 352, s + legend(884 - 222, 18, [[tr("ratio 1", "Verhältnis 1"), "line", "#000"], [name(tr(" higher with lead", " mit Blei höher")), "dot", "#000"], [name(tr(" lower with lead", " mit Blei niedriger")), "ring", "#000"]], 212));
  }

  let done = false;
  $("solvelink").addEventListener("click", () => {
    if (done) return;
    done = true;
    for (const draw of [drawWidth, figCells, figSlabs, figEnergies, figRelease, drawProp, figStep, figEdge, figOrders, figPoints]) draw();
    sliders($("fig-slabs"), ["primMin", "primGrow", "primMax"], figSlabs); sliders($("fig-energies"), ["energies"], figEnergies); sliders($("fig-release"), ["intervals", "startAngles"], figRelease);
    sliders($("fig-step"), ["primDirs", "cut", "limit", "collisions", "bremsstrahlung"], figStep); sliders($("fig-orders"), ["firstAngles"], figOrders);
  });
}
