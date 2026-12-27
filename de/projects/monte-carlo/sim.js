// The simulation at the top of the page: photon beam on a phantom of three layers. The first histories are followed in the
// page itself and drawn; then workers take over and the dose appears out of the noise.
const LAYERS = { water: ["water", "Wasser", [110, 170, 225]], lung: ["lung", "Lunge", [225, 190, 200]], bone: ["bone", "Knochen", [225, 205, 150]], lead: ["lead", "Blei", [95, 100, 110]], vacuum: ["vacuum", "Vakuum", [255, 255, 255]] };
const matName = m => tr(...LAYERS[m]), tint = m => LAYERS[m][2].map(v => 255 * 0.7 + 0.3 * v);
const ENERGY = [["Co", tr("cobalt-60", "Cobalt-60")], ["6X", "6 MV"], ["10X", "10 MV"], ["15X", "15 MV"]];
MCD.beam.Co = { name: "Co-60", w: [[1.17, 0.5], [1.33, 0.5]] };
const START = { d: [5, 10, 5], mats: ["water", "lung", "water"], w: 10, h: 30, E: "6X", electrons: true, ecut: 0.2, pcut: 0.05, dz: 0.2, n: 5e6, seed: 1, P: 5 };
const S = { ...START, d: [...START.d], mats: [...START.mats], tracks: true, relative: false };
const PGY = 160.218;  // MeV/g to pGy (1 MeV/g = 160.2 pGy)
const depthOf = () => S.d.reduce((a, b) => a + b, 0), layersOf = () => S.mats.map((m, i) => [m, S.d[i]]).filter(l => l[1] > 0);
const layerText = list => {  // "10 cm water, 3 cm lead and 5 cm water"; neighbours of the same material as one layer
  const o = []; for (const [m, d] of list) o.at(-1)?.[0] === m ? (o.at(-1)[1] += d) : o.push([m, d]);
  const t = o.map(([m, d]) => `${fn(+d.toFixed(2))} cm ${matName(m)}`); return t.length > 1 ? t.slice(0, -1).join(", ") + tr(" and ", " und ") + t.at(-1) : t[0];
};
const matAt = z => { let q = 0; for (const [m, d] of layersOf()) { q += d; if (z < q) return m; } return layersOf().at(-1)[0]; };
const TURBO = [[0.13572138, 4.6153926, -42.66032258, 132.13108234, -152.94239396, 59.28637943], [0.09140261, 2.19418839, 4.84296658, -14.18503333, 4.27729857, 2.82956604], [0.1066733, 12.64194608, -60.58204836, 110.36276771, -89.90310912, 27.34824973]];  // Turbo colour map (Mikhailov 2019)
const turbo = f => TURBO.map(c => 255 * Math.min(Math.max(c.reduceRight((s, q) => s * (0.05 + 0.9 * f) + q, 0), 0), 1));
const LUT = Array.from({ length: 256 }, (_, i) => turbo(i / 255));

