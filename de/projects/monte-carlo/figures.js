// Figures of the chapters. Everything is calculated in the page, except the curves of mc-curves.js.
const HOT = "#ffb21a";
const halves = host => {  // two panels side by side; label(text a, text b) writes their titles
  const d = el("div", { className: "two" }), P = [0, 1].map(() => { const text = el("p", { className: "panelname" }), pic = el("div"); d.append(el("div", {}, text, pic)); return [text, pic]; });
  host.append(d); return [P[0][1], P[1][1], (...q) => q.forEach((v, i) => (P[i][0].innerHTML = v))];
};
const steps10 = (n, more) => { for (let i = 0; i < n; i++) more(); };

// ---- pi from random points ----
figure("fig-pi", (host, title) => {
  title(tr("Estimate of π from random points in a square", "Schätzwert für π aus Zufallspunkten in einem Quadrat"));
  const [left, right, label] = halves(host), rnd = Random(20), W = 440, H = 400, Q = 372, X0 = 52, Y0 = 8; let n, hits, curve;
  label(tr("Random points, blue inside the quarter circle", "Zufallspunkte, blau innerhalb des Viertelkreises"), tr("Estimate as a function of the number of points N", "Schätzwert in Abhängigkeit von der Zahl der Punkte N"));
  const [c, g] = canvas(left, W, H);
  const clear = () => { n = hits = 0; curve = []; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.strokeStyle = "#000"; g.lineWidth = 1.4; g.strokeRect(X0, Y0, Q, Q); g.beginPath(); g.arc(X0, Y0 + Q, Q, -Math.PI / 2, 0); g.stroke(); };
  const add = k => {
    for (let i = 0; i < k; i++) {
      const x = rnd(), y = rnd(), hit = x * x + y * y < 1; n++; if (hit) hits++;
      if (n <= 20000) { g.fillStyle = hit ? COL.photon : COL.electron; const r = n < 500 ? 2.2 : n < 5000 ? 1.4 : 0.9; g.beginPath(); g.arc(X0 + x * Q, Y0 + (1 - y) * Q, r, 0, 7); g.fill(); }
      if (!curve.length || n >= curve.at(-1)[0] * 1.03) curve.push([n, 4 * hits / n]);
    }
    show();
  };
  const show = () => {
    const f = frame({ x0: 56, y0: 8, w: 372, h: 340, x: { a: 1, b: 1e7, log: true }, y: { a: 2.6, b: 3.7, step: 0.2, minor: 0.1 }, xlab: tr("number of points N", "Zahl der Punkte N"), ylab: tr("estimate of π", "Schätzwert für π") }), N = geo(1, 1e7, 100), s = v => 1.642 / Math.sqrt(v), cut = q => q.map(([a, b]) => [a, b > 3.7 || b < 2.6 ? NaN : b]);
    right.innerHTML = svg(440, 400, f.s + f.line([[1, Math.PI], [1e7, Math.PI]], "#000", 'stroke-width="1"') + f.line(cut(N.map(v => [v, Math.PI + s(v)])), COL.grey, DASH) + f.line(cut(N.map(v => [v, Math.PI - s(v)])), COL.grey, DASH) + f.line(cut(curve), COL.electron) +
      legend(212, 18, [[n ? `${tr("estimate", "Schätzwert")}: ${fx(4 * hits / n, n < 1000 ? 2 : 4)}` : tr("estimate", "Schätzwert"), "line", COL.electron], ["π = " + fx(Math.PI, 4), "line", "#000"], [tr("± 1 standard deviation", "± 1 Standardabw."), "dash", COL.grey]], 206) + words(424, 338, `N = ${big(n)}`, "#000", "end"));
  };
  const box = controls(host), l = loop(() => { add(Math.min(Math.max(1, Math.ceil(n * 0.04)), 60000)); if (n > 9.5e6) { l.on = false; b.textContent = tr("run", "Start"); } });
  for (const k of [1, 100, 10000]) button(box, tr(k === 1 ? "1 point" : `${big(k)} points`, k === 1 ? "1 Punkt" : `${big(k)} Punkte`), () => add(k));
  const b = button(box, tr("run", "Start"), () => { if (n > 9e6) clear(); l.on = !l.on; b.textContent = l.on ? tr("pause", "Pause") : tr("run", "Start"); });
  button(box, tr("reset", "zurücksetzen"), () => { clear(); show(); });
  clear(); add(200);
  return on => (l.seen = on);
});

// ---- the same estimate repeated many times: distribution of the results ----
figure("fig-spread", (host, title) => {
  const pic = canvasHost(host), rnd = Random(4), REP = 2000, STEPS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000]; let N = 100;
  const draw = () => {
    title(tr(`Distribution of the results of 2000 calculations of π, each with N = ${big(N)} new random points`, `Verteilung der Ergebnisse von 2000 Berechnungen von π mit jeweils N = ${big(N)} neuen Zufallspunkten`));
    const w = Math.max(0.04, 4 / N), a0 = w * (Math.floor(2 / w) - 0.5), b0 = 4.2, bins = new Float64Array(Math.ceil((b0 - a0) / w)); let s = 0, q = 0;  // the results are multiples of 4/N: the bins are centred on them
    for (let r = 0; r < REP; r++) { let h = 0; for (let i = 0; i < N; i++) { const x = rnd(), y = rnd(); if (x * x + y * y < 1) h++; } const v = 4 * h / N; s += v; q += v * v; const k = Math.floor((v - a0) / w + 1e-9); if (k >= 0 && k < bins.length) bins[k]++; }
    const sd = Math.sqrt(q / REP - (s / REP) ** 2), sig = 1.642 / Math.sqrt(N), gauss = v => w * REP * Math.exp(-((v - Math.PI) ** 2) / (2 * sig * sig)) / Math.sqrt(2 * Math.PI) / sig, top = nice(Math.max(...bins, gauss(Math.PI)) * 1.05), st = [10, 20, 50, 100, 200, 500].find(v => top / v <= 6);
    const f = frame({ x0: 62, y0: 10, w: 820, h: 250, x: { a: 2, b: b0, step: 0.2, minor: 0.1 }, y: { a: 0, b: top, step: st, minor: st / 2 }, xlab: tr("result of one calculation", "Ergebnis einer Rechnung"), ylab: tr("calculations per bin", "Rechnungen pro Klasse") });
    let bars = ""; bins.forEach((v, i) => { const l = Math.max(a0 + i * w, 2), r = Math.min(a0 + (i + 1) * w, b0); if (v) bars += `<rect x="${f.x(l) + 0.5}" y="${f.y(v)}" width="${f.x(r) - f.x(l) - 1}" height="${f.y(0) - f.y(v)}" fill="${COL.photon}" fill-opacity="0.55"/>`; });
    pic.innerHTML = svg(900, 304, bars + f.s + f.line(Array.from({ length: 441 }, (_, i) => 2 + i * (b0 - 2) / 440).map(v => [v, gauss(v)]), COL.electron) + legend(620, 20, [[`${tr("2000 calculations", "2000 Rechnungen")}, σ = ${fx(sd, 3)}`, "area", `fill="${COL.photon}" fill-opacity="0.55"`], [`${tr("normal distribution", "Normalverteilung")}, σ = ${fx(sig, 3)}`, "line", COL.electron]], 252));
  };
  const box = controls(host); slider(box, { min: 0, max: 9, value: 3, step: 1, label: tr("points per calculation", "Punkte pro Rechnung"), show: v => "N = " + big(STEPS[v]) }, v => { N = STEPS[v]; draw(); });
  draw();
});

// ---- error against the number of points: regular grid and random points, by dimension ----
figure("fig-dim", (host, title) => {
  const pic = canvasHost(host); let d = 6;  // f = prod (pi/2) sin(pi x_i), integral 1: midpoint rule (pi/2n) / sin(pi/2n) per dimension, <f^2> = (pi^2/8)^d
  const draw = () => {
    title(tr(`Relative error of an integral in ${d} ${d > 1 ? "dimensions" : "dimension"}, calculated on a regular grid and with random points, as a function of the number of points N`, `Relativer Fehler eines Integrals in ${d} ${d > 1 ? "Dimensionen" : "Dimension"}, berechnet auf einem regelmäßigen Gitter und mit Zufallspunkten, in Abhängigkeit von der Zahl der Stützstellen N`));
    const f = frame({ x0: 62, y0: 10, w: 820, h: 290, x: { a: 1, b: 1e8, log: true }, y: { a: 1e-5, b: 10, log: true }, xlab: tr("number of points N", "Zahl der Stützstellen N"), ylab: tr("relative error", "relativer Fehler") });
    const pts = []; for (let n = 1; n ** d <= 1e8; n = n < 12 ? n + 1 : Math.ceil(n * 1.2)) { const m = Math.PI / (2 * n); pts.push([n ** d, (m / Math.sin(m)) ** d - 1]); }
    const s = Math.sqrt((Math.PI ** 2 / 8) ** d - 1), ok = q => q.map(([a, b]) => [a, b > 10 || b < 1e-5 ? NaN : b]);
    pic.innerHTML = svg(900, 344, f.s + f.line(ok(geo(1, 1e8, 60).map(n => [n, s / Math.sqrt(n)])), COL.electron) + f.line(ok(pts), COL.photon) + pts.filter(p => p[1] <= 10 && p[1] >= 1e-5).map(([a, b]) => `<circle cx="${f.x(a)}" cy="${f.y(b)}" r="3.2" fill="${COL.photon}"/>`).join("") +
      legend(620, 20, [[tr("regular grid", "regelmäßiges Gitter") + ` ∝ N<tspan dy="-4" font-size="9">−${{ 1: "2", 2: "1", 3: "2/3", 4: "1/2", 6: "1/3", 12: "1/6" }[d]}</tspan>`, "line", COL.photon], [tr("random points", "Zufallspunkte") + ` ∝ N<tspan dy="-4" font-size="9">−1/2</tspan>`, "line", COL.electron]], 250));
  };
  const box = controls(host); box.append(tr("dimensions:", "Dimensionen:")); choice(box, "dim", [1, 2, 3, 4, 6, 12].map(v => [v, v]), d, v => { d = v; draw(); });
  draw();
});

