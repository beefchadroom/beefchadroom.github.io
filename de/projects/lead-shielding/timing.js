// Computing time of a run, estimated from its parameters: a sum of the operations that take the time, each with a weight fitted to measured runs
// (calc/timing.mjs -> timing-data.js). In seconds of the computer of the measurement; the page scales it with the runs it has made itself.
// p: parameters of the algorithm (PAR), kind: "prim", "other" or "contam", q: grid (false coarse, true fine, "ultra"), E: beam, st: layers
const gridOf = (p, kind, q) => (!q ? { min: 0.02, grow: 0.25, max: 0.15, dirs: p.photonDirs, ratio: 0.92 } : q === "ultra" ? { min: p.primMin, grow: p.primGrow, max: p.primMax, dirs: p.primDirs, ratio: p.primRatio }
  : kind === "contam" ? { min: p.contamMin, grow: p.contamGrow, max: p.contamMax, dirs: p.contamDirs, ratio: p.contamRatio } : { min: p.otherMin, grow: p.otherGrow, max: p.otherMax, dirs: p.photonDirs, ratio: p.otherRatio });
const levels = (from, to, ratio) => Math.ceil(Math.log(from / to) / -Math.log(ratio) - 1e-9) + 1;
const beamEnergies = (p, E) => (typeof E === "number" ? 1 : p.energies === STANDARD.energies ? BEAMS[E.split("@")[0]].w.length : placesOf(BEAMS[E.split("@")[0]], p.energies).findIndex(e => e >= BEAMS[E.split("@")[0]].curve.at(-1)[0]) + 1 || p.energies);
// an electron run: cells of its grid, and what is done with them
function cellsOf(p, kind, q, st, ssd = 100) {
  if (kind === "contam") st = [["aluminium", 0.15], ["air", 1.6], ["aluminium", 0.15], ["air", 1.45], ["aluminium", 0.15], ["air", Math.max(ssd - 55.5, 3.6) - 3.5], ...st];
  const g = gridOf(p, kind, q), N = slabs(st, g).length - 1, K = levels(20, p.lowest, g.ratio);
  return { N, K, Q: g.dirs, cells: N * K * g.dirs, mats: [...new Set(st.filter(l => l[0] && l[1] > 0).map(l => l[0]))] };
}
function electronWork(p, kind, q, E, st, ssd) {
  const { N, K, Q, mats } = cellsOf(p, kind, q, st, ssd), parts = mats.reduce((s, m) => s + Object.keys(MAT[m].comp).length, 0), own = Q !== 16 || p.lowest !== STANDARD.lowest || p.cut !== STANDARD.cut;
  const released = kind === "other" ? 0 : beamEnergies(p, E) * p.intervals * (typeof E === "number" ? 2 : 1) * (1 + 2 * p.startAngles);
  return [1, own ? parts : 0, own ? parts * Q * Q : 0, mats.length * K * Q ** 3 * (p.terms + 7), K * p.collisions * Q * Q, N * K * Q * Q, N * K * Q, N * K * Q * p.collisions, N * K * Q * p.bremsstrahlung, N * N * Q * p.points, N * released];
}
// the photons that are not primary: tables, first scattering, orders; then their electrons, and before them the run that records the bremsstrahlung
function photonWork(p, q, E, st, ssd) {
  const g = q ? { min: p.photonMin, grow: p.photonGrow, max: p.photonMax } : { min: 0.08, grow: 0.4, max: 1 }, N = slabs(st, g).length - 1, G = levels(20, p.photonLowest, p.photonRatio), D = p.photonDirs, mats = new Set(st.filter(l => l[0] && l[1] > 0).map(l => l[0])).size;
  const nE = beamEnergies(p, E), first = Math.max(Math.round(p.firstAngles / (q ? 1 : 2)), 1) * (typeof E === "number" ? 2 : 1), orders = 1 + Math.log(q ? p.seriesEnd : 0.01) / Math.log(0.3), el = cellsOf(p, "other", q, st, ssd);
  return [1, dotWork(COST.prim, electronWork(p, "prim", false, E, st, ssd)), dotWork(COST.prim, electronWork(p, "other", q, E, st, ssd)), nE * first * N * N, nE * first * N * D, G * p.nextAngles * D * D, mats * G * G * D * D, orders * N * G * G * D * D,
    G * (p.comptonIntervals + 2 * mats * p.pairIntervals * p.startAngles) * D * D, N * G * p.comptonIntervals * D * D, el.cells];
}
const dotWork = (c, w) => w.reduce((s, v, i) => s + v * c[i], 0);
const runTime = (p, kind, q, E, st, ssd) => (kind === "other" ? dotWork(COST.other, photonWork(p, q, E, st, ssd)) : dotWork(COST[kind], electronWork(p, kind, q, E, st, ssd)));