// ---- running ----
const NWORK = typeof Worker === "function" ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2)) : 0;
const R = { id: 0, on: false, workers: [], parts: [], page: null, n: 0, sum: null, sq: null, tracks: [], curve: [], time: 0, since: 0 };
const tallyOf = () => ({ layers: layersOf().map(l => l[1]), dz: S.dz, half: S.h / 2, dx: S.h / 120, a: Math.min(1, S.w / 4) });
function reset() {
  R.id++; R.workers.forEach(w => w.terminate()); R.workers = []; R.parts = []; R.on = false; R.tracks = []; R.curve = []; R.time = 0; R.n = 0; anim.queue = []; anim.now = null; anim.then = null; player.on = false;
  const c = tallyOf(), rnd = Random(S.seed, 0), tally = Tally(c), rec = [];
  const T = Transport({ layers: layersOf(), half: S.h / 2 }, { electrons: S.electrons, ecut: S.ecut, pcut: S.pcut, trace: (...a) => rec.push(a) }, rnd, tally.score);
  R.page = { tally, beam: Beam(S.E, S.w, 100, rnd), T, rec }; R.cfg = c;
  R.sum = tally.sum; R.sq = tally.sq; buttons(); draw();
}
function one() {  // one history in the page, with its tracks
  const p = R.page; p.rec.length = 0; p.beam(p.T); p.tally.n++; p.tally.flush();
  R.tracks.push(track(p.rec)); if (R.tracks.length > 60) R.tracks.shift();
  merge(); return R.tracks.at(-1);
}
// segments with the time at which the particle passes them: all travel at almost the speed of light, so time = path length
function track(rec) {
  const at = new Map(), key = (x, y, z) => `${x.toFixed(6)},${y.toFixed(6)},${z.toFixed(6)}`, o = { seg: [], pts: [], end: 0, photons: 0 };
  for (const r of rec) {
    if (r[0] === "photon" || r[0] === "electron" || r[0] === "positron") {
      const [k, E, , x0, y0, z0, x, y, z] = r, t0 = at.get(key(x0, y0, z0)) ?? 0, t1 = t0 + Math.hypot(x - x0, y - y0, z - z0);
      if (!at.has(key(x, y, z))) at.set(key(x, y, z), t1);
      o.seg.push([k, z0, x0, z, x, t0, t1, E]); o.end = Math.max(o.end, Math.min(t1, t0 + 60));
    } else if (r[0] === "compton" || r[0] === "pair" || r[0] === "photo") o.pts.push([r[0], r[5], r[3], at.get(key(r[3], r[4], r[5])) ?? 0]);
  }
  return o;
}
function merge() {
  const list = [{ n: R.page.tally.n, sum: R.page.tally.sum, sq: R.page.tally.sq }, ...R.parts.filter(Boolean)];
  R.n = list.reduce((s, p) => s + p.n, 0);
  if (list.length === 1) { R.sum = list[0].sum; R.sq = list[0].sq; } else {
    const L = list[0].sum.length, a = new Float64Array(L), b = new Float64Array(L); for (const p of list) for (let i = 0; i < L; i++) { a[i] += p.sum[i]; b[i] += p.sq[i]; } R.sum = a; R.sq = b;
  }
  const q = R.curve.at(-1), nz = R.page.tally.nz; if (R.n && (!q || R.n > q.n * 1.12 || R.n >= S.n)) R.curve.push({ n: R.n, sum: R.sum.slice(0, nz), sq: R.sq.slice(0, nz) });  // for the uncertainty graph at any point
}
function start() {
  if (R.on) return;
  R.on = true; R.since = performance.now(); buttons();
  const id = R.id;
  if (!NWORK) { const go = () => { if (!R.on || R.id !== id) return; for (let i = 0; i < 300; i++) { R.page.rec.length = 0; R.page.beam(R.page.T); R.page.tally.n++; } R.page.tally.flush(); merge(); draw(); if (R.n >= S.n) return stop(); setTimeout(go, 0); }; return go(); }
  if (R.workers.length) { R.workers.forEach(w => w.terminate()); R.workers = []; }
  R.base = R.parts.slice();  // results from before a pause
  const left = S.n - R.n; if (left <= 0) return stop();
  for (let k = 0; k < NWORK; k++) {
    const w = new Worker("worker.js"), slot = R.parts.length; R.parts.push(null); R.workers.push(w);
    w.onmessage = e => { if (e.data.id !== R.id) return; R.parts[slot] = e.data; merge(); if (R.n > 3000) R.tracks = []; drawSoon(); if (R.n >= S.n) stop(); };
    w.postMessage({ id, stream: 1 + slot, seed: S.seed, E: S.E, w: S.w, ssd: 100, n: Math.floor(left / NWORK) + (k < left % NWORK ? 1 : 0), geo: { layers: layersOf(), half: S.h / 2 }, opt: { electrons: S.electrons, ecut: S.ecut, pcut: S.pcut }, tally: R.cfg });
  }
}
function stop() { if (R.on) R.time += performance.now() - R.since; R.on = false; R.workers.forEach(w => w.terminate()); R.workers = []; buttons(); draw(); }