// ---- RANDU: triples of successive numbers in the unit cube ----
figure("fig-randu", (host, title) => {
  title(tr("6000 triples of successive random numbers as points in a cube, for two generators", "6000 Tripel aufeinanderfolgender Zufallszahlen als Punkte in einem Würfel, für zwei Generatoren"));
  const [a, b, label] = halves(host), N = 6000, W = 440, H = 316; let phi = 0;
  const sets = [(() => { let x = 1; const r = () => (x = (x * 65539) % 2147483648) / 2147483648; return r; })(), Random(3)].map(r => Float64Array.from({ length: 3 * N }, () => r() - 0.5));
  const pics = [a, b].map(h => canvas(h, W, H)[1]);
  label("RANDU", "xoshiro128**");
  const draw = () => {
    const f = phi * Math.PI / 180, cx = -Math.sin(f), cy = Math.cos(f), t = 0;
    pics.forEach((g, k) => {
      const P = sets[k], S = 250, X = (x, y) => W / 2 + S * (x * cx + y * cy), Y = z => 170 - S * z;
      g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.strokeStyle = "#999"; g.lineWidth = 1; g.beginPath();
      const q = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]; q.forEach(([x, y], i) => { const [u, v] = q[(i + 1) % 4]; for (const z of [-0.5, 0.5]) { g.moveTo(X(x, y), Y(z)); g.lineTo(X(u, v), Y(z)); } g.moveTo(X(x, y), Y(-0.5)); g.lineTo(X(x, y), Y(0.5)); }); g.stroke();
      g.fillStyle = "#000"; for (let i = 0; i < 3 * N; i += 3) g.fillRect(X(P[i], P[i + 1]) - 0.7, Y(P[i + 2]) - 0.7, 1.5, 1.5);
    });
  };
  const box = controls(host), end = 56.31, l = loop(dt => { phi += dt * 9; if (phi >= end) { phi = end; l.on = false; p.textContent = tr("rotate", "drehen"); } r.set(phi); draw(); });
  const p = button(box, tr("rotate", "drehen"), () => { if (!l.on && phi >= end - 0.01) phi = 0; l.on = !l.on; p.textContent = l.on ? tr("pause", "Pause") : tr("rotate", "drehen"); });
  const r = slider(box, { min: 0, max: 180, value: phi, label: tr("viewing direction", "Blickrichtung"), show: v => fx(v, 0) + "°" }, v => { l.on = false; phi = v; draw(); });
  draw(); if (calm()) { phi = end; r.set(phi); draw(); } else { l.on = true; p.textContent = tr("pause", "Pause"); }
  return on => (l.seen = on);
});

// ---- inverse transform: free path ----
const muOf = (m, E) => { const M = TAB.mat[m], q = Math.min(Math.max((Math.log(E) - TAB.L0) / TAB.h, 0), MCD.N - 1e-6), i = q | 0, g = t => t[2 * i] + (q - i) * t[2 * i + 1]; return [g(M.C), g(M.P), g(M.F)]; };
figure("fig-inverse", (host, title) => {
  const pic = canvasHost(host), rnd = Random(9), B = 40, cases = { w1: ["water", 1], w6: ["water", 6], l6: ["lead", 6] }; let key = "w6", mu, L, st, n, bins, last, t = 1;
  const clear = () => { const c = cases[key]; mu = muOf(...c).reduce((x, y) => x + y); L = nice(4 / mu); st = [0.2, 0.5, 1, 2, 5, 10, 20, 50].find(v => L / v <= 8); n = 0; bins = new Float64Array(B); last = null; };
  const add = k => { for (let i = 0; i < k; i++) { const xi = rnd(), s = -Math.log(xi) / mu; if (k < 100 || (xi > 0.3 && xi < 0.6)) last = [xi, s]; n++; const j = Math.floor(s / L * B); if (j < B) bins[j]++; } t = 0; };
  const draw = () => {
    title(tr(`Free path of ${cases[key][1]} MeV photons in ${matName(cases[key][0])}, sampled with the inverse transform`, `Freie Weglänge von Photonen mit ${cases[key][1]} MeV in ${matName(cases[key][0])}, gezogen mit der Inversionsmethode`));
    const x = { a: 0, b: L, step: st }, f = frame({ x0: 62, y0: 28, w: 820, h: 190, x: { ...x, none: true }, y: { a: 0, b: 1, step: 0.2, minor: 0.1 }, ylab: "ξ" }), S = Array.from({ length: 201 }, (_, i) => i * L / 200);
    let s = words(472, 16, tr("Free path s calculated from a random number ξ", "Aus einer Zufallszahl ξ berechnete freie Weglänge s"), "#000", "middle") + words(472, 246, tr("Frequency of the sampled free paths", "Häufigkeit der gezogenen freien Weglängen"), "#000", "middle") + f.s + f.line(S.map(v => [v, Math.exp(-mu * v)]), "#000");
    const pt = 1.25 * mu, ps = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5].find(v => pt / v <= 5), h = frame({ x0: 62, y0: 258, w: 820, h: 130, x, y: { a: 0, b: pt, step: ps }, xlab: tr("free path s (cm)", "freie Weglänge s (cm)"), ylab: tr("frequency (cm⁻¹)", "Häufigkeit (cm⁻¹)") });
    const norm = n ? n * L / B : 1; bins.forEach((v, i) => { if (v) s += `<rect x="${h.x(i * L / B) + 0.5}" y="${h.y(Math.min(v / norm, pt))}" width="${820 / B - 1}" height="${h.y(0) - h.y(Math.min(v / norm, pt))}" fill="${COL.photon}" fill-opacity="0.55"/>`; });
    s += h.s + h.line(S.map(v => [v, mu * Math.exp(-mu * v)]), COL.electron);
    if (last && last[1] < L) {
      const X = f.x(last[1]), Y = f.y(last[0]), a = Math.min(t / 0.45, 1), b = Math.min(Math.max((t - 0.45) / 0.55, 0), 1), y2 = h.y(0);
      s += `<path d="M62 ${Y}H${62 + a * (X - 62)}${b ? `M${X} ${Y}V${Y + b * (y2 - Y)}` : ""}" stroke="${COL.electron}" stroke-width="1.8" fill="none"/><circle cx="${a < 1 ? 62 + a * (X - 62) : X}" cy="${b ? Y + b * (y2 - Y) : Y}" r="4.5" fill="${COL.electron}"/>`;
    }
    s += legend(636, 38, [["ξ = e<tspan dy='-4' font-size='9'>−μs</tspan><tspan dy='4'>, 1/μ = " + fx(1 / mu, 1) + " cm</tspan>", "line", "#000"], [last ? `ξ = ${fx(last[0], 3)}, s = ${fx(last[1], 1)} cm` : "ξ", "line", COL.electron]], 236) + legend(636, 268, [[`${big(n)} ${n === 1 ? tr("free path", "freie Weglänge") : tr("free paths", "freie Weglängen")}`, "area", `fill="${COL.photon}" fill-opacity="0.55"`], ["μ e<tspan dy='-4' font-size='9'>−μs</tspan>", "line", COL.electron]], 236);
    pic.innerHTML = svg(900, 432, s);
  };
  const box = controls(host), l = loop(dt => { if (l.fast) { add(Math.max(1, Math.ceil(n * 0.05))); t = 1; if (n > 2e5) { l.on = false; l.fast = false; b.textContent = tr("run", "Start"); } } else { t += dt * 1.1; if (t >= 1) { t = 1; l.on = false; } } draw(); });
  button(box, tr("1 photon", "1 Photon"), () => { add(1); l.fast = false; b.textContent = tr("run", "Start"); if (calm()) { t = 1; draw(); } else l.on = true; });
  button(box, tr("1000 photons", "1000 Photonen"), () => { add(1000); t = 1; draw(); });
  const b = button(box, tr("run", "Start"), () => { l.fast = !(l.on && l.fast); if (n > 1.9e5) clear(); l.on = l.fast; b.textContent = l.on ? tr("pause", "Pause") : tr("run", "Start"); });
  choice(box, "inv", [["w1", tr("water, 1 MeV", "Wasser, 1 MeV")], ["w6", tr("water, 6 MeV", "Wasser, 6 MeV")], ["l6", tr("lead, 6 MeV", "Blei, 6 MeV")]], key, v => { key = v; first(); });
  const first = () => { clear(); add(1000); t = 1; draw(); };
  first();
  return on => (l.seen = on);
});

