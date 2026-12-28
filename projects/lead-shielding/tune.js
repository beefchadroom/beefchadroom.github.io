// Own algorithm: every numerical parameter of the solver (STANDARD in electrons.js) can be changed. The computing time is estimated for the values chosen (timing.js), and the
// page can calculate with them. Changed in the pop-up "Parameters of the algorithm" (pencil in "Solving algorithm") and with the sliders below the graphs there (solving.js).
// Everything stands in one function, because all scripts of the page share their names; used outside: chosen(name), the value chosen, and sliders()
const { chosen, sliders } = (() => {
const OWN = {};  // changed values, by name; those in use: ALGO (electrons.js), set by setAlgorithm (sim.js)
const chosen = k => OWN[k] ?? STANDARD[k];
const ownText = () => (Object.keys(OWN).length ? JSON.stringify(Object.fromEntries(Object.entries(OWN).sort())) : "");
const mmOf = (min, max) => ({ f: 10, unit: "mm", min, max, step: 0.01, log: true }), whole = (min, max, step = 1) => ({ min, max, step }), ratio = { min: 0.8, max: 0.99, step: 0.001 }, growth = { min: 0.02, max: 0.5, step: 0.01 };
const water = tr("in water", "in Wasser"), firstSlab = `${tr("slab at an interface", "Schicht an einer Grenzfläche")} Δz<sub>0</sub>, ${water}`, growthName = `${tr("growth", "Zunahme")} <i>g</i>`, thickest = `${tr("thickest slab", "dickste Schicht")} Δz<sub>max</sub>, ${water}`;
const ratioName = tr("ratio <i>q</i> of neighbouring energies", "Verhältnis <i>q</i> benachbarter Energien"), directions = tr("directions", "Richtungen"), classes = tr("classes of the energy loss", "Klassen des Energieverlusts"), after = tr("angles of the photons after", "Winkel der Photonen nach");
// by section of the text: [parameter, name, { unit, smallest and largest value, step, f: shown value / value of the solver, log: slider on a logarithmic scale }]
const TUNE = [
  [1, tr("Grid of the electrons released by primary photons", "Gitter der von Primärphotonen freigesetzten Elektronen"), [
    ["primMin", firstSlab, mmOf(0.01, 1)], ["primGrow", growthName, growth], ["primMax", thickest, mmOf(0.1, 5)], ["primDirs", directions, whole(4, 64, 2)], ["primRatio", ratioName, ratio],
    ["lowest", tr("lowest energy, all electrons", "niedrigste Energie, alle Elektronen"), { f: 1000, unit: "keV", min: 10, max: 100, step: 1 }]]],
  [2, tr("Photon energies", "Photonenenergien"), [["energies", tr("photon energies from 0.2 to 12.5 MeV", "Photonenenergien von 0,2 bis 12,5 MeV"), whole(3, 40)]]],
  [3, tr("Released electrons", "Freigesetzte Elektronen"), [
    ["intervals", tr("intervals of the electron energy", "Intervalle der Elektronenenergie"), whole(4, 96)], ["startAngles", tr("start angles of photoelectrons and pairs", "Startwinkel der Photoelektronen und Paare"), whole(1, 32)]]],
  [5, tr("One energy step", "Ein Energieschritt"), [
    ["limit", tr("limit of the single events", "Grenze der Einzelereignisse"), { f: 100, unit: "%", min: 1, max: 25, step: 0.1 }],
    ["collisions", `${classes}, ${tr("collisions of electrons", "Stöße von Elektronen")}`, whole(1, 24)], ["bremsstrahlung", `${classes}, ${tr("bremsstrahlung", "Bremsstrahlung")}`, whole(1, 24)],
    ["cut", tr("1 − cos θ<sub>c</sub> between diffusion and jumps, relative to the standard", "1 − cos θ<sub>c</sub> zwischen Diffusion und Sprüngen, relativ zum Standard"), { min: 0.1, max: 4, step: 0.05 }],
    ["terms", tr("terms of the series for <i>K</i>", "Glieder der Reihe für <i>K</i>"), whole(4, 20)], ["points", tr("starting points per cell", "Startpunkte pro Zelle"), whole(1, 2)], ["smooth", tr("passes of the smoothing", "Durchgänge der Glättung"), whole(0, 6)]]],
  [6, tr("Field edge", "Feldrand"), [["widths", tr("classes of width σ<sub>c</sub>", "Klassen der Breite σ<sub>c</sub>"), whole(8, 80)]]],
  [7, tr("Scattered photons and photons from the electrons", "Gestreute Photonen und Photonen der Elektronen"), [
    ["firstAngles", tr("angles of the first scattering", "Winkel der ersten Streuung"), whole(4, 96)],
    ["photonMin", `${tr("photon slab at an interface", "Photonenschicht an einer Grenzfläche")}, ${water}`, mmOf(0.05, 5)], ["photonGrow", tr("growth of the photon slabs", "Zunahme der Photonenschichten"), { min: 0.05, max: 1, step: 0.01 }],
    ["photonMax", `${tr("thickest photon slab", "dickste Photonenschicht")}, ${water}`, mmOf(1, 50)], ["photonRatio", tr("ratio of neighbouring photon energies", "Verhältnis benachbarter Photonenenergien"), { min: 0.7, max: 0.96, step: 0.001 }],
    ["photonLowest", tr("lowest photon energy", "niedrigste Photonenenergie"), { f: 1000, unit: "keV", min: 30, max: 60, step: 1 }], ["photonDirs", tr("directions of these photons and their electrons", "Richtungen dieser Photonen und ihrer Elektronen"), whole(4, 32, 2)],
    ["nextAngles", `${after} ${tr("a further scattering", "einer weiteren Streuung")}`, whole(8, 120)], ["bremAngles", `${after} ${tr("bremsstrahlung", "Bremsstrahlung")}`, whole(1, 12)], ["annihilationAngles", `${after} ${tr("annihilation in flight", "Vernichtung im Flug")}`, whole(4, 64)],
    ["seriesEnd", tr("end of the series, relative to the second order", "Ende der Reihe, relativ zur zweiten Ordnung"), { f: 100, unit: "%", min: 0.001, max: 20, step: 0.001, log: true }], ["gaussians", tr("Gaussians of the lateral shape", "Gauß-Verteilungen der lateralen Form"), whole(1, 3, 2)],
    ["comptonIntervals", tr("energies of the released Compton electrons", "Energien der freigesetzten Compton-Elektronen"), whole(4, 96)], ["pairIntervals", tr("energies of electrons and positrons of a pair", "Energien von Elektron und Positron eines Paares"), whole(4, 96)],
    ["otherMin", `${tr("their electrons", "ihre Elektronen")}: ${firstSlab}`, mmOf(0.01, 1)], ["otherGrow", `${tr("their electrons", "ihre Elektronen")}: ${growthName}`, growth], ["otherMax", `${tr("their electrons", "ihre Elektronen")}: ${thickest}`, mmOf(0.1, 5)], ["otherRatio", `${tr("their electrons", "ihre Elektronen")}: ${ratioName}`, ratio]]],
  [8, tr("Contaminant electrons", "Kontaminationselektronen"), [
    ["contamMin", firstSlab, mmOf(0.01, 1)], ["contamGrow", growthName, growth], ["contamMax", thickest, mmOf(0.1, 5)], ["contamDirs", directions, whole(4, 32, 2)], ["contamRatio", ratioName, ratio]]],
];
const KNOB = Object.fromEntries(TUNE.flatMap(g => g[2]).map(([k, name, o]) => [k, { name, f: 1, unit: "", ...o }]));
const shownOf = (k, v = chosen(k)) => +(v * KNOB[k].f).toPrecision(4);
const inUnit = (k, v) => fn(shownOf(k, v)) + (KNOB[k].unit && `\u00a0${KNOB[k].unit}`);
const views = new Set();  // what shows the values: called after every change
function setValue(k, x) {  // x: as shown
  const { min, max, step, f } = KNOB[k];
  if (Number.isFinite(x)) { const v = +(Math.min(Math.max(min + Math.round((x - min) / step) * step, min), max) / f).toPrecision(8); if (Math.abs(v / STANDARD[k] - 1) < 1e-6) delete OWN[k]; else OWN[k] = v; }
  views.forEach(show => show(k));
}

// ---- computing time: until the last result is there, for the set-up and the switches of the page. A changed algorithm also calculates the reference point ----
let speed = 1; const spent = [0, 0];  // time on this computer relative to that of the measurement, from the runs it has made
hooks.ran = ([E, st, ssd, , q, sc], ms, cold) => {
  if (!cold || !(ms > 100)) return;
  spent[0] = 0.8 * spent[0] + ms / 1000; spent[1] = 0.8 * spent[1] + runTime(PAR, sc?.contam ? "contam" : sc ? "other" : "prim", q, E, st, ssd);
  speed = spent[0] / spent[1]; views.forEach(show => show());
};
function schedule(jobs, cores = navigator.hardwareConcurrency || 4) {  // jobs: [level, seconds]; as in work() (sim.js): the lowest level at full speed, the others with a small share until it is their turn
  let t = 0, left = jobs.map(j => [...j]);
  while ((left = left.filter(j => j[1] > 1e-6)).length) {
    const order = [...new Set(left.map(j => j[0]))].sort(), part = j => SHARES[order.indexOf(j[0])], fit = Math.min(1, cores / left.reduce((s, j) => s + part(j), 0)), dt = Math.min(...left.map(j => j[1] / part(j))) / fit;
    left.forEach(j => (j[1] -= part(j) * fit * dt)); t += dt;
  }
  return t;
}
function timeOf(p) {
  const jobs = [], own = Object.keys(STANDARD).some(k => p[k] !== STANDARD[k]), run = (src, from, contam, st, ssd) => {
    const add = (level, kind, q, E) => jobs.push([level, speed * runTime(p, kind, q, E, st, ssd)]);
    if (src !== null) { add(0, "prim", false, src); if (!own) add(1, "prim", true, src); add(2, "prim", "ultra", src); }
    if (from !== null) { add(0, "other", false, from); add(1, "other", true, from); }
    if (contam) { add(0, "contam", false, src); add(1, "contam", true, src); }
  };
  for (const E of S.Es) {
    run(S.electrons ? incident(E) : null, (S.scatter || S.secondary) && S.beam > 0 ? scattering(E) : null, withContam(E) && incident(E) !== null, stack(), GEO.ssd);
    if (own) run(E, E, false, [["water", (REF.depth === "dmax" ? 3 : REF.depth) + 10]], REF.ssd);
  }
  return schedule(jobs);
}
const secondsText = t => (t < 9.5 ? `${fx(t, 1)}\u00a0s` : t < 100 ? `${Math.round(t)}\u00a0s` : `${fx(t / 60, t < 600 ? 1 : 0)}\u00a0min`);
const all = () => ({ ...STANDARD, ...OWN }), MOST = 20e6;  // most cells of a grid: a run keeps 12 bytes per cell and several runs work at the same time
const cellsNow = () => Math.max(cellsOf(all(), "prim", "ultra", stack()).cells, cellsOf(all(), "other", true, stack()).cells, S.contam ? cellsOf(all(), "contam", true, stack(), GEO.ssd).cells : 0);

// ---- calculation with the values chosen, and what it changes ----
let begun = 0, needed = 0, effect = null, clock = null;  // start and duration of the last calculation (s), its effect per beam
const begin = () => { effect = null; begun = performance.now(); needed = 0; clearInterval(clock); clock = ALGO ? setInterval(() => views.forEach(show => show()), 500) : null; };
function calculate() { setAlgorithm(ownText()); begin(); views.forEach(show => show()); }
function standardValues() { for (const k in OWN) delete OWN[k]; if (ALGO) calculate(); views.forEach(show => show(null)); }
const axisMeans = map => {  // dose on the axis, means over 1 mm
  const l = []; let top = 0;
  for (const [m, t] of stack()) { const n = Math.max(Math.round(t / 0.1), 1), w = t / n; if (m && t > 0) for (let k = 0; k < n; k++) { let s = 0; for (let q = 0; q < 10; q++) s += map(top + (k + (q + 0.5) / 10) * w) / 10; l.push(s); } top += t; }
  return l;
};
const resultsNow = () => Object.fromEntries(S.Es.map(E => { const map = doseMap(E); return [E, { at: map(pz(E), yCm(S.P.y)), axis: axisMeans(map) }]; }));
function withStandard(f) {  // f with the standard algorithm, from results that are already there; null if one is missing
  const keep = [used, wants, pending, guess, ALGO], last = [lastPrim, lastShare, lastContam, lastCal, seen], before = last.map(o => ({ ...o }));
  ALGO = ""; Object.assign(PAR, STANDARD); used = new Set(); wants = new Map(); pending = guess = false;
  const r = f(), complete = ![...wants.values()].some(u => u >= 1) && !pending && !guess;  // a missing coarse result (below 1) does not matter if the finer one is there
  [used, wants, pending, guess, ALGO] = keep; Object.assign(PAR, STANDARD, ALGO && JSON.parse(ALGO)); last.forEach((o, i) => { for (const k in o) delete o[k]; Object.assign(o, before[i]); });
  return complete ? r : null;
}
hooks.drawn = () => {  // after every drawing of the page: has the calculation finished?
  if (ALGO && !dragging && !wants.size && !pending && !guess) {
    if (!needed) { needed = (performance.now() - begun) / 1000; clearInterval(clock); }
    const own = resultsNow(), std = withStandard(resultsNow);
    effect = std && inOrder(S.Es).map(E => { const d = own[E].axis.map((v, i) => 100 * (v / std[E].axis[i] - 1)); return [E, std[E].at, own[E].at, Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length), Math.max(...d.map(Math.abs))]; });
  } else if (ALGO && needed) begin();  // another set-up
  views.forEach(show => show());
};

// ---- what is shown: time and state, below the sliders of a graph and at the top of the pop-up ----
function timeLine(host) {
  host.innerHTML = `<p class="tunetime"><span></span> <button type="button">${tr("calculate", "berechnen")}</button> <button type="button">${tr("standard values", "Standardwerte")}</button></p><p class="tunestate"></p>`;
  const [time, go, reset] = host.querySelector(".tunetime").children, state = host.querySelector(".tunestate");
  go.addEventListener("click", calculate); reset.addEventListener("click", standardValues);
  const show = () => {
    if (!host.isConnected || !host.closest("dialog").open) return;
    const changed = Object.keys(OWN).length, cells = cellsNow(), much = cells > MOST;
    time.innerHTML = much ? tr(`${Math.round(cells / 1e6)} million cells: too much memory, the limit is ${MOST / 1e6} million`, `${Math.round(cells / 1e6)} Millionen Zellen: zu viel Speicher, die Grenze liegt bei ${MOST / 1e6} Millionen`)
      : `${tr("Computing time about", "Rechenzeit etwa")} <b>${secondsText(timeOf(all()))}</b>${changed ? tr(`, with the standard values ${secondsText(timeOf(STANDARD))}`, `, mit den Standardwerten ${secondsText(timeOf(STANDARD))}`) : ""}`;
    go.disabled = much || ownText() === ALGO; reset.disabled = !changed && !ALGO;
    state.hidden = !ALGO;
    if (!ALGO) return;
    if (!needed) { state.textContent = `${tr("Calculating", "Berechnung läuft")}: ${Math.round((performance.now() - begun) / 1000)}\u00a0s`; return; }
    state.innerHTML = [`${ownText() !== ALGO ? tr("Last calculation, with other values, in", "Letzte Berechnung, mit anderen Werten, in") : tr("Calculated in", "Berechnet in")} ${secondsText(needed)}${effect ? tr(". Change against the standard values:", ". Änderung gegenüber den Standardwerten:") : ""}`,
      ...(effect || []).map(([E, a, b, rms, most]) => `${beamName(E)}: ${Number.isFinite(a) ? `${tr("dose at P", "Dosis bei P")} ${fx(a, 1)} → ${fx(b, 1)}\u00a0cGy, ` : ""}${tr("on the axis", "auf der Achse")} ${fx(rms, 2)}\u00a0% (rms), ${tr("at most", "höchstens")} ${fx(most, 2)}\u00a0%`)].join("<br>");
  };
  views.add(show); show();
  return show;
}
// sliders below a graph; redraw is called when one of its values has changed
function sliders(host, keys, redraw) {
  const box = document.createElement("div"); box.className = "tune";
  box.innerHTML = keys.map(k => `<label><span>${KNOB[k].name}</span><input type="range" data-k="${k}"><output></output></label>`).join("") + "<div></div>";
  host.append(box);
  const inputs = [...box.querySelectorAll("input")], place = (k, x) => { const o = KNOB[k]; return o.log ? 1000 * Math.log(x / o.min) / Math.log(o.max / o.min) : x; };
  for (const i of inputs) {
    const o = KNOB[i.dataset.k]; [i.min, i.max, i.step] = o.log ? [0, 1000, 1] : [o.min, o.max, o.step];
    i.addEventListener("input", () => setValue(i.dataset.k, o.log ? +(o.min * (o.max / o.min) ** (i.value / 1000)).toPrecision(2) : +i.value));
  }
  const show = k => { for (const i of inputs) { i.value = place(i.dataset.k, shownOf(i.dataset.k)); i.nextElementSibling.innerHTML = inUnit(i.dataset.k); } if (k === null || keys.includes(k)) redraw(); };
  views.add(show); show(); timeLine(box.lastElementChild);
}
// pop-up with all parameters
{
  const pop = $("tunepop"), list = $("tunelist"), line = $("tunetime"); let made = false;
  const open = () => {
    pop.showModal();
    if (made) return views.forEach(show => show());
    made = true;
    list.innerHTML = `<table class="small"><tr><th>${tr("parameter", "Parameter")}</th><th>${tr("value", "Wert")}</th><th>${tr("standard", "Standard")}</th><th>${tr("computing time", "Rechenzeit")}</th></tr>` + TUNE.map(([no, title, l]) => `<tr class="head"><th colspan="4">${no}. ${title}</th></tr>` + l.map(([k, name]) =>
      `<tr><td>${name}</td><td><input type="text" inputmode="decimal" data-k="${k}">${KNOB[k].unit && ` ${KNOB[k].unit}`}</td><td>${inUnit(k, STANDARD[k])}</td><td></td></tr>`).join("")).join("") + "</table>";
    const inputs = [...list.querySelectorAll("input")];
    for (const i of inputs) {
      i.addEventListener("change", () => { setValue(i.dataset.k, num(i.value)); i.value = fn(shownOf(i.dataset.k)); });
      i.addEventListener("keydown", e => { const s = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (s) { e.preventDefault(); setValue(i.dataset.k, shownOf(i.dataset.k) + s * KNOB[i.dataset.k].step); } });
    }
    const show = () => {
      if (!pop.open) return;
      const p = all(), t = timeOf(p);
      for (const i of inputs) {
        const k = i.dataset.k, own = k in OWN, row = i.closest("tr"), d = own ? t - timeOf({ ...p, [k]: STANDARD[k] }) : 0;
        if (i !== document.activeElement || i.dataset.v !== String(shownOf(k))) i.value = fn(shownOf(k));
        i.dataset.v = shownOf(k); row.classList.toggle("own", own); row.lastElementChild.textContent = own ? `${d < 0 ? "−" : "+"}${secondsText(Math.abs(d))}` : "";
      }
    };
    views.add(show); show(); timeLine(line);
  };
  $("tunelink").hidden = !NW;  // without background workers there is only the standard algorithm
  $("tunelink").addEventListener("click", open);
  $("solvelink").addEventListener("click", () => views.forEach(show => show()));  // the set-up may have changed since the last time
  pop.querySelector(".close").addEventListener("click", () => pop.close());
  // on the page itself: that it calculates with own values
  const own = $("ownalgo");
  own.addEventListener("click", e => { if (e.target.closest("a")) { e.preventDefault(); standardValues(); } });
  views.add(() => { own.hidden = !ALGO; if (ALGO && own.dataset.of !== ALGO) { own.dataset.of = ALGO; const n = Object.keys(JSON.parse(ALGO)).length; own.innerHTML = `${n} ${n > 1 ? tr("own parameters", "eigene Parameter") : tr("own parameter", "eigener Parameter")} · <a href="#">${tr("standard values", "Standardwerte")}</a>`; } });
}
return { chosen, sliders };
})();