// ---- results ----
const edge = k => R.page.tally.edges[k], mid = k => (edge(k) + edge(k + 1)) / 2;
const cellP = () => { const e = R.page.tally.edges; let k = 0; while (k < R.page.tally.nz - 1 && S.P >= e[k + 1]) k++; return k; };
const FEW = 10;  // fewer contributions: no uncertainty is given
const spread = (sum, sq, n) => (sum > 0 && n > 1 && sum * sum / sq >= FEW ? Math.sqrt(Math.max((n * sq / (sum * sum) - 1) / (n - 1), 0)) : NaN);  // relative standard deviation of the mean; sum^2 / sq: effective number of contributions
const sigma = i => spread(R.sum[i], R.sq[i], R.n);
const perFluence = (i, k, dx) => { const m = MCD.mat[matAt(mid(k))]; return m ? R.sum[i] / R.n * S.w * S.w / (2 * R.cfg.a * dx * (edge(k + 1) - edge(k)) * m.rho) * PGY : 0; };  // pGy cm2: dose per photon fluence at the surface
const axisDose = k => perFluence(k, k, 2 * R.cfg.a);

// ---- drawing ----
const anim = { queue: [], now: null, t: 0 };
let soon = false;
function drawSoon() { if (soon) return; soon = true; requestAnimationFrame(() => { soon = false; draw(); }); }
let top_ = 1;
const px = z => z / depthOf(), py = x => (x / S.h + 0.5);
function draw() {
  const c = $("dose"), W = c.width = Math.round(c.clientWidth * 1.5) || 900, H = c.height = Math.round(c.clientHeight * 1.5) || 300, g = c.getContext("2d"), y = R.page.tally, { nz, nx } = y;
  // material below, dose above it
  let q = 0; for (const [m, d] of layersOf()) { g.fillStyle = paint(tint(m)); g.fillRect(W * px(q), 0, W * px(d) + 1, H); q += d; }
  const D = new Float64Array(nz * nx), hits = []; for (let k = 0; k < nz; k++) for (let j = 0; j < nx; j++) { const v = R.n ? perFluence(nz + k * nx + j, k, R.cfg.dx) : 0; D[k * nx + j] = v; if (v > 0) hits.push(v); }
  let max = 0; for (let k = 0; k < nz; k++) max = Math.max(max, axisDose(k) * (1 - Math.min(2 * (sigma(k) || 1), 0.9)));  // highest value that is not just noise
  if (R.n < 1000 && hits.length) { hits.sort((a, b) => a - b); max = Math.max(max, hits[Math.floor(hits.length * 0.8)]); }
  top_ = max || 1;
  const im = g.createImageData(nz, nx); let z = 0;
  const base = Array.from({ length: nz }, (_, k) => tint(matAt(mid(k))));
  for (let j = 0; j < nx; j++) for (let k = 0; k < nz; k++, z += 4) {
    const f = Math.min(D[k * nx + j] / top_, 1), col = LUT[Math.round(255 * f)], a = f > 0 ? (0.25 + 0.75 * f) * Math.min(f / 0.05, 1) : 0, b = base[k];
    im.data[z] = b[0] * (1 - a) + a * col[0]; im.data[z + 1] = b[1] * (1 - a) + a * col[1]; im.data[z + 2] = b[2] * (1 - a) + a * col[2]; im.data[z + 3] = 255;
  }
  const s = draw.small ??= document.createElement("canvas"); s.width = nz; s.height = nx; s.getContext("2d").putImageData(im, 0, 0);
  g.imageSmoothingEnabled = false; { let k = 0; for (const [, d] of layersOf()) { const a = k; while (k < nz && mid(k) < edge(a) + d) k++; g.drawImage(s, a, 0, k - a, nx, W * px(edge(a)), 0, W * px(d), H); } }
  g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 1; q = 0; for (const [, d] of layersOf().slice(0, -1)) { q += d; g.beginPath(); g.moveTo(W * px(q), 0); g.lineTo(W * px(q), H); g.stroke(); }
  drawTracks();
  $("ball").style.left = `${100 * px(S.P)}%`;
  depthGraph(); convergence(); readout();
  $("smax").textContent = R.n ? fx(top_, top_ < 10 ? 2 : 1) : "–";
}
function drawTracks() {
  const c = $("tracks"), W = c.width = Math.round(c.clientWidth * 2) || 900, H = c.height = Math.round(c.clientHeight * 2) || 300, g = c.getContext("2d");
  if (!S.tracks) return;
  g.lineCap = "round";
  const one = (t, until, alpha) => {
    g.globalAlpha = alpha;
    for (const kind of ["photon", "electron", "positron"]) {
      g.strokeStyle = kind === "photon" ? "#000" : COL[kind]; g.lineWidth = kind === "photon" ? 1.6 : 2.6; g.beginPath();
      for (const [k, z0, x0, z, x, t0, t1] of t.seg) { if (k !== kind || t0 > until) continue; const f = t1 > until ? (until - t0) / (t1 - t0) : 1; g.moveTo(W * px(z0), H * py(x0)); g.lineTo(W * px(z0 + f * (z - z0)), H * py(x0 + f * (x - x0))); }
      g.stroke();
    }
    g.fillStyle = "#fff"; g.strokeStyle = "#000"; g.lineWidth = 1.6;
    for (const [, z, x, t0] of t.pts) if (t0 <= until) { g.beginPath(); g.arc(W * px(z), H * py(x), 5, 0, 7); g.fill(); g.stroke(); }
  };
  const n = R.tracks.length; R.tracks.forEach((t, i) => { if (t !== anim.now) one(t, Infinity, Math.max(0.12, 1 - (n - 1 - i) / 20)); });
  if (anim.now) one(anim.now, anim.t, 1);
  g.globalAlpha = 1;
}
// the first histories one after the other, then faster and faster, then the workers
const player = loop(dt => {
  if (!anim.now) { if (!anim.queue.length) { player.on = false; return; } const n = anim.queue.shift(); for (let i = 1; i < n; i++) one(); anim.now = one(); anim.t = 0; anim.v = Math.max(18, 14 * Math.sqrt(n)); draw(); }
  anim.t += dt * anim.v; drawTracks();
  if (anim.t > anim.now.end + 2) { anim.now = null; drawTracks(); if (!anim.queue.length) { player.on = false; if (anim.then) { const f = anim.then; anim.then = null; f(); } } }
});
player.seen = true;
function play(list, then) { stop(); anim.queue = list; anim.now = null; anim.then = then || null; if (calm()) { list.forEach(n => { for (let i = 0; i < n; i++) one(); }); draw(); anim.queue = []; return then?.(); } player.on = true; }