// ---- rejection: scattering angle after Klein-Nishina ----
figure("fig-reject", (host, title) => {
  const [left, right, label] = halves(host), rnd = Random(12), B = 36; let E = 0.5, n, ok, P, bins, tot;
  const kn = c => { const k = E / MEC, x = 1 / (1 + k * (1 - c)); return x * x * (x + 1 / x - 1 + c * c) / 2; };  // relative to the value at 0 degrees, the maximum
  const clear = () => { n = ok = 0; P = []; bins = new Float64Array(B); tot = 0; for (let i = 0; i < 400; i++) tot += kn(-1 + (i + 0.5) / 200) / 400 * 2; };
  const add = k => { for (let i = 0; i < k; i++) { const c = 2 * rnd() - 1, y = rnd(), a = y < kn(c); n++; if (a) { ok++; bins[Math.min(Math.floor((c + 1) / 2 * B), B - 1)]++; } if (P.length < 3000) P.push([c, y, a]); } draw(); };
  const draw = () => {
    const en = E < 1 ? `${1000 * E} keV` : `${E} MeV`; title(tr(`Scattering angle of ${en} photons in Compton scattering, sampled from the Klein–Nishina cross section by rejection`, `Streuwinkel von Photonen mit ${en} bei der Compton-Streuung, aus dem Klein-Nishina-Wirkungsquerschnitt mit der Verwerfungsmethode gezogen`)); label(tr(`${big(n)} random ${n === 1 ? "point" : "points"}`, `${big(n)} ${n === 1 ? "Zufallspunkt" : "Zufallspunkte"}`), tr("Distribution of the accepted angles", "Verteilung der angenommenen Winkel"));
    const ax = { a: -1, b: 1, step: 0.5, minor: 0.1 }, C = Array.from({ length: 201 }, (_, i) => -1 + i / 100), xlab = tr("cos θ of the photon", "cos θ des Photons"), y = { a: 0, b: 1, step: 0.2, minor: 0.1 };
    const f = frame({ x0: 56, y0: 10, w: 372, h: 280, x: ax, y, xlab, ylab: "dσ/dΩ (" + tr("max.", "Max.") + " = 1)" });
    left.innerHTML = svg(440, 334, f.s + P.map(([c, q, a]) => `<circle cx="${f.x(c).toFixed(1)}" cy="${f.y(q).toFixed(1)}" r="${n < 400 ? 2.2 : 1.5}" fill="${a ? COL.photon : "#c9c9c9"}"/>`).join("") + f.line(C.map(c => [c, kn(c)]), "#000") + legend(66, 20, [["Klein–Nishina", "line", "#000"], [`${tr("accepted", "angenommen")}: ${n ? fx(100 * ok / n, 0) : 0} %`, "dot", COL.photon], [tr("rejected", "verworfen"), "dot", "#c9c9c9"]], 152));
    const h = frame({ x0: 56, y0: 10, w: 372, h: 280, x: ax, y, xlab, ylab: tr("frequency", "Häufigkeit") }), k = ok ? tot / (ok * 2 / B) : 0;
    right.innerHTML = svg(440, 334, Array.from(bins, (v, i) => (v ? `<rect x="${h.x(-1 + 2 * i / B) + 0.5}" y="${h.y(Math.min(v * k, 1))}" width="${372 / B - 1}" height="${h.y(0) - h.y(Math.min(v * k, 1))}" fill="${COL.photon}" fill-opacity="0.55"/>` : "")).join("") + h.s + h.line(C.map(c => [c, kn(c)]), "#000") + legend(66, 20, [[`${big(ok)} ${tr("angles", "Winkel")}`, "area", `fill="${COL.photon}" fill-opacity="0.55"`], ["Klein–Nishina", "line", "#000"]], 152));
  };
  const box = controls(host); for (const k of [1, 100, 10000]) button(box, tr(k === 1 ? "1 point" : `${big(k)} points`, k === 1 ? "1 Punkt" : `${big(k)} Punkte`), () => add(k));
  button(box, tr("reset", "zurücksetzen"), () => { clear(); draw(); });
  choice(box, "rej", [[0.05, "50 keV"], [0.5, "500 keV"], [6, "6 MeV"]], E, v => { E = v; clear(); add(500); });
  clear(); add(500);
});