const GRAPH = { W: 1000, H: 250, x0: 0, y0: 8, h: 196 };
function nice(v) { const p = 10 ** Math.floor(Math.log10(v)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(q => q * p).find(q => q >= v * 0.999); }
const depthTicks = L => (L > 10 ? { step: 5, minor: 1 } : L > 4 ? { step: 1, minor: 0.5 } : L > 1.5 ? { step: 0.5, minor: 0.1 } : { step: 0.2, minor: 0.1 });
function depthGraph() {
  const beam = `${ENERGY.find(e => e[0] === String(S.E))?.[1] ?? S.E}`, field = `${fn(S.w)} × ${fn(S.w)} cm²`, off = S.electrons ? "" : tr(", electron transport switched off", ", Elektronentransport ausgeschaltet");
  $("ddtitle").textContent = tr(`Dose on the central axis as a function of depth, for a ${beam} photon beam, ${field}, in ${layerText(layersOf())}, calculated with ${big(R.n)} ${R.n === 1 ? "history" : "histories"}${off}`, `Dosis auf der Zentralachse in Abhängigkeit von der Tiefe, für einen ${beam.replace(" ", "-")}-Photonenstrahl, ${field}, in ${layerText(layersOf())}, berechnet mit ${big(R.n)} ${R.n === 1 ? "Historie" : "Historien"}${off}`);
  const host = $("ddgraph"), W = Math.max(host.clientWidth, 300) || 1000, nz = R.page.tally.nz, L = depthOf(), D = Array.from({ length: nz }, (_, k) => (R.n ? axisDose(k) : 0)), top = nice(Math.max(top_ * 1.1, 0.01)), dec = 10 ** Math.floor(Math.log10(top)), step = [0.1, 0.2, 0.5, 1, 2].map(q => q * dec).find(s => top / s <= 8.01);
  R.old = D;
  let q = 0, back = ""; for (const [m, d] of layersOf()) { back += `<rect x="${W * px(q)}" y="${GRAPH.y0}" width="${W * px(d)}" height="${GRAPH.h}" fill="${paint(tint(m))}" fill-opacity="0.6"/>`; q += d; }
  const f = frame({ x0: 0, y0: GRAPH.y0, w: W, h: GRAPH.h, x: { a: 0, b: L, ...depthTicks(L) }, y: { a: 0, b: top, step, none: true }, back, xlab: tr("depth (cm)", "Tiefe (cm)") });
  let s = f.s; for (let v = 0; v <= top * 1.0001; v += step) s += `<text x="-6" y="${f.y(v) + 4}" text-anchor="end">${fn(+v.toFixed(3))}</text>`;
  s += `<text transform="translate(-44 ${GRAPH.y0 + GRAPH.h / 2}) rotate(-90)" text-anchor="middle" font-size="13">${"D/Φ (pGy cm²)"}</text>`;
  if (before) s += f.line(before.pts.filter(p => p[0] <= L).map(([a, b]) => [a, b > top ? NaN : b]), "#8a8a8a", 'stroke-width="1.6"');
  if (R.n) {
    let bars = "", dots = ""; const r = Math.max(Math.min(2.4, W * px(S.dz) / 3), 1.2);
    D.forEach((v, k) => { if (!(v > 0)) return; const e = v * (sigma(k) || 0), x = f.x(mid(k)), a = Math.min(v + e, top), b = Math.max(v - e, 0); if (v <= top) dots += `<circle cx="${x.toFixed(1)}" cy="${f.y(v).toFixed(1)}" r="${r.toFixed(1)}"/>`; if (b < top) bars += `M${x.toFixed(1)} ${f.y(a).toFixed(1)}V${f.y(b).toFixed(1)}`; });
    s += `<path d="${bars}" stroke="#000" stroke-width="1"/>${dots}`;
  }
  const z = mid(cellP()), v = R.n ? D[cellP()] : 0; if (v > 0 && v <= top) s += `<circle cx="${f.x(z)}" cy="${f.y(v)}" r="5" fill="#fff" stroke="#000" stroke-width="1.8"/>`;
  s += legend(W - 250, GRAPH.y0 + 10, [[tr("dose on the axis ± 1 standard deviation", "Dosis auf der Achse ± 1 Standardabw."), "dot", "#000"], ...(before ? [[before.name, "line", "#8a8a8a"]] : [])], 240).replace(/<text /g, '<text font-size="11" ');
  host.innerHTML = `<svg viewBox="0 0 ${W} ${GRAPH.H}" width="${W}" height="${GRAPH.H}" font-family="Arial, Helvetica, sans-serif" font-size="12" overflow="visible">${s}</svg>`;
}
function convergence() {  // relative uncertainty at the point against the number of histories
  $("convtitle").textContent = tr(`Uncertainty of the dose at ${fx(mid(cellP()), 1)} cm depth, as a function of the number of histories N, for the set-up above`, `Unsicherheit der Dosis in ${fx(mid(cellP()), 1)} cm Tiefe in Abhängigkeit von der Zahl der Historien N, für den Aufbau oben`);
  const nmax = Math.max(S.n, 1e5), f = frame({ x0: 52, y0: 10, w: 352, h: 244, x: { a: 100, b: 10 ** Math.ceil(Math.log10(nmax)), log: true }, y: { a: 0.1, b: 100, log: true }, xlab: tr("number of histories N", "Zahl der Historien N"), ylab: tr("uncertainty (%)", "Unsicherheit (%)") }), i = cellP(), p = R.curve.map(q => [q.n, 100 * spread(q.sum[i], q.sq[i], q.n)]).filter(q => q[0] >= 100 && q[1] < 100);
  let s = f.s; const e = p.at(-1);
  if (e) { const at = n => [n, e[1] * Math.sqrt(e[0] / n)], X = geo(100, 10 ** Math.ceil(Math.log10(nmax)), 120).map(at).map(([a, b]) => [a, b > 100 || b < 0.1 ? NaN : b]); s += f.line(X, COL.electron, DASH) + p.map(([a, b]) => (b >= 0.1 ? `<circle cx="${f.x(a)}" cy="${f.y(b)}" r="2.4"/>` : "")).join(""); }
  s += legend(262, 18, [[tr("simulation", "Simulation"), "dot", "#000"], ["1/√N", "dash", COL.electron]], 132);
  $("conv").innerHTML = s;
}
function readout() {
  const i = cellP(), v = R.n ? axisDose(i) : 0, s = sigma(i), t = R.time + (R.on ? performance.now() - R.since : 0), abs = v * s, d = abs > 0 ? Math.min(Math.max(1 - Math.floor(Math.log10(abs)), 0), 4) : 2;
  $("result").innerHTML = `<div>${tr("histories", "Historien")}: <b>${big(R.n)}</b>${R.on ? `<span class="h">${big(Math.round((R.n) / Math.max(t, 1)) * 1000)} ${tr("per second", "pro Sekunde")}</span>` : t > 0 ? `<span class="h">${fx(t / 1000, 1)} s</span>` : ""}</div>` +
    `<div>D/Φ (<span class="ballsym"></span>) = ${v > 0 ? (s ? `<b>${fx(v, d)}</b> ± ${fx(abs, d)} pGy cm²<span class="h">(${fx(100 * s, s < 0.1 ? 1 : 0)} %)</span>` : `<b>${fx(v, 0)}</b> pGy cm²<span class="h">${tr("too few histories for an uncertainty", "zu wenige Historien für eine Unsicherheit")}</span>`) : "–"}</div>`;
}

// ---- operation ----
function buttons() { $("run").textContent = R.on ? tr("pause", "Pause") : R.n >= S.n ? tr("finished", "fertig") : tr("run", "Start"); $("run").disabled = !R.on && R.n >= S.n; $("one").disabled = $("hundred").disabled = R.on; }
let before = null;  // grey line: result of the set-up before the last change; for an example the same beam in water only (with electron transport)
function reference(a) {  // stored results: mc-curves.js (field 3 x 3 cm2), mc-solver.js (10 x 10 cm2)
  const w = a.dataset.ref; if (!w) return null;
  const c = w === "3" ? MCC.lung[3].water.map((v, i) => [(i + 0.5) * MCC.dz, v]) : MCS.water[S.E].mc.map((v, i) => [(MCS.water.bin[i] + MCS.water.bin[i + 1]) / 2, v]);
  return { name: S.electrons ? tr("water only, same beam", "nur Wasser, gleicher Strahl") : tr("with electron transport", "mit Elektronentransport"), pts: c };
}
function changed(example = null) {
  document.querySelectorAll("[data-example]").forEach(b => b.classList.toggle("now", b === example)); $("example").innerHTML = example ? $(example.dataset.text).innerHTML : "";
  before = example ? reference(example) : R.n > 2e5 ? { name: tr("before the last change", "vor der letzten Änderung"), pts: Array.from({ length: R.page.tally.nz }, (_, k) => [mid(k), R.old[k]]) } : null;
  names(); reset(); play([1, 1, 5], start);
}
const short = v => fn(+v.toFixed(2)) + (Number.isInteger(+v.toFixed(2)) ? (DE ? ",0" : ".0") : "");
function names() {  // boxes above the layers; pushed apart where they would overlap
  const L = depthOf(), W = $("names").clientWidth || 1000, need = Math.min(W / 3.05, W < 600 ? 70 : 158); let q = 0; const at = [];
  for (let i = 0; i < 3; i++) { const h = $("h" + i), d = S.d[i]; at.push(W * (q + d / 2) / L); h.style.left = `calc(${100 * q / L}% + 4px)`; h.style.width = `calc(${100 * d / L}% - 8px)`; h.hidden = !d; $("t" + i).value = short(d); $("m" + i).value = S.mats[i]; q += d; }
  at[0] = Math.max(at[0], need / 2); at[1] = Math.max(at[1], at[0] + need); at[2] = Math.max(at[2], at[1] + need); at[2] = Math.min(at[2], W - need / 2); at[1] = Math.min(at[1], at[2] - need); at[0] = Math.min(at[0], at[1] - need);
  for (let i = 0; i < 3; i++) $("n" + i).style.left = `${at[i]}px`;
  $("w").value = fx(S.w, 1); $("pw").value = fx(S.h, 1); $("wline").style.height = `${100 * S.w / S.h}%`;
  document.querySelectorAll("[data-s]").forEach(e => { if (e.type === "checkbox") e.checked = S[e.dataset.s]; else if (e.type === "radio") e.checked = e.value === S[e.dataset.s]; else e.value = S[e.dataset.s]; });
}
{
  for (let i = 0; i < 3; i++) {
    $("m" + i).append(...Object.keys(LAYERS).map(m => el("option", { value: m, textContent: matName(m) })));
    $("m" + i).addEventListener("change", e => { S.mats[i] = e.target.value; changed(); });
    $("t" + i).addEventListener("change", e => { const v = num(e.target.value); const old = S.d[i]; if (v >= 0 && v <= 40) S.d[i] = Math.round(v * 1000) / 1000; if (!(depthOf() >= 0.5) || depthOf() > 60) S.d[i] = old; S.P = Math.min(S.P, depthOf() * 0.999); changed(); });
  }
  $("w").addEventListener("change", e => { const v = num(e.target.value); if (v >= 1 && v <= 40) { S.w = v; S.h = Math.max(S.h, Math.ceil(v * 1.2)); } changed(); });
  $("pw").addEventListener("change", e => { const v = num(e.target.value); if (v >= S.w * 1.1 && v <= 60) S.h = v; changed(); });
  $("energies").innerHTML = ENERGY.map(([k, n]) => `<label><input type="radio" name="energy" value="${k}" data-s="E"> ${n}</label>`).join("");
  document.querySelectorAll("[data-s]").forEach(e => e.addEventListener("change", () => {
    const k = e.dataset.s;
    if (k === "tracks") { S.tracks = e.checked; return drawTracks(); }
    S[k] = e.type === "checkbox" ? e.checked : typeof START[k] === "number" ? +e.value || START[k] : e.value;
    if (k === "n") { const more = S.n > R.n; buttons(); convergence(); return more && R.n ? (stop(), start()) : null; }
    changed();
  }));
  $("one").addEventListener("click", () => play([1]));
  $("hundred").addEventListener("click", () => play([100]));
  $("run").addEventListener("click", () => { if (R.on) stop(); else { anim.queue = []; anim.now = null; player.on = false; start(); } });
  $("again").addEventListener("click", () => { reset(); });
  for (const area of [$("bar"), $("ddgraph")]) {  // the point can be moved in the picture and in the graph
    const move = e => { const b = area.getBoundingClientRect(); S.P = Math.min(Math.max((e.clientX - b.left) / b.width, 0), 0.9999) * depthOf(); $("ball").style.left = `${100 * px(S.P)}%`; depthGraph(); convergence(); readout(); };
    area.addEventListener("pointerdown", e => { area.setPointerCapture(e.pointerId); move(e); area.onpointermove = move; }); for (const t of ["pointerup", "pointercancel"]) area.addEventListener(t, () => (area.onpointermove = null));
  }
  { const c = $("cbar"), g = c.getContext("2d"); c.width = 200; c.height = 1; for (let i = 0; i < 200; i++) { g.fillStyle = paint(turbo(i / 199)); g.fillRect(i, 0, 1, 1); } }
  // examples: set-ups to load
  document.querySelectorAll("[data-example]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); Object.assign(S, START, { tracks: S.tracks }, JSON.parse(a.dataset.example)); S.d = [...S.d]; S.mats = [...S.mats]; changed(a); if (!a.closest(".panel")) scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" }); }));
  addEventListener("resize", () => { names(); drawSoon(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && R.on) { stop(); R.resume = true; } else if (!document.hidden && R.resume) { R.resume = false; start(); } });
  { const a = document.querySelector('[data-text="ex-lung"]'); Object.assign(S, JSON.parse(a.dataset.example)); S.d = [...S.d]; S.mats = [...S.mats]; a.classList.add("now"); $("example").innerHTML = $("ex-lung").innerHTML; before = reference(a); }  // set-up at the start
  names(); reset(); play([1, 1, 1, 1, 5, 20, 70], start);
}