// ---- one photon history step by step, with its random numbers ----
figure("fig-history", (host, title) => {
  const top = el("div", { className: "algo" }), code = el("ol"), pic = el("div"), tab = el("table", { className: "small ledger" }); top.append(code, pic); host.append(top, controls(host), el("div", { className: "wide" }, tab));
  const LINES = [tr("Start: energy, position and direction", "Start: Energie, Ort und Richtung"), tr("Free path to the next interaction", "Freie Weglänge bis zur nächsten Wechselwirkung"), tr("If the photon is outside the phantom, the history ends", "Liegt das Photon außerhalb des Phantoms, endet die Historie"), tr("Type of interaction", "Art der Wechselwirkung"), tr("Scattering angle, new energy", "Streuwinkel, neue Energie"), tr("Azimuth, new direction", "Azimut, neue Richtung"), tr("Follow the released electrons", "Freigesetzte Elektronen verfolgen"), tr("If the energy is below the cut-off, absorb the photon; otherwise back to step 2", "Liegt die Energie unter der Abschneideenergie, das Photon absorbieren; sonst zurück zu Schritt 2")];
  code.append(...LINES.map(t => el("li", { textContent: t })));
  const WIDE = 300 / 390 / 2;  // half width of the phantom relative to its depth
  let m = "water", E0 = 10, seed = 17, s, rnd; const size = () => ({ water: 30, lead: 4 }[m]);
  const start = () => { rnd = Random(seed); s = { E: E0, p: [0, 0, 0], d: [0, 0, 1], at: 0, way: [[0, 0, 0]], energy: [E0], marks: [], el: [], rows: [], done: "", next: 1 }; };
  // a row: number of the interaction, quantity, random number, result
  const row = (what, xi, t, n = s.marks.length + 1) => { s.rows.push([n, what, xi === null ? "" : fx(xi, 4), t]); };
  const NAME = { c: tr("Compton scattering", "Compton-Streuung"), p: tr("pair production", "Paarbildung"), f: tr("photoelectric effect", "Photoeffekt") }, MeV = v => (v < 0.1 ? `${fx(1000 * v, 0)} keV` : `${fx(v, v < 10 ? 2 : 0)} MeV`), END = tr("end", "Ende");
  const turned = (d, ct, phi) => { const [a, b, c] = d, st = Math.sqrt(Math.max(1 - ct * ct, 0)), r = Math.hypot(a, b), x = Math.cos(phi), y = Math.sin(phi); return r < 1e-9 ? [st * x, st * y, c * ct] : [a * ct + st * (a * c * x - b * y) / r, b * ct + st * (b * c * x + a * y) / r, c * ct - r * st * x]; };
  const release = (T, d, pos) => { const rec = [], t = Transport({ layers: [[m, size()]], half: size() * WIDE }, { ecut: 0.05, pcut: 25, trace: (...a) => { if (a[0] === "electron" || a[0] === "positron") rec.push(a); } }, rnd, () => {}); t.history(pos, T, s.p[0], s.p[1], Math.min(Math.max(s.p[2], 1e-6), size() - 1e-6), ...d); s.el.push([pos, rec]); };
  const step = () => {
    if (s.done) return;
    const [c, p, f] = muOf(m, s.E), mu = c + p + f, L = size();
    if (s.next === 1) {
      const xi = rnd(), l = -Math.log(xi) / mu; row(tr("free path", "freie Weglänge"), xi, `<b>s = ${fx(l, 1)} cm</b> = −ln ξ / μ, ${tr("mean value", "Mittelwert")} 1/μ = ${fx(1 / mu, 1)} cm`); s.p = s.p.map((v, i) => v + l * s.d[i]); s.at = 1; s.next = 2;
      const [x, y, z] = s.p; s.out = z < 0 || z > L || Math.abs(x) > L * WIDE || Math.abs(y) > L * WIDE; s.way.push([...s.p]); s.energy.push(s.E);
    } else if (s.next === 2) { s.at = 2; if (s.out) { s.rows.at(-1)[0] = ""; row(END, null, tr("The photon leaves the phantom with ", "Das Photon verlässt das Phantom mit ") + MeV(s.E) + ".", ""); s.done = "out"; } else s.next = 3; }
    else if (s.next === 3) {
      const xi = rnd(), P = [c / mu, (c + p) / mu]; s.kind = xi < P[0] ? "c" : xi < P[1] ? "p" : "f"; s.at = 3; s.next = s.kind === "c" ? 4 : 6;
const range = [["c", 0, P[0]], ["p", P[0], P[1]], ["f", P[1], 1]].filter(([, a, z]) => z - a > 5e-4).map(([q, a, z]) => `${NAME[q]} ${fx(a, a ? 3 : 0)}–${fx(z, z < 0.9995 ? 3 : 0)}`);
      row(tr("interaction", "Wechselwirkung"), xi, `<b>${NAME[s.kind]}</b>; ${tr("ranges of ξ", "Bereiche von ξ")}: ${range.join(", ")}`); s.marks.push([...s.p, s.kind === "c" ? "Compton" : NAME[s.kind]]);
    } else if (s.next === 4) {  // angle from the cumulated Klein-Nishina distribution
      const k = s.E / MEC, N = 2000, w = i => { const u = 2 * (i + 0.5) / N, x = 1 / (1 + k * u); return x * x * (x + 1 / x - u * (2 - u)); }; let sum = 0; for (let i = 0; i < N; i++) sum += w(i); const xi = rnd(); let q = 0, i = 0; while (i < N - 1 && (q += w(i)) < xi * sum) i++;
      const u = 2 * (i + 0.5) / N; s.ct = 1 - u; s.E2 = s.E / (1 + k * u); s.at = 4; s.next = 5; const th = fx(Math.acos(s.ct) * 180 / Math.PI, 0) + "°"; s.marks.at(-1)[3] += ", " + th;
      row(tr("scattering angle", "Streuwinkel"), xi, `<b>θ = ${th}</b>; ${tr("the photon keeps", "das Photon behält")} ${MeV(s.E2)}, ${tr("the electron receives", "das Elektron erhält")} ${MeV(s.E - s.E2)}`, s.marks.length);
    } else if (s.next === 5) { const xi = rnd(); s.phi = 2 * Math.PI * xi; s.old = s.d; s.d = turned(s.d, s.ct, s.phi); s.at = 5; s.next = 6; row(tr("azimuth", "Azimut"), xi, `<b>φ = ${fx(360 * xi, 0)}°</b> = 360° · ξ, ${tr("rotation around the old direction", "Drehung um die alte Richtung")}`, s.marks.length); }
    else if (s.next === 6) {
      s.at = 6; s.next = 7;
      if (s.kind === "c") { const T = s.E - s.E2, ce = T > 1e-6 ? (s.E - s.E2 * s.ct) / Math.sqrt(T * (T + 2 * MEC)) : 0; release(T, turned(s.old, Math.min(ce, 1), s.phi + Math.PI), -1); s.E = s.E2; }
      else if (s.kind === "p") { const T = s.E - 2 * MEC, x = rnd(); release(x * T, s.d, 1); release(T - x * T, s.d, -1); row(END, null, tr("The photon disappears. Electron and positron share ", "Das Photon verschwindet. Elektron und Positron teilen sich ") + MeV(T) + ".", ""); s.done = "pair"; }
      else { release(s.E, s.d, -1); row(END, null, tr("The photon is absorbed. The electron receives its energy.", "Das Photon wird absorbiert. Das Elektron erhält seine Energie."), ""); s.done = "photo"; }
    } else { s.at = 7; if (s.E < 0.05) { row(END, null, tr("The photon is below 50 keV and is absorbed.", "Das Photon liegt unter 50 keV und wird absorbiert."), ""); s.done = "cut"; } else s.next = 1; }
    return true;
  };
  const draw = () => {
    title(tr(`History of one ${MeV(E0)} photon and the electrons it releases, in ${size()} cm ${matName(m)}`, `Historie eines Photons mit ${MeV(E0)} und der von ihm freigesetzten Elektronen, in ${size()} cm ${matName(m)}`));
    [...code.children].forEach((l, i) => l.classList.toggle("at", i === s.at));
    const L = size(), W = 480, H = 330, k = 390 / L, Y = x => 14 + 150 + x * k; let g = `<rect x="60" y="14" width="390" height="300" fill="${paint(tint(m))}" stroke="#000" stroke-width="1.4"/>`;
    g = `<clipPath id="hc"><rect x="20" y="4" width="460" height="322"/></clipPath>` + g; const Xs = z => 60 + z * k;
    let t = "M" + s.way.map(([x, , z]) => `${Xs(z).toFixed(1)} ${Y(x).toFixed(1)}`).join("L"); g += `<g clip-path="url(#hc)"><path d="M20 ${Y(0)}H60" stroke="#000" stroke-width="1.4"/><path d="${t}" fill="none" stroke="#000" stroke-width="1.4"/>`;
    for (const [pos, rec] of s.el) g += `<path d="${rec.map(r => `M${Xs(r[5]).toFixed(1)} ${Y(r[3]).toFixed(1)}L${Xs(r[8]).toFixed(1)} ${Y(r[6]).toFixed(1)}`).join("")}" stroke="${pos > 0 ? COL.positron : COL.electron}" stroke-width="2.2" stroke-linecap="round"/>`;
    // numbered interactions; labels only where they fit: type at the interaction, energy at the middle of a flight
    const used = [[59, 14, 2, 300], ...s.marks.map(([x, , z]) => [Xs(z) - 9, Y(x) - 9, 18, 18])], way = s.way.map(([x, , z]) => [Xs(z), Y(x)]), free = q => q[0] > 22 && q[0] + q[2] < 478 && q[1] > 6 && q[1] + q[3] < 312 && used.every(u => q[0] > u[0] + u[2] || u[0] > q[0] + q[2] || q[1] > u[1] + u[3] || u[1] > q[1] + q[3]);
    const label = (x, y, t, col, off) => { const w = 6.7 * t.length + 4; for (const [a, c] of [[off, -20], [off, 7], [-w - off, -20], [-w - off, 7], [-w / 2, -20], [-w / 2, 7], [-w / 2, -30], [-w / 2, 16]]) { const q = [x + a, y + c, w, 15]; if (free(q)) { used.push(q); return words(q[0] + 2, q[1] + 12, t, col); } } return ""; };
    way.slice(1).forEach(([x, y], i) => { const [x0, y0] = way[i], n = Math.ceil(Math.min(Math.hypot(x - x0, y - y0), 900) / 8); for (let q = 1; q < n; q++) used.push([x0 + q / n * (x - x0) - 1, y0 + q / n * (y - y0) - 1, 2, 2]); });
    let names = "";
    s.marks.forEach(([x, , z, t]) => (names += label(Xs(z), Y(x), t, "#000", 10)));
    s.way.slice(1).forEach(([x, , z], i) => { const [x0, , z0] = s.way[i], edge = i === s.way.length - 2 && s.out, X0 = Xs(z0), Y0 = Y(x0); let X1 = Xs(z), Y1 = Y(x); if (edge) { const f = Math.min(1, ...[[X0, X1, 20, 480], [Y0, Y1, 4, 326]].map(([a, c, lo, hi]) => (c > hi ? (hi - a) / (c - a) : c < lo ? (lo - a) / (c - a) : 1))); X1 = X0 + f * (X1 - X0); Y1 = Y0 + f * (Y1 - Y0); } if (Math.hypot(X1 - X0, Y1 - Y0) > 60) names += label((X0 + X1) / 2, (Y0 + Y1) / 2, MeV(s.energy[i + 1]), "#555", 4); });
    s.marks.forEach(([x, , z], i) => { g += `<circle cx="${Xs(z)}" cy="${Y(x)}" r="8" fill="#fff" stroke="#000" stroke-width="1.4"/>`; names += words(Xs(z), Y(x) + 4, i + 1, "#000", "middle"); });
    if (s.at >= 5 && s.kind === "c" && !s.done && s.next !== 2) { const [x, , z] = s.p; g += `<path d="M${Xs(z)} ${Y(x)}l${30 * s.d[2]} ${30 * s.d[0]}" stroke="#000" stroke-width="1.4" stroke-dasharray="3 3"/>`; }
    g += `</g><path d="M60 324h${10 * (m === "lead" ? 0.1 : 1) * k}" stroke="#000" stroke-width="2"/>`;
    pic.innerHTML = svg(W, H + 14, g + words(66 + 10 * (m === "lead" ? 0.1 : 1) * k, 328, m === "lead" ? "1 cm" : "10 cm") + names);
    const last = s.rows.slice(-9); tab.innerHTML = `<tr><th>${tr("point", "Punkt")}</th><th>${tr("quantity", "Größe")}</th><th>${tr("random number", "Zufallszahl")} ξ</th><th>${tr("result", "Ergebnis")}</th></tr>` + (s.rows.length > 9 ? `<tr><td colspan="4">… ${tr("earlier steps", "frühere Schritte")}</td></tr>` : "") + last.map((q, i) => `<tr${i && last[i - 1][0] === q[0] ? "" : ' class="new"'}>${q.map((t, c) => `<td>${c || !i || last[i - 1][0] !== q[0] ? t : ""}</td>`).join("")}</tr>`).join("");
    all.disabled = !!s.done; go.textContent = s.done ? tr("step by step", "Schritt für Schritt") : tr("next step", "nächster Schritt");
  };
  const box = controls(host), go = button(box, tr("next step", "nächster Schritt"), () => { if (s.done) start(); step(); draw(); }), all = button(box, tr("whole history", "ganze Historie"), () => { for (let i = 0; i < 400 && !s.done; i++) step(); draw(); });
  button(box, tr("new photon", "neues Photon"), () => { seed++; start(); draw(); });
  choice(box, "hE", [[0.5, "0.5 MeV"], [2, "2 MeV"], [10, "10 MeV"]].map(([v, t]) => [v, DE ? t.replace(".", ",") : t]), E0, v => { E0 = v; start(); draw(); }); choice(box, "hm", [["water", matName("water")], ["lead", matName("lead")]], m, v => { m = v; start(); draw(); });
  start(); for (let i = 0; i < 400 && !s.done; i++) step(); draw();
});

// ---- condensed history: tracks of the same electrons in steps of different length ----
figure("fig-condensed", (host, title) => {
  const [left, right, label] = halves(host), T0 = 5, D = MCC.step; let mode = "single", f = 0.2, seed = 1, ev = 0, what = "z";
  const R = 2.55, x = { a: -0.5, b: 3, step: 0.5, minor: 0.1 }, y = { a: -1.6, b: 1.6, step: 0.5, minor: 0.1 };
  const draw = () => {
    const how = mode === "single" ? tr("simulated collision by collision", "Stoß für Stoß simuliert") : tr(`simulated in steps of ${fx(100 * f, 0)} % energy loss`, `simuliert in Schritten von ${fx(100 * f, 0)} % Energieverlust`), size = what === "z" ? tr("Mean depth", "Mittlere Tiefe") : tr("Lateral displacement", "Laterale Versetzung");
    title(tr("Electrons of 5 MeV in water, followed until they stop, for different step algorithms", "Elektronen mit 5 MeV in Wasser, bis zum Ende ihrer Bahn verfolgt, für verschiedene Schrittalgorithmen")); label(tr(`Tracks of 12 electrons, ${how}`, `Bahnen von 12 Elektronen, ${how}`), tr(`${size} at the end of the track as a function of the energy loss per step`, `${size} am Ende der Bahn in Abhängigkeit vom Energieverlust pro Schritt`));
    const rnd = Random(seed), F = frame({ x0: 52, y0: 10, w: 378, h: 346, x, y, xlab: tr("depth (cm)", "Tiefe (cm)"), ylab: tr("lateral (cm)", "lateral (cm)") }); let g = "", n = 0;
    for (let i = 0; i < 12; i++) { const e = electronToy("water", T0, rnd, { mode, f, sparse: 150 }); n += e.n; g += `<path d="M${e.way.map(p => `${F.x(p[1]).toFixed(1)} ${F.y(p[2]).toFixed(1)}`).join("L")}" fill="none" stroke="${COL.electron}" stroke-width="1.3" stroke-linejoin="round"/>`; if (mode !== "single") g += e.way.slice(1, -1).map(p => `<circle cx="${F.x(p[1]).toFixed(1)}" cy="${F.y(p[2]).toFixed(1)}" r="1.7"/>`).join(""); }
    ev = n / 12;
    left.innerHTML = svg(440, 400, F.s + `<clipPath id="cc"><rect x="52" y="10" width="378" height="346"/></clipPath><g clip-path="url(#cc)">${g}</g>` + legend(62, 20, [[mode === "single" ? `${big(ev)} ${tr("collisions per electron", "Stöße pro Elektron")}` : `${big(ev)} ${tr("steps per electron", "Schritte pro Elektron")}`, "line", COL.electron]], 214));
    const G = frame({ x0: 56, y0: 10, w: 372, h: 346, x: { a: 0, b: 50, step: 10, minor: 2 }, y: what === "z" ? { a: 1.6, b: 2.05, step: 0.1, minor: 0.02 } : { a: 0.6, b: 1.15, step: 0.1, minor: 0.02 }, xlab: tr("energy loss per step (%)", "Energieverlust pro Schritt (%)"), ylab: what === "z" ? tr("mean depth (cm)", "mittlere Tiefe (cm)") : tr("lateral displacement, rms (cm)", "laterale Versetzung, rms (cm)") }), dots = (q, c) => G.line(q.map(p => [100 * p.f, p[what]]), c) + q.map(p => `<circle cx="${G.x(100 * p.f)}" cy="${G.y(p[what])}" r="3" fill="${c}"/>`).join("");
    const now = mode === "single" ? null : D[mode], at = now && (() => { let i = 0; while (i < now.length - 2 && f > now[i + 1].f) i++; const a = now[i], b = now[i + 1]; return a[what] + (f - a.f) / (b.f - a.f) * (b[what] - a[what]); })();
    right.innerHTML = svg(440, 400, G.s + G.line([[0, D.single[what]], [50, D.single[what]]], "#000", DASH) + dots(D.end, COL.electron) + dots(D.hinge, COL.photon) + (now ? `<circle cx="${G.x(100 * f)}" cy="${G.y(at)}" r="5.5" fill="#fff" stroke="#000" stroke-width="1.8"/>` : "") + legend(66, what === "z" ? 20 : 290, [[tr("every collision", "jeder Stoß einzeln"), "dash", "#000"], [tr("deflection at the end of the step", "Ablenkung am Schrittende"), "line", COL.electron], [tr("deflection at a random point", "Ablenkung an zufälliger Stelle"), "line", COL.photon]], 236));
  };
  const box = controls(host); choice(box, "cond", [["single", tr("every collision", "jeder Stoß einzeln")], ["end", tr("deflection at the end of the step", "Ablenkung am Schrittende")], ["hinge", tr("at a random point", "an zufälliger Stelle")]], mode, v => { mode = v; draw(); });
  const box2 = host.appendChild(el("div", { className: "figctl" })); slider(box2, { min: 2, max: 50, step: 1, value: 20, label: tr("energy loss per step", "Energieverlust pro Schritt"), show: v => v + " %" }, v => { f = v / 100; if (mode === "single") { mode = "end"; box.querySelectorAll("input")[1].checked = true; } draw(); });
  button(box2, tr("new electrons", "neue Elektronen"), () => { seed++; draw(); });
  choice(box2, "condw", [["z", tr("mean depth", "mittlere Tiefe")], ["r", tr("lateral displacement", "laterale Versetzung")]], what, v => { what = v; draw(); });
  draw();
});

// ---- noise in a plan: dose in the target, dose-volume histogram and maximum ----
figure("fig-dvh", (host, title) => {
  const [left, right, label] = halves(host), NX = 60, NY = 50, NZ = 20, M = NX * NY * NZ, plan = new Float64Array(M), noise = new Float64Array(M), rnd = Random(8); let sg = 2;
  for (let k = 0, i = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let l = 0; l < NX; l++, i++) { plan[i] = 60 * (1 + 0.012 * Math.sin(0.11 * l + 0.6) * Math.cos(0.09 * j + 0.1 * k)); noise[i] = Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd()); }
  const [c, g] = canvas(left, 440, 360);
  const dvh = a => { const s = Float64Array.from(a).sort(); return { s, at: v => s[Math.max(Math.min(Math.round(M * (1 - v / 100)), M - 1), 0)] }; }, A = dvh(plan);
  const draw = () => {
    title(tr(`Dose in a target volume of 60 000 voxels, planned with 60 Gy, with a statistical uncertainty of ${fx(sg, 1)} % per voxel`, `Dosis in einem Zielvolumen aus 60 000 Voxeln, geplant mit 60 Gy, bei einer statistischen Unsicherheit von ${fx(sg, 1)} % pro Voxel`)); label(tr("Dose in one slice", "Dosis in einer Schicht"), tr("Dose–volume histogram", "Dosis-Volumen-Histogramm"));
    const D = plan.map((v, i) => v * (1 + sg / 100 * noise[i])), B = dvh(D), q = 370 / NX, lo = 54, hi = 66;
    g.fillStyle = "#fff"; g.fillRect(0, 0, 440, 360);
    for (let j = 0; j < NY; j++) for (let l = 0; l < NX; l++) { g.fillStyle = paint(LUT[Math.max(0, Math.min(255, Math.round((D[(NZ >> 1) * NX * NY + j * NX + l] - lo) / (hi - lo) * 255)))]); g.fillRect(52 + l * q, 10 + j * q, q + 0.4, q + 0.4); }
    g.strokeStyle = "#000"; g.lineWidth = 1.4; g.strokeRect(52, 10, 370, NY * q); g.fillStyle = "#000"; g.font = "12px Arial"; g.textAlign = "center";
    for (let i = 0; i < 200; i++) { g.fillStyle = paint(LUT[Math.round(i / 199 * 255)]); g.fillRect(137 + i, 330, 1.5, 10); } g.strokeRect(137, 330, 200, 10); g.fillStyle = "#000"; g.fillText(`${lo} Gy`, 114, 340); g.fillText(`${hi} Gy`, 360, 340);
    const f = frame({ x0: 56, y0: 10, w: 372, h: 308, x: { a: 50, b: 70, step: 5, minor: 1 }, y: { a: 0, b: 100, step: 20, minor: 10 }, xlab: tr("dose (Gy)", "Dosis (Gy)"), ylab: tr("volume (%)", "Volumen (%)") }), curve = o => { const p = [[50, 100]]; for (let i = 0; i <= 300; i++) { const k = Math.round(i / 300 * (M - 1)), v = o.s[k]; if (v >= 50 && v <= 70) p.push([v, 100 * (1 - k / (M - 1))]); } return p; };
    right.innerHTML = svg(440, 360, f.s + f.line(curve(A), "#000", DASH) + f.line(curve(B), COL.electron) + legend(66, 246, [[tr("without noise", "ohne Rauschen"), "dash", "#000"], [tr("with noise", "mit Rauschen"), "line", COL.electron]], 136));
    out.innerHTML = `<table class="small"><tr><th></th>${["D₉₈", "D₅₀", "D₂", tr("maximum", "Maximum")].map(t => `<th class="c">${t}</th>`).join("")}</tr>` + [[tr("without noise", "ohne Rauschen"), A], [tr("with noise", "mit Rauschen"), B]].map(([n, o]) => `<tr><td>${n}</td>${[98, 50, 2, 0].map(v => `<td class="c">${fx(o.at(v), 1)} Gy</td>`).join("")}</tr>`).join("") + "</table>";
  };
  const box = controls(host); slider(box, { min: 0, max: 5, step: 0.1, value: sg, label: tr("standard deviation per voxel", "Standardabweichung pro Voxel"), show: v => fx(v, 1) + " %" }, v => { sg = v; draw(); });
  const out = host.appendChild(el("div")); draw();
});

// ---- variance reduction: photons of cobalt-60 through a lead wall ----
// kinds: "analog"; "split": splitting at every surface in the direction of the beam, roulette in the other; "exp": exponential transform
function wallPhoton(kind, d, rnd, rec) {  // sum of the weights that leave through the back; rec: list of tracks
  const E0 = 1.25, H = 0.7 / 0.667, NR = Math.max(1, Math.round(d / H)), dz = d / NR, stack = [[E0, 0, 0, 0, 1, 1, 0]]; let out = 0;  // E, x, z, u, w, weight, region; H: half of the photons pass one region
  while (stack.length) {
    let [E, x, z, u, w, W, r] = stack.pop(), v2 = 1 - u * u - w * w; let v = v2 > 0 ? Math.sqrt(v2) : 0;
    for (;;) {
      if (E < 0.05) break;
      const [c, p, f] = muOf("lead", E), mu = c + p + f, q = kind === "exp" ? mu * (1 - 0.75 * w) : mu; let s = -Math.log(rnd()) / q, x0 = x, z0 = z, gone = false;
      if (kind === "split") {  // region by region
        for (;;) {
          const e = w > 0 ? ((r + 1) * dz - z) / w : w < 0 ? (r * dz - z) / w : Infinity;
          if (s < e) { x += s * u; z += s * w; rec?.push([x0, z0, x, z]); break; }
          x += e * u; z = w > 0 ? (r + 1) * dz : r * dz; rec?.push([x0, z0, x, z]); x0 = x; z0 = z; s = -Math.log(rnd()) / mu;
          if (w > 0) { if (++r >= NR) { out += W; gone = true; break; } W /= 2; stack.push([E, x, z, u, w, W, r]); }
          else { if (--r < 0) { gone = true; break; } if (rnd() < 0.5) { gone = true; break; } W *= 2; }
        }
      } else {
        const e = w > 0 ? (d - z) / w : w < 0 ? -z / w : Infinity;
        if (s >= e) { if (kind === "exp") W *= Math.exp(-(mu - q) * e); rec?.push([x0, z0, x + e * u, w > 0 ? d : 0]); if (w > 0) out += W; gone = true; }
        else { x += s * u; z += s * w; if (kind === "exp") W *= mu / q * Math.exp(-(mu - q) * s); rec?.push([x0, z0, x, z]); }
      }
      if (gone) break;
      if (rnd() * mu >= c) break;  // absorbed
      if (kind === "exp" && W < 1e-5) { if (rnd() < 0.5) break; W *= 2; }
      const k = E / MEC, e0 = 1 / (1 + 2 * k), l0 = -Math.log(e0), l1 = l0 + (1 - e0 * e0) / 2; let e, t, g;
      do { e = rnd() * l1 < l0 ? Math.exp(-l0 * rnd()) : Math.sqrt(e0 * e0 + (1 - e0 * e0) * rnd()); t = (1 - e) / (k * e); g = t * (2 - t); } while (rnd() > 1 - e * g / (1 + e * e));
      E *= e; const ct = 1 - t, st = Math.sqrt(Math.max(1 - ct * ct, 0)), ph = 2 * Math.PI * rnd(), h = Math.sqrt(Math.max(1 - w * w, 0)), a = u, b = v, m = w;
      if (h < 1e-6) { u = st * Math.cos(ph); v = st * Math.sin(ph); w = m * ct; } else { u = a * ct + st * (a * m * Math.cos(ph) - b * Math.sin(ph)) / h; v = b * ct + st * (b * m * Math.cos(ph) + a * Math.sin(ph)) / h; w = m * ct - h * st * Math.cos(ph); }
    }
  }
  return out;
}
figure("fig-vrt", (host, title) => {
  const pic = canvasHost(host), KIND = [["analog", tr("analogue", "analog"), "#000"], ["split", tr("splitting and roulette", "Splitting und Roulette"), COL.photon], ["exp", tr("exponential transform", "Exponentialtransformation"), COL.electron]], SHOWN = { analog: 40, split: 8, exp: 40 }; let d = 8, R;  // SHOWN: histories drawn
  const clear = () => { R = KIND.map(([k], i) => ({ k, rnd: Random(30, i), n: 0, s: 0, q: 0, t: 0, c: [], rec: [] })); for (const r of R) for (let i = 0; i < SHOWN[r.k]; i++) wallPhoton(r.k, d, r.rnd, r.rec); };
  const est = r => { const m = r.s / r.n, v = Math.sqrt(Math.max(r.q / r.n - m * m, 0) / r.n); return [m, v / m]; };
  const work = () => { for (const r of R) { const t0 = performance.now(); let t; do { for (let i = 0; i < 20; i++) { const w = wallPhoton(r.k, d, r.rnd); r.n++; r.s += w; r.q += w * w; } t = performance.now(); } while (t - t0 < 5); r.t += (t - t0) / 1000; const [, e] = est(r); if (r.s && (!r.c.length || r.t > r.c.at(-1)[0] * 1.12)) r.c.push([r.t, 100 * e]); } };
  const draw = () => {
    title(tr(`Transmission of cobalt-60 photons (1.25 MeV) through ${d} cm of lead, calculated with three algorithms`, `Transmission von Cobalt-60-Photonen (1,25 MeV) durch ${d} cm Blei, berechnet mit drei Algorithmen`));
    const Y = 40, h = 150, k = h / d, lead = (x, w) => `<rect x="${x}" y="${Y}" width="${w}" height="${h}" fill="${paint(tint("lead"))}" stroke="#000" stroke-width="1.2"/>`;  // beam from above
    let s = "";
    R.forEach((r, i) => {
      const w = 262, X = 62 + i * 279, at = (x, z) => `${(X + w / 2 + x * k).toFixed(1)} ${(Y + z * k).toFixed(1)}`;
      s += `<clipPath id="vc${i}"><rect x="${X}" y="${Y}" width="${w}" height="${h}"/></clipPath>${lead(X, w)}<path clip-path="url(#vc${i})" d="${r.rec.map(([a, b, c, e]) => `M${at(a, b)}L${at(c, e)}`).join("")}" stroke="${KIND[i][2]}" stroke-width="0.8" fill="none"/>${words(X + w / 2, 16, KIND[i][1], "#000", "middle")}${words(X + w / 2, 31, `${SHOWN[r.k]} ${tr("histories", "Historien")}`, "#000", "middle")}`;
    });
    const tmax = 100, f = frame({ x0: 62, y0: 234, w: 820, h: 236, x: { a: 0.01, b: tmax, log: true }, y: { a: 0.1, b: 100, log: true }, xlab: tr("computing time (s)", "Rechenzeit (s)"), ylab: tr("uncertainty of the transmission (%)", "Unsicherheit der Transmission (%)") });
    s += words(472, 223, tr("Uncertainty of the transmission as a function of the computing time", "Unsicherheit der Transmission in Abhängigkeit von der Rechenzeit"), "#000", "middle") + f.s + R.map((r, i) => f.line(r.c.map(([a, b]) => [a, a < 0.01 || b > 100 || b < 0.1 ? NaN : b]), KIND[i][2])).join("") + legend(690, 244, KIND.map(([, n, c]) => [n, "line", c]), 182);
    pic.innerHTML = svg(900, 514, s);
    const F = R.map(r => { if (!r.s) return null; const [m, e] = est(r); return { m, e, f: 1 / (e * e * r.t) }; }), a = F[0];
    out.innerHTML = `<table class="small"><tr><th></th><th class="c">${tr("histories", "Historien")}</th><th class="c">${tr("transmission", "Transmission")}</th><th class="c">${tr("efficiency", "Effizienz")} ε</th></tr>` + R.map((r, i) => { const q = F[i], p = q ? Math.floor(Math.log10(q.m)) : 0; return `<tr><td>${KIND[i][1]}</td><td class="c">${big(r.n)}</td><td class="c">${q ? `(${fx(q.m / 10 ** p, 3)} ± ${fx(q.m * q.e / 10 ** p, 3)}) × 10<sup>${String(p).replace("-", "−")}</sup>` : "0"}</td><td class="c">${q && a && a.e < 0.3 ? (i ? `${fx(q.f / a.f, q.f / a.f < 10 ? 1 : 0)} ×` : "1") : "–"}</td></tr>`; }).join("") + "</table>";
  };
  let f = 0; const box = controls(host), out = el("div", { className: "wide" }), l = loop(() => { work(); if (f++ % 6 === 0) draw(); if (R[0].t > 30) { l.on = false; b.textContent = tr("run", "Start"); } });
  const b = button(box, tr("run", "Start"), () => { if (R[0].t > 30) clear(); l.on = !l.on; b.textContent = l.on ? tr("pause", "Pause") : tr("run", "Start"); });
  slider(box, { min: 2, max: 16, step: 1, value: d, label: tr("lead thickness", "Bleidicke"), show: v => `${v} cm` }, v => { d = v; clear(); steps10(4, work); draw(); });
  host.append(out); clear(); steps10(4, work); draw(); if (!calm()) { l.on = true; b.textContent = tr("pause", "Pause"); }
  return on => (l.seen = on);
});

// ---- dose in lung: Monte Carlo and scaling with the density ----
figure("fig-lung", (host, title) => {
  const pic = canvasHost(host), LY = [["water", 5], ["lung", 10], ["water", 5]]; let w = 3;
  const draw = () => {
    title(tr(`Dose on the central axis as a function of depth, for a 15 MV photon beam, ${w} × ${w} cm², in ${layerText(LY)}, calculated with Monte Carlo and by scaling the depth with the density`, `Dosis auf der Zentralachse in Abhängigkeit von der Tiefe, für einen 15-MV-Photonenstrahl, ${w} × ${w} cm², in ${layerText(LY)}, berechnet mit Monte Carlo und durch Skalierung der Tiefe mit der Dichte`));
    const { mc, water } = MCC.lung[w], dz = MCC.dz, top = Math.max(...mc, ...water), at = z => { const q = Math.min(Math.max(z / dz - 0.5, 0), water.length - 1.001), i = q | 0; return water[i] + (q - i) * (water[i + 1] - water[i]); }, eff = z => (z < 5 ? z : z < 15 ? 5 + 0.26 * (z - 5) : 7.6 + z - 15);
    const depth = { a: 0, b: 20, step: 5, minor: 1 }, k = 820 / 20, back = `<rect x="62" y="10" width="${5 * k}" height="270" fill="${paint(tint("water"))}" fill-opacity="0.6"/><rect x="${62 + 5 * k}" y="10" width="${10 * k}" height="270" fill="${paint(tint("lung"))}" fill-opacity="0.6"/><rect x="${62 + 15 * k}" y="10" width="${5 * k}" height="270" fill="${paint(tint("water"))}" fill-opacity="0.6"/>`;
    const f = frame({ x0: 62, y0: 10, w: 820, h: 270, x: depth, y: { a: 0, b: 110, step: 20, minor: 10 }, xlab: tr("depth (cm)", "Tiefe (cm)"), ylab: tr("dose (% of the maximum)", "Dosis (% des Maximums)"), back }), Z = mc.map((_, i) => (i + 0.5) * dz);
    pic.innerHTML = svg(900, 324, f.s + f.line(Z.map(z => [z, 100 / top * at(eff(z)) * ((100 + eff(z)) / (100 + z)) ** 2]), "#000", DASH) + f.line(Z.map((z, i) => [z, 100 / top * mc[i]]), COL.electron) + legend(640, 20, [["Monte Carlo", "line", COL.electron], [tr("depth scaled with the density", "Tiefe mit der Dichte skaliert"), "dash", "#000"]], 232) + words(62 + 10 * k, 272, matName("lung"), "#000", "middle") + words(62 + 2.5 * k, 272, matName("water"), "#000", "middle") + words(62 + 17.5 * k, 272, matName("water"), "#000", "middle"));
  };
  choice(controls(host), "lungw", [[3, "3 × 3 cm²"], [10, "10 × 10 cm²"]], w, v => { w = v; draw(); }); draw();
});

// ---- solver of the lead page against Monte Carlo (mc-solver.js) ----
figure("fig-solver", (host, title) => {
  const pic = canvasHost(host); let set = "water", E = "6X";
  const draw = () => {
    const { bin } = MCS[set], { z, d, sol, mc, s } = MCS[set][E], L = bin.at(-1), k = 820 / L, LY = set === "lead" ? [["water", 10], ["lead", 3], ["water", 5]] : [["water", 20]];
    title(tr(`Depth dose on the central axis of a ${parseInt(E)} MV photon beam, 10 × 10 cm², in ${layerText(LY)}, calculated with the solver and with Monte Carlo`, `Tiefendosis auf der Zentralachse eines ${parseInt(E)}-MV-Photonenstrahls, 10 × 10 cm², in ${layerText(LY)}, berechnet mit dem Löser und mit Monte Carlo`));
    const back = (y, h) => { let q = 0; return LY.map(([m, t]) => { const r = `<rect x="${62 + q * k}" y="${y}" width="${t * k}" height="${h}" fill="${paint(tint(m))}" fill-opacity="0.6"/>`; q += t; return r; }).join(""); };
    const x = { a: 0, b: L, step: 5, minor: 1 }, mid = i => (bin[i] + bin[i + 1]) / 2, top = 2 * Math.ceil(Math.max(...d, ...mc) * 0.54);
    const f = frame({ x0: 62, y0: 28, w: 820, h: 230, x: { ...x, none: true }, y: { a: 0, b: top, step: 2, minor: 1 }, ylab: "D/Φ (pGy cm²)", back: back(28, 230) });
    const g = frame({ x0: 62, y0: 298, w: 820, h: 130, x, y: { a: -10, b: 10, step: 5, minor: 1 }, xlab: tr("depth (cm)", "Tiefe (cm)"), ylab: tr("difference (%)", "Abweichung (%)"), back: back(298, 130) });
    const dots = (h, v, e) => mc.map((_, i) => { const X = h.x(mid(i)).toFixed(1), c = q => h.y(Math.min(Math.max(q, h === g ? -10 : 0), h === g ? 10 : top)).toFixed(1); return `<path d="M${X} ${c(v(i) - e(i))}V${c(v(i) + e(i))}" stroke="#000"/>` + (h === g && Math.abs(v(i)) > 10 ? "" : `<circle cx="${X}" cy="${c(v(i))}" r="2.6"/>`); }).join("");
    pic.innerHTML = svg(900, 472, words(472, 16, tr("Dose per photon fluence", "Dosis pro Photonenfluenz"), "#000", "middle") + words(472, 286, tr("Difference of the solver from Monte Carlo", "Abweichung des Lösers von Monte Carlo"), "#000", "middle") + f.s + f.line(z.map((v, i) => [v, d[i]]), COL.electron) + dots(f, i => mc[i], i => mc[i] * s[i] / 100) + g.s + `<path d="M62 ${g.y(0)}H882" stroke="${COL.electron}" stroke-width="3.1"/>` + dots(g, i => 100 * (sol[i] / mc[i] - 1), i => s[i])
      + legend(640, 38, [[tr("solver", "Löser"), "line", COL.electron], [tr("Monte Carlo ± 1 standard deviation", "Monte Carlo ± 1 Standardabw."), "dot", "#000"]], 232));
  };
  const c = controls(host); choice(c, "solverset", [["water", tr("20 cm water", "20 cm Wasser")], ["lead", tr("10 cm water, 3 cm lead, 5 cm water", "10 cm Wasser, 3 cm Blei, 5 cm Wasser")]], set, v => { set = v; draw(); });
  choice(c, "solverbeam", [["6X", "6 MV"], ["10X", "10 MV"], ["15X", "15 MV"]], E, v => { E = v; draw(); }); draw();
});

// ---- the solver at work: from the highest electron energy downwards ----
figure("fig-sweep", (host, title) => {
  const pic = canvasHost(host), { edges, T, e, d } = SST, LY = [["water", 10], ["lead", 3], ["water", 5]], last = T.length - 1; let at = 7;
  const draw = () => {
    const down = T[at] === 0 ? tr("at the end of the calculation", "am Ende der Rechnung") : tr(`after the electrons have been followed down to ${T[at] < 0.1 ? fx(1000 * T[at], 0) + " keV" : fx(T[at], T[at] < 1 ? 2 : 1) + " MeV"}`, `nachdem die Elektronen bis ${T[at] < 0.1 ? fx(1000 * T[at], 0) + " keV" : fx(T[at], T[at] < 1 ? 2 : 1) + " MeV"} verfolgt sind`);
    title(tr(`Energy carried and deposited by the electrons as a function of depth, for the primary photons of a 15 MV beam in ${layerText(LY)}, ${down}`, `Von den Elektronen getragene und deponierte Energie in Abhängigkeit von der Tiefe, für die primären Photonen eines 15-MV-Strahls in ${layerText(LY)}, ${down}`));
    const k = 820 / 18; let q = 0, back = "";
    for (const [m, t] of LY) { back += `<rect x="${62 + q * k}" y="10" width="${t * k}" height="370" fill="${paint(tint(m))}" fill-opacity="0.6"/>`; q += t; }
    back += `<path d="${edges.map(z => `M${(62 + z * k).toFixed(2)} 10V380`).join("")}" stroke="#000" stroke-opacity="0.13" stroke-width="0.6"/>`;
    const f = frame({ x0: 62, y0: 10, w: 820, h: 370, x: { a: 0, b: 18, step: 5, minor: 1 }, y: { a: 0, b: 1, step: 0.2, minor: 0.1 }, xlab: tr("depth (cm)", "Tiefe (cm)"), ylab: tr("energy per mass", "Energie pro Masse"), back });
    const curve = v => v.map((y, i) => [(edges[i] + edges[i + 1]) / 2, y / 999]), en = T[at] === 0 ? tr("end", "Ende") : T[at] < 0.1 ? `${fx(1000 * T[at], 0)} keV` : `${fx(T[at], T[at] < 1 ? 2 : 1)} MeV`;
    pic.innerHTML = svg(900, 424, f.s + f.line(curve(d[last]), COL.grey, DASH) + f.line(curve(e[at]), COL.photon) + f.line(curve(d[at]), COL.electron) + legend(608, 20, [[tr("still carried by the electrons", "noch von den Elektronen getragen"), "line", COL.photon], [tr("deposited so far (dose)", "bisher deponiert (Dosis)"), "line", COL.electron], [tr("final dose", "endgültige Dosis"), "dash", COL.grey]], 264) + words(72, 30, `T = ${en}`, "#000"));
    r.set(at);
  };
  let t = 0; const box = controls(host), l = loop(dt => { if ((t += dt) < 0.22) return; t = 0; if (at >= last) { l.on = false; b.textContent = tr("run", "Start"); return; } at++; draw(); });
  const b = button(box, tr("run", "Start"), () => { if (!l.on && at >= last) at = 0; l.on = !l.on; b.textContent = l.on ? tr("pause", "Pause") : tr("run", "Start"); draw(); });
  const r = slider(box, { min: 0, max: last, value: at, step: 1, label: tr("energy step", "Energieschritt"), show: v => `${v + 1} / ${last + 1}` }, v => { l.on = false; b.textContent = tr("run", "Start"); at = v; draw(); });
  draw();
  return on => (l.seen = on);
});

// ---- the same transport problem solved with random numbers and on a grid ----
// photons of one energy enter a slab of 5 mean free paths; 80 % of the interactions scatter isotropically, 20 % absorb
const SLAB = { L: 5, c: 0.8 };
function slabGrid(nz, nmu) {  // discrete ordinates: first interaction exact, then sweeps; absorbed photons per mean free path
  const { L, c } = SLAB, h = L / nz, mu = [], wt = []; for (let i = 0; i < nmu / 2; i++) { let x = Math.cos(Math.PI * (i + 0.75) / (nmu + 0.5)), p1, p2, d; do { p1 = 1; p2 = 0; for (let j = 0; j < nmu; j++) { const p3 = p2; p2 = p1; p1 = ((2 * j + 1) * x * p2 - j * p3) / (j + 1); } d = nmu * (x * p1 - p2) / (x * x - 1); p3x = p1 / d; x -= p3x; } while (Math.abs(p3x) > 1e-13); mu.push(x); wt.push(2 / ((1 - x * x) * d * d)); }
  const first = Float64Array.from({ length: nz }, (_, i) => (Math.exp(-i * h) - Math.exp(-(i + 1) * h)) / h); let phi = new Float64Array(nz), n = 0;
  for (let it = 0; it < 200; it++) {
    const nu = new Float64Array(nz); n++;
    for (let m = 0; m < mu.length; m++) for (const dir of [1, -1]) { let a = 0; const k = 2 * mu[m] / h; for (let q = 0; q < nz; q++) { const i = dir > 0 ? q : nz - 1 - q, S = c / 2 * (first[i] + phi[i]), av = (S + k * a) / (1 + k); a = 2 * av - a; nu[i] += wt[m] * av; } }
    let e = 0; for (let i = 0; i < nz; i++) e = Math.max(e, Math.abs(nu[i] - phi[i])); phi = nu; if (e < 1e-7) break;
  }
  return Array.from(phi, (v, i) => (1 - c) * (v + first[i]));
}
let p3x = 0;
function slabRandom(N, bins, rnd) {
  const { L, c } = SLAB, D = new Float64Array(bins);
  for (let i = 0; i < N; i++) { let z = 0, w = 1; for (;;) { z -= Math.log(rnd()) * w; if (z < 0 || z >= L) break; if (rnd() > c) { D[z / L * bins | 0]++; break; } w = 2 * rnd() - 1; } }
  return Array.from(D, v => v / N * bins / L);
}
figure("fig-grid", (host, title) => {
  const pic = canvasHost(host), rnd = Random(40), BIN = 20, exact = slabGrid(1000, 32), per = 1000 / BIN, ref = Array.from({ length: BIN }, (_, i) => exact.slice(i * per, (i + 1) * per).reduce((a, b) => a + b) / per); let N = 1e4, nz = 20, nmu = 2, mc;
  const run = () => { const t0 = performance.now(); mc = slabRandom(N, BIN, rnd); mc.t = performance.now() - t0; };
  const draw = () => {
    title(tr(`Absorbed photons as a function of depth in a layer of 5 mean free paths, calculated with ${big(N)} random histories and on a grid of ${nz} cells and ${nmu} directions`, `Absorbierte Photonen in Abhängigkeit von der Tiefe in einer Schicht von 5 mittleren freien Weglängen, berechnet mit ${big(N)} zufälligen Historien und auf einem Gitter mit ${nz} Zellen und ${nmu} Richtungen`));
    const G = slabGrid(nz, nmu), f = frame({ x0: 62, y0: 10, w: 820, h: 280, x: { a: 0, b: 5, step: 1, minor: 0.2 }, y: { a: 0, b: 0.4, step: 0.1, minor: 0.02 }, xlab: tr("depth (mean free paths)", "Tiefe (mittlere freie Weglängen)"), ylab: tr("absorbed per mean free path", "absorbiert pro freie Weglänge") }), rms = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v / b[i] - 1) ** 2, 0) / a.length);
    const inBins = Array.from({ length: BIN }, (_, i) => G.slice(i * nz / BIN, (i + 1) * nz / BIN).reduce((a, b) => a + b) * BIN / nz), eg = rms(inBins, ref), er = rms(mc, ref);
    let st = ""; G.forEach((v, i) => { st += `${i ? "L" : "M"}${f.x(i * 5 / nz).toFixed(1)} ${f.y(v).toFixed(1)}L${f.x((i + 1) * 5 / nz).toFixed(1)} ${f.y(v).toFixed(1)}`; });
    pic.innerHTML = svg(900, 334, f.s + f.line(exact.filter((_, i) => i % 10 === 0).map((v, i) => [(i * 10 + 0.5) / 200, v]), "#000") + `<path d="${st}" fill="none" stroke="${COL.photon}" stroke-width="3.1"/>` + mc.map((v, i) => { const s = Math.sqrt(v / (N * 5 / BIN)), x = f.x((i + 0.5) * 5 / BIN), a = Math.min(v + s, 0.4), b = Math.max(v - s, 0); return v <= 0.4 ? `<path d="M${x} ${f.y(a)}V${f.y(b)}" stroke="${COL.electron}"/><circle cx="${x}" cy="${f.y(v)}" r="2.6" fill="${COL.electron}"/>` : ""; }).join("") +
      legend(560, 20, [[tr("reference (1000 cells, 32 directions)", "Referenz (1000 Zellen, 32 Richtungen)"), "line", "#000"], [`Monte Carlo: ${tr("error", "Fehler")} ${fx(100 * er, er < 0.0995 ? 1 : 0)} % (${tr("random", "zufällig")})`, "dot", COL.electron], [`${tr("grid", "Gitter")}: ${tr("error", "Fehler")} ${fx(100 * eg, eg < 0.00995 ? 2 : 1)} % (${tr("systematic", "systematisch")})`, "line", COL.photon]], 312));
  };
  const box = controls(host); slider(box, { min: 2, max: 7, step: 0.25, value: 4, label: tr("histories", "Historien"), show: v => big(+(10 ** v).toPrecision(2)) }, v => { N = Math.round(+(10 ** v).toPrecision(2)); clearTimeout(run.id); run.id = setTimeout(() => { run(); draw(); }, N > 1e6 ? 200 : 0); });
  button(box, tr("repeat", "wiederholen"), () => { run(); draw(); });
  const b2 = host.appendChild(el("div", { className: "figctl" })); slider(b2, { min: 0, max: 3, step: 1, value: 0, label: tr("grid cells", "Gitterzellen"), show: v => 20 * 2 ** v }, v => { nz = 20 * 2 ** v; draw(); }); b2.append(tr("directions:", "Richtungen:")); choice(b2, "gmu", [2, 4, 8, 16].map(v => [v, v]), nmu, v => { nmu = v; draw(); });
  run(); draw();
});

// ---- versions of the codes over time ----
figure("fig-codes", (host, title) => {
  title(tr("Release years of important versions of Monte Carlo codes, 1960 to 2030", "Erscheinungsjahre wichtiger Versionen von Monte-Carlo-Codes, 1960 bis 2030"));
  const ROWS = [["EGS", [[1978, "EGS3"], [1985, "EGS4"], [2000, "EGSnrc"], [2026, "v2026"]]], ["PENELOPE", [[1996, "1996"], [2001, "2001"], [2018, "2018"], [2023, "2023"]]], ["Geant", [[1974, "GEANT"], [1998, "Geant4"], [2026, "11.5"]]], [tr("based on Geant4", "auf Geant4-Basis"), [[2004, "GATE"], [2012, "TOPAS"]]], ["MCNP", [[1965, "MCN"], [1977, "MCNP"], [1990, "4"], [2003, "5"], [2013, "6"], [2023, "6.3"]]], ["FLUKA", [[1970, "FLUKA"], [1989, tr("new version", "Neufassung")], [2019, tr("CERN / INFN", "CERN / INFN")]]], [tr("planning codes", "Planungscodes"), [[1999, "XVMC"], [2000, "DPM", 1], [2010, "gDPM"], [2011, "GPUMCD", 1]]]];
  const x0 = 126, w = 754, h = 44, px = y => x0 + w * (y - 1960) / 70, H = ROWS.length * h + 10; let s = "";
  for (let y = 1960; y <= 2030; y += 5) s += `<path d="M${px(y)} 10V${10 + H}" stroke="#000" stroke-opacity="${y % 10 ? 0.1 : 0.28}" stroke-width="0.8"/><path d="M${px(y)} 10v${y % 10 ? 4 : 7}M${px(y)} ${10 + H}v${y % 10 ? -4 : -7}" stroke="#000"/>` + (y % 10 ? "" : words(px(y), 28 + H, y, "#000", "middle"));
  ROWS.forEach(([n, v], i) => {
    const y = 10 + i * h + 28, one = i !== 3 && i !== 6; s += words(x0 - 10, y + 4, n, "#000", "end");
    s += one ? `<path d="M${px(v[0][0])} ${y}H${px(v.at(-1)[0])}" stroke="${COL.photon}" stroke-width="2"/>` : "";
    for (const [t, l, low] of v) s += `<circle cx="${px(t)}" cy="${y}" r="4" fill="${COL.photon}"/>` + words(px(t), low ? y + 15 : y - 9, l, "#000", "middle");
  });
  canvasHost(host).innerHTML = svg(900, H + 42, `<rect x="${x0}" y="10" width="${w}" height="${H}" fill="none" stroke="#000" stroke-width="1.4"/>` + s);
});

// ---- text: details, pop-ups, contents ----
document.querySelectorAll("p.vm a").forEach(a => a.addEventListener("click", e => { e.preventDefault(); const m = a.parentElement.nextElementSibling; m.hidden = !m.hidden; }));
for (const [link, pop] of [["aboutlink", "aboutpop"], ["srclink", "srcpop"], ["privlink", "privpop"], [null, "algpop"]]) {
  const d = $(pop), out = e => { const b = d.getBoundingClientRect(); return e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom; }; let down = false;
  if (link) $(link).addEventListener("click", e => { e.preventDefault(); d.showModal(); });
  d.querySelector(".close").addEventListener("click", () => d.close());
  d.addEventListener("pointerdown", e => (down = e.target === d && out(e))); d.addEventListener("click", e => { if (down && e.target === d && out(e)) d.close(); down = false; });
}
{
  const links = [...document.querySelectorAll(".toc a")], parts = links.map(a => $(a.getAttribute("href").slice(1)));
  const nav = links[0].parentElement; let last = -1;
  const mark = () => { let k = -1; parts.forEach((p, i) => { if (p.getBoundingClientRect().top < innerHeight * 0.35) k = i; }); links.forEach((a, i) => a.classList.toggle("here", i === k)); if (k !== last && k >= 0) nav.scrollLeft = links[k].offsetLeft - nav.offsetLeft - 40; last = k; };
  // the mouse wheel over the index moves it sideways, as long as it is wider than the window
  nav.addEventListener("wheel", e => {
    if (nav.scrollWidth <= nav.clientWidth + 1 || e.ctrlKey) return;
    e.preventDefault(); nav.scrollLeft += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 16 : 1);
  }, { passive: false });
  addEventListener("scroll", mark, { passive: true }); mark();
}
