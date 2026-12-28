// Three layers, each material chosen from materials.js or "gap" (empty). One bar per active energy.
// Beam geometry (editable under "Beam spread"): point source at distance sad from the isocentre,
// phantom surface at ssd from the source, field width defined at the isocentre; z = depth from the surface.
// parallel: idealised beam without divergence and without inverse square.
const GEO = { linac: "versa", sad: 100, ssd: 100, parallel: false };
const LINACS = {
  versa: { name: "Elekta Versa HD (Agility)", sad: 100 },
};
// Calibration (measured, editable under the reference name): cgy per MU in water at the reference depth.
// SSD setup (sad: 0): source-surface distance ssd, field defined at the surface.
// Isocentric setup (sad > 0): isocentre at the reference depth, ssd = sad - depth, field defined at the isocentre.
// depth "dmax": depth of the dose maximum, found per energy. Evaluated with the full model, independent of the switches.
const REF = { method: "s100d10", sad: 0, ssd: 100, depth: 10, field: 10, cgy: 1 };
const METHODS = {
  s100d10: { name: "S100D10", sad: 0, ssd: 100, depth: 10, field: 10 },
  sad100d10: { name: "SAD100D10", sad: 100, depth: 10, field: 10 },
  s100dmax: { name: "S100Dmax", sad: 0, ssd: 100, depth: "dmax", field: 10 },
  sad100dmax: { name: "SAD100Dmax", sad: 100, depth: "dmax", field: 10 },
};

// P: depth z in cm, lateral position y as fraction of the bar height (0 top, 1 bottom)
const S = { beam: 10, phantom: 30, MU: Object.fromEntries(["6X", "10X", "15X", 6, 10, 15].map(E => [E, 100])), spectrum: true, Es: ["15X", "10X"], d: [10, 0.75, 5], mats: ["water", "lead", "water"], primary: true, head: true, contam: false, scatter: true, secondary: true, electrons: true, gradient: false, P: { z: 13.05, y: 0.5, fixed: true, at: {} } };  // P.fixed: P stays at the dose maximum behind the lead (at: per energy) until it is moved
let LMAX = 18, YMAX = 30, dragging = false, moving = false, hover = null; // drawn length: total thickness, frozen while dragging

const $ = id => document.getElementById(id);
// language: the German pages (/de/) set lang="de"; numbers then use a decimal comma
const DE = document.documentElement.lang === "de";
const tr = (en, de) => (DE ? de : en);
const fx = (v, d) => (DE ? v.toFixed(d).replace(".", ",") : v.toFixed(d));
const fn = v => (DE ? String(v).replace(".", ",") : String(v));
// beams: keys of beams.js (spectra) or a single photon energy in MeV; keyOf: of a nominal energy, by the switch "photon spectrum"
const keyOf = v => (S.spectrum ? v + "X" : +v);
const beamOf = v => (v in BEAMS ? v : +v), beamName = E => (typeof E === "number" ? `${E} MeV` : BEAMS[E].name);
// what enters the phantom for the switches: direct and head-scattered photons of a field of width w (cm at 100 cm), see photonsOf;
// null: none of them. Monoenergetic photons have no head.
const wide = (E, w) => (typeof E === "number" || Math.abs(w - 10) < 1e-6 ? E : `${E}@${+w.toFixed(3)}`), nominal = id => (typeof id === "number" ? id : id.split("@")[0]);
const incident = (E, w = S.beam) => (typeof E === "number" ? (S.primary ? E : null) : S.head ? (S.primary ? wide(E, w) : `${E}@${+w.toFixed(3)}-`) : S.primary ? E + "@0" : null);
const scattering = E => (typeof E === "number" ? E : S.head ? wide(E, S.beam) : E + "@0");  // the photons that scatter in the phantom
const withContam = E => S.contam && S.electrons && typeof E !== "number" && GEO.ssd >= 60;
const inOrder = Es => [...Es].sort((a, b) => (typeof a === "number") - (typeof b === "number") || parseFloat(a) - parseFloat(b));
const matName = k => (DE ? { water: "Wasser", lead: "Blei" }[k] : null) ?? MAT[k].name;

function stack() {
  return S.mats.map((m, i) => [m === "gap" ? null : m, S.d[i]]);
}

// Energy deposited per gram per incident fluence at depth z (MeV cm2/g), for the chosen interactions.
function perFluence(E, z, st, terms, ssd = GEO.ssd) {
  const here = materialAt(z, st);
  if (!here) return NaN;
  const invsq = GEO.parallel ? 1 : (100 / (ssd + z)) ** 2;  // fluence per source strength, normalised at 100 cm
  let d = 0;
  if (terms.primary) for (const [e, share] of photonsOf(E)) d += share * invsq * Math.exp(-pathAt(e, z, st)) * e * MAT[here].men[e];
  return d;
}

// ---- results: every depth dose is computed in stages, coarse to fine, and kept ----
// Everything is computed in background workers, which stay alive. Every energy has one worker per stage and kind of photons: all stages start together, the coarsest
// unfinished one runs at full speed, the finer ones at a small share of the time until it is their turn.
// get() returns the best result that exists and notes what is still wanted; null: nothing yet.
const NW = typeof Worker === "function", SHARES = [1, 0.15, 0.05];  // share of the time by place in the queue
let used = new Set();  // stages of the results in the dose shown (index in stages, -1: none yet)
let wants = new Map(), pending = false, guess = false;  // wanted since the last draw: job => urgency; pending: the dose is not complete yet; guess: it is estimated from an earlier result
function get(E, st, ssd, sc) {
  const ready = q => ddReady(E, st, ssd, GEO.parallel, q, sc), stages = sc ? [false, true] : [false, true, "ultra"];
  const best = stages.findLastIndex(ready); used.add(best);  // once a finer one is there, only the coarse one is still made: the basis while dragging
  stages.forEach((q, i) => { if (!ready(q) && (i > best || !i) && !(ALGO && !sc && i === 1)) wants.set(JSON.stringify([E, st, ssd, GEO.parallel, q, sc]), i + (sc?.contam ? 0.3 : sc ? 0.5 : 0)); });
  for (const q of [...stages].reverse()) if (ready(q)) return depthDose(E, st, ssd, GEO.parallel, q, sc);
  return NW ? null : depthDose(E, st, ssd, GEO.parallel, false, sc);
}
const workers = {};  // by energy, stage and kind: { w, key: running job or null, share }
const hooks = {};  // for a changed algorithm (tune.js): drawn() after every drawing, ran(job, ms, cold) after every calculation
// parameters of the algorithm as text, "" for the standard one: new workers get them, and the results are kept apart from those of other algorithms
function setAlgorithm(text) {
  clearTimeout(timer); timer = null;
  for (const k in workers) { workers[k].w.terminate(); delete workers[k]; }
  ALGO = text; Object.assign(PAR, STANDARD, text ? JSON.parse(text) : null);
  Object.assign(GRID.ultra, gridOf(PAR, "prim", "ultra")); Object.assign(GRID.fine, gridOf(PAR, "other", true)); Object.assign(GRID.coarse, gridOf(PAR, "prim", false));
  drawSoon();
}
let timer = null, jobs = 0;
function start(slot, key, share) {
  const cold = !workers[slot], o = (workers[slot] ??= { w: new Worker("dd-worker.js", { name: ALGO }), key: null, share: 1 }), job = JSON.parse(key).map(v => v ?? undefined), id = ++jobs;
  o.key = key; o.share = share;
  o.w.onmessage = ({ data }) => {
    if (data.id !== id) return;  // dropped meanwhile
    o.key = null;
    ddStore(...job, data.dd);
    hooks.ran?.(job, data.ms, cold);
    if (dragging) basis(job, data.dd);
    drawSoon();
  };
  o.w.postMessage({ job, id, share });
}
function work() {
  if (!NW || timer) return;
  timer = setTimeout(() => {
    timer = null;
    const list = [...wants].filter(([key]) => !dragging || JSON.parse(key)[4] === false).sort((a, b) => a[1] - b[1]);  // while dragging only the coarse ones
    const levels = [...new Set(list.map(l => Math.floor(l[1])))], first = new Set();
    for (const [key, u] of list) {
      const [E, layers, , , q, sc] = JSON.parse(key), slot = [nominal(E), q, sc?.contam ? "contam" : !!sc, ...(layers.length === 1 ? ["reference"] : [])].join(), o = workers[slot], share = SHARES[levels.indexOf(Math.floor(u))];
      if (o?.key === key) { first.add(slot); if (o.share !== share) o.w.postMessage({ share: (o.share = share) }); continue; }
      // a job that nobody waits for any more gives way; while dragging the coarse ones finish, they are the basis
      if (first.has(slot) || (o?.key && ((q === false && dragging) || wants.has(o.key)))) continue;
      first.add(slot); start(slot, key, share);
    }
    // unneeded jobs that no new one has replaced
    for (const o of Object.values(workers)) if (o.key && !wants.has(o.key) && o.share !== 0.02 && JSON.parse(o.key)[4] !== false) o.w.postMessage({ share: (o.share = 0.02) });
    // the coarse worker of each energy fills its tables once, ready for dragging
    for (const E of S.Es) if (!workers[[E, false, false].join()]) start([E, false, false].join(), JSON.stringify([incident(E) ?? E, stack(), GEO.ssd, GEO.parallel, false]), 1);
  }, dragging ? 0 : 30);
}
// at most one redraw per frame while something is dragged
let drawPending = false, owed = 0;  // owed: bars still to be redrawn; while dragging one bar per frame, in turn
function drawSoon() {
  owed = S.Es.length;
  if (drawPending) return;
  drawPending = true;
  const frame = () => {
    draw();
    drawPending = dragging && --owed > 0;
    if (drawPending) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
let turn = 0;

// Reference point [ssd, depth] for energy E; "dmax" is the maximum of the full-model depth dose in water.
const refScat = (ssd = REF.ssd) => ({ w: REF.field, sad: REF.sad || ssd, H: 15, c: true, s: true });  // reference phantom 30 cm wide
const DMAX = { ...CALIB.dmax };
// contaminant electrons of the reference field at shallow depths; null: not known yet
function refContam(E, st, ssd, depth = 0) {
  if (typeof E === "number" || depth > 8 || ssd < 60) return () => 0;
  const dc = get(E, st, ssd, { contam: true });
  return dc && (z => ddAtY(dc, z, 0, REF.field / 2 * (ssd + z) / (REF.sad || ssd)));
}
function refPoint(E) {  // null: not known yet
  let depth = REF.depth;
  if (depth === "dmax") {
    const ssd = REF.sad ? REF.sad - 3 : REF.ssd, key = [E, ssd, REF.field, REF.sad, GEO.parallel].join();
    if (!DMAX[key]) {
      const st = [["water", 30]], id = wide(E, REF.field * 100 / (REF.sad || ssd)), dd = get(id, st, ssd, undefined), ds = get(id, st, ssd, refScat(ssd)), c = refContam(E, st, ssd);
      if (!dd || !ds || !c) return null;
      const at = j => { const z = (dd.edges[j] + dd.edges[j + 1]) / 2; return dd.D[j] + ddLin(ds, z) + c(z); };
      let best = 0;
      for (let j = 1; j < dd.N; j++) if (at(j) > at(best)) best = j;
      DMAX[key] = Math.round((dd.edges[best] + dd.edges[best + 1]) / 2 * 100) / 100;
    }
    depth = DMAX[key];
  }
  return [REF.sad ? REF.sad - depth : REF.ssd, depth];
}
// MeV cm2/g per MU at the reference, full model (all photons, electron transport, the reference field width).
// The standard references are stored (calib.js, written by calc/calibration.mjs); others are computed.
const lastCal = {};
function calibration(E) {
  const rp = refPoint(E);
  if (rp) {
    const [ssd, depth] = rp, stored = CALIB.cal[[E, ssd, depth, REF.field, REF.sad, GEO.parallel].join()];
    if (stored && !ALGO) return (lastCal[E] = stored / REF.cgy);  // a changed algorithm calculates its own reference point
    const st = [["water", depth + 10]], id = wide(E, REF.field * 100 / (REF.sad || ssd)), dd = get(id, st, ssd, undefined), ds = get(id, st, ssd, refScat(ssd)), c = refContam(E, st, ssd, depth);
    if (dd && ds && c) {
      const h = GEO.parallel ? REF.field / 2 : REF.field / 2 * (ssd + depth) / (REF.sad || ssd);
      return (lastCal[E] = (ddAtY(dd, depth, 0, h) + ddLin(ds, depth) + c(depth)) / REF.cgy);
    }
  }
  pending = true;
  return lastCal[E] ?? NaN;
}

// Beam half-width at depth z: width set at the isocentre (sad), diverging from the point source.
const halfBeam = z => (GEO.parallel ? S.beam / 2 : S.beam / 2 * (GEO.ssd + z) / GEO.sad);

// Dose to the local medium at depth z, lateral y (cm from the central axis) in cGy for S.MU[E] monitor units.
// Primary photons exist only inside the beam; scattered ones also outside, depending on beam and phantom width.
const barScat = () => ({ w: S.beam, sad: GEO.sad, H: S.phantom / 2, c: S.scatter, s: S.secondary });
const isCoarse = () => S.electrons && (dragging || !S.Es.every(E => incident(E) === null || ddReady(incident(E), stack(), GEO.ssd, GEO.parallel, ALGO ? "ultra" : true)));

// The last computed results are kept: until the new ones are there (and while dragging) they are carried over to the new
// layers: at the same distance from the front of the layer (build-up), close to its end at the same distance from the end (backscatter).
const lastPrim = {}, lastShare = {}, lastContam = {};
const primKind = () => [S.primary, S.head].join();
const matKey = st => st.map(l => l[0]).join();
function oldDepth(old, st, z) {  // the depth in the old layers that corresponds to z in the new ones
  let top = 0, to = 0, i = 0;
  while (i < st.length - 1 && z >= top + st[i][1]) { top += st[i][1]; to += old[i++][1]; }
  const t = st[i][1], t0 = old[i][1], x = Math.min(z - top, t), b = Math.min(1, t / 3, t0 / 3);
  return to + (t - x < b ? t0 - (t - x) : Math.min(x, t0 - b));
}

const depthPath = (E, z, st) => -Math.log(photonsOf(E).reduce((s, [e, share]) => s + share * Math.exp(-pathAt(e, z, st)), 0));  // spectrum: from the transmitted share
function pathAt(E, z, st) {  // mean free paths from the surface to depth z for the photon energy E
  let path = 0, top = 0;
  for (const [m, t] of st) { if (m) path += MAT[m].rho * muTot(m, E) * Math.min(Math.max(z - top, 0), t); top += t; }
  return path;
}
const usable = (E, st) => NW && lastPrim[E] && lastPrim[E].kind === primKind() && lastPrim[E].parallel === GEO.parallel && matKey(lastPrim[E].st) === matKey(st);
// primary dose with electron transport as (z, y, beam half-width) => dose; without a result (dd) for these layers: the last
// one at the corresponding depth, times the ratio of the doses without electron transport
function primary(E, st, dd) {
  if (dd) return (z, y, h) => ddAtY(dd, z, y, h);
  const P0 = lastPrim[E];
  let ez = NaN, eo = 0, ef = 0;
  return (z, y, h) => {
    if (z !== ez) { ez = z; eo = oldDepth(P0.st, st, z); ef = perFluence(incident(E), z, st, { primary: true }) / perFluence(P0.src, eo, P0.st, { primary: true }, P0.ssd); }
    return ef * ddAtY(P0.dd, eo, y, h);
  };
}
// grid of a result (0 coarse, 1 fine, 2 finest), from its number of slabs: for estimates made from the last results
const stageOf = (st, dd) => (dd.stage ??= ["coarse", "fine", "ultra"].findIndex(q => slabs(st, GRID[q]).length - 1 === dd.N));
const shareKind = () => [S.mats, S.head, S.scatter, S.secondary, S.electrons].join();
const shareOf = ds => ({ at: z => (S.electrons ? ddLin(ds, z) : kermaAt(ds.field, z)), prof: (z, u) => scatterProfile(ds.field, z, u) });
// a result that arrives while dragging belongs to layers just left behind: it is the new basis for carrying over
function basis([src, st, ssd, parallel, , sc], dd) {
  if (ssd !== GEO.ssd || parallel !== GEO.parallel || matKey(st) !== matKey(stack())) return;
  const E = nominal(src);
  if (sc?.contam) lastContam[E] = { st, dd };
  else if (!sc) { if (src === incident(E)) lastPrim[E] = { st, ssd, parallel, dd, src, kind: primKind() }; }
  else if (JSON.stringify(sc) === JSON.stringify(barScat()) && src === scattering(E)) lastShare[E] = { st, kind: shareKind(), base: z => perFluence(src, z, st, { primary: true }), other: shareOf(dd), stage: stageOf(st, dd) };
}

// other materials than in the last results: the stored results of the start set-up with the new materials are the basis
function seed(E, st) {
  const st0 = [10, 0.75, 5].map((t, i) => [st[i][0], t]), have = (src, sc) => src !== null && ["ultra", true, false].find(q => ddReady(src, st0, GEO.ssd, GEO.parallel, q, sc));
  for (const [src, sc, old] of [[incident(E), undefined, lastPrim], [scattering(E), barScat(), lastShare], [incident(E), { contam: true }, lastContam]]) {
    if (old[E] && matKey(old[E].st) === matKey(st)) continue;
    const q = have(src, sc);
    if (q !== undefined && q !== null) basis([src, st0, GEO.ssd, GEO.parallel, q, sc], depthDose(src, st0, GEO.ssd, GEO.parallel, q, sc));
  }
}
// doseMap(E) gives (z, y) => dose with the transport results looked up once; seen: what this dose is made of, per beam
const seen = {};
function doseMap(E, st = stack()) {
  const all = [used, pending, guess];
  used = new Set(); pending = guess = false;
  const map = doseOf(E, st);
  seen[E] = { used, pending, guess, st: guess && lastPrim[E] ? lastPrim[E].st : st };
  [used, pending, guess] = [all[0], all[1] || pending, all[2] || guess];
  return map;
}
function doseOf(E, st) {
  seed(E, st);
  const k = S.MU[E] / calibration(E);  // each energy has its own MU and its own calibration
  // primary photons and their electrons
  const src = incident(E), dd = src !== null && get(src, st, GEO.ssd);
  if (dd) lastPrim[E] = { st, ssd: GEO.ssd, parallel: GEO.parallel, dd, src, kind: primKind() };
  let open = src !== null && S.electrons && !dd && !usable(E, st);  // parts still missing: no dose is shown, only the materials
  if (src !== null && S.electrons && !dd && !open) { guess = true; used.add(stageOf(lastPrim[E].st, lastPrim[E].dd)); }
  const withEl = src !== null && !open ? primary(E, st, dd) : () => 0, prim = z => (src === null ? 0 : perFluence(src, z, st, { primary: true }));
  // the other photons: with their electrons, or (without electron transport) absorbed on the spot
  let other = null;
  if ((S.scatter || S.secondary) && S.beam > 0) {
    const sc = barScat(), from = scattering(E), ds = get(from, st, GEO.ssd, sc), kind = shareKind(), base = z => perFluence(from, z, st, { primary: true });
    if (ds) {
      other = shareOf(ds);
      lastShare[E] = { st, kind, base, other, stage: stageOf(st, ds) };
    } else if (lastShare[E]?.kind === kind) {
      const L = lastShare[E], old = z => oldDepth(L.st, st, z);
      guess = true; used.add(L.stage);
      // their share of the dose grows about in proportion to the mean free paths passed (build-up factor)
      other = { at: z => { const o = old(z), p0 = depthPath(E, o, L.st); return base(z) * L.other.at(o) / L.base(o) * (p0 > 0 ? depthPath(E, z, st) / p0 : 1); }, prof: (z, u) => L.other.prof(old(z), u) };
    } else open = true;
  }
  // electrons released in the IQM and in the air in front of the phantom; while they are computed, those of the last layers
  let extra = null;
  if (withContam(E) && S.beam > 0) {
    const dc = get(E, st, GEO.ssd, { contam: true }), L = lastContam[E], f = photonsOf(scattering(E)).reduce((q, p) => q + p[1], 0);
    if (dc) { lastContam[E] = { st, dd: dc }; extra = (z, y, h) => f * ddAtY(dc, z, y, h); }
    else { guess = true; if (L && matKey(L.st) === matKey(st)) extra = (z, y, h) => f * ddAtY(L.dd, oldDepth(L.st, st, z), y, h); }
  }
  if (open) { pending = true; return Object.assign(z => (materialAt(z, st) ? 0 : NaN), { open }); }
  let lz = NaN, onAx = 0, flat = 0, h = 0, here = null;  // what depends on z only is kept from pixel to pixel
  return (z, y = 0) => {
    if (Math.abs(y) > S.phantom / 2) return NaN;
    if (z !== lz) {
      lz = z; h = halfBeam(z); here = materialAt(z, st);
      onAx = other && here ? k * other.at(z) : 0;
      flat = !S.electrons && here ? k * prim(z) : 0;
    }
    if (!here) return NaN;
    const d = (src === null ? 0 : S.electrons ? k * withEl(z, y, h) : Math.abs(y) <= h ? flat : 0) + (extra ? k * extra(z, y, h) : 0);
    return other ? d + onAx * other.prof(z, Math.abs(y) / Math.min(h, S.phantom / 2)) : d;
  };
}
const dose = (E, z, y = 0, st = stack()) => doseMap(E, st)(z, y);

// Turbo colour map (Mikhailov, Google 2019): rainbow order as in clinical dose colorwash, perceptually smoother;
// opacity rising with dose (blended onto white)
const TURBO = [
  [0.13572138, 4.61539260, -42.66032258, 132.13108234, -152.94239396, 59.28637943],
  [0.09140261, 2.19418839, 4.84296658, -14.18503333, 4.27729857, 2.82956604],
  [0.10667330, 12.64194608, -60.58204836, 110.36276771, -89.90310912, 27.34824973],
];
// material colour drawn pale (this opacity) under the dose colours
const MATERIAL_ALPHA = 0.3;
const tint = m => (m ? MAT[m].colour.map(v => 255 * (1 - MATERIAL_ALPHA) + MATERIAL_ALPHA * v) : [255, 255, 255]);

const turbo = f => TURBO.map(c => Math.round(255 * Math.min(Math.max(c.reduceRight((s, q) => s * (0.05 + 0.9 * f) + q, 0), 0), 1)));

// Dose colour table (as in RayStation): levels in % of the maximum, each with a colour; colours blend between
// levels, doses below the lowest level get no colour. Edited by double-clicking the scale.
let LEVELS = Array.from({ length: 11 }, (_, k) => ({ p: 10 * k, c: turbo(k / 10) }));
function scaleColour(p) {
  const L = [...LEVELS].sort((a, b) => a.p - b.p);
  if (!L.length || p < L[0].p) return null;
  for (let i = 0; i < L.length - 1; i++) if (p < L[i + 1].p) {
    const t = (p - L[i].p) / (L[i + 1].p - L[i].p);
    return L[i].c.map((v, k) => v + t * (L[i + 1].c[k] - v));
  }
  return L[L.length - 1].c;
}
function colour(f, base = [255, 255, 255]) {
  f = Math.min(Math.max(f, 0), 1);
  const c = scaleColour(100 * f);
  if (!c) return base.map(Math.round);
  const a = (0.25 + 0.75 * f) * Math.min(f / 0.05, 1);  // opacity rises with dose, fades out below 5 % of the maximum
  return c.map((v, k) => Math.round(base[k] * (1 - a) + a * v));
}

// a point exactly on a boundary belongs to the deeper layer (layers are [top, top + t)); the back face to the last
function materialAt(z, st = stack()) {
  let top = 0, last = null;
  for (const [m, t] of st) { if (t > 0) { if (z >= top && z < top + t) return m; last = m; } top += t; }
  return z >= 0 && z <= top ? last : null;
}

// layers in which P looks for the dose maximum, as [top, thickness]: the last material behind lead; without lead all
// materials; none if there is only a gap or nothing behind the lead (end: back face of the lead)
function poiLayers() {
  const l = []; let top = 0, lead = false, end = 0;
  S.mats.forEach((m, i) => { const t = S.d[i]; if (t > 0) { if (m === "lead") { lead = true; end = top + t; } l.push({ m, t, top, behind: lead && m !== "lead" }); } top += t; });
  const solid = l.filter(x => x.m !== "gap");
  return { end, layers: lead ? solid.filter(x => x.behind).slice(-1) : solid };
}
// depth of the dose maximum on the axis in these layers, to 1 mm (centres of 1 mm steps, as in the graph)
function dmaxBehind(map) {
  const { end, layers } = poiLayers();
  if (!layers.length) return end;
  let best = null, high = -1;
  for (const { top, t } of layers) for (let k = 0, n = Math.max(Math.round(t / 0.1), 1), w = t / n; k < n; k++) { const z = top + (k + 0.5) * w, d = map(z); if (d > high) { high = d; best = z; } }
  return best;
}
// highest dose on the axis as a mean over 1 mm, never across a boundary: the end of the colour scale, the same on every screen (at the
// lead the dose changes within fractions of a millimetre, a single pixel there depends on the size of the pixels)
function highestMean(map) {
  let top = 0, high = 1e-30;
  S.mats.forEach((m, i) => {
    const t = S.d[i], n = Math.max(Math.round(t / 0.1), 1), w = t / n;
    if (t > 0 && m !== "gap") for (let k = 0; k < n; k++) { let s = 0; for (let q = 0; q < 10; q++) s += map(top + (k + (q + 0.5) / 10) * w); if (s / 10 > high) high = s / 10; }
    top += t;
  });
  return high;
}
const pz = E => (S.P.fixed ? S.P.at[E] ?? S.P.z : S.P.z);  // fixed: every energy has its own maximum
const total = () => S.d[0] + S.d[1] + S.d[2];
const width = () => $("bars").querySelector(".bar")?.clientWidth || 1;
const xOf = z => z / LMAX * width();
const zOf = x => x / width() * LMAX;
// lateral coordinate: the bar height is the phantom width (YMAX while dragging), 0 on the central axis, positive downwards
const yCm = f => (f - 0.5) * YMAX;
const num = s => parseFloat(String(s).replace(",", "."));

function build() {
  buildMU();
  const Es = inOrder(S.Es);
  $("bars").innerHTML = Es.map(E => `<div class="row">
    <div class="side left"><input class="beamw" type="text" inputmode="decimal"> cm<div class="vhandle" data-w="beam"><div class="vline beam"></div></div></div>
    <div class="bar" data-e="${E}"><canvas></canvas><div class="elabel">${beamName(E)}</div>
    <div class="handle" data-i="0"></div><div class="handle" data-i="1"></div><div class="handle" data-i="2"></div>
    <div class="pball"></div><div class="vresize"></div></div>
    <div class="side right"><div class="vhandle" data-w="phantom"><div class="vline phantom"></div></div><input class="phantomw" type="text" inputmode="decimal"> cm</div></div>`).join("");
  // dragging the bottom edge of a bar changes the drawn height of all bars (display only)
  $("bars").querySelectorAll(".vresize").forEach(hd => hd.addEventListener("pointerdown", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    hd.setPointerCapture(ev.pointerId);
    const move = e => {
      const top = hd.parentElement.getBoundingClientRect().top;
      $("bars").style.setProperty("--barh", `${Math.round(Math.min(Math.max(e.clientY - top, 30), 600))}px`);
      draw();
    };
    hd.addEventListener("pointermove", move);
    hd.addEventListener("pointerup", () => hd.removeEventListener("pointermove", move), { once: true });
  }));
  // dragging the beam or phantom line changes its width symmetrically about the central axis
  $("bars").querySelectorAll(".vhandle").forEach(hd => hd.addEventListener("pointerdown", ev => {
    ev.preventDefault();
    hd.setPointerCapture(ev.pointerId);
    dragging = true;
    const move = e => {
      const r = hd.parentElement.getBoundingClientRect();
      S[hd.dataset.w] = Math.max(Math.round(Math.abs(e.clientY - r.top - r.height / 2) * 2 / r.height * YMAX * 10) / 10, 0.1);
      drawSoon();
    };
    hd.addEventListener("pointermove", move);
    hd.addEventListener("pointerup", () => { hd.removeEventListener("pointermove", move); dragging = false; draw(); }, { once: true });
  }));
  $("bars").querySelectorAll(".beamw").forEach(i => i.addEventListener("input", () => { const v = num(i.value); if (v > 0) { S.beam = v; draw(); } }));
  $("bars").querySelectorAll(".phantomw").forEach(i => i.addEventListener("input", () => { const v = num(i.value); if (v > 0) { S.phantom = v; draw(); } }));
  $("bars").querySelectorAll(".bar").forEach(wire);
  draw();
}

// the point P and the readout: moving P or hovering redraws only these, never the dose map;
// the values follow in the next frame, so the point never waits for them
let readPending = false;
function point(now = false) {
  $("bars").querySelectorAll(".pball").forEach(p => { p.style.left = `${xOf(pz(beamOf(p.closest(".bar").dataset.e)))}px`; p.style.top = `${S.P.y * 100}%`; });
  if (now) return readout();
  if (!readPending) { readPending = true; requestAnimationFrame(() => { readPending = false; readout(); }); }
}
function readout() {
  $("result").innerHTML = inOrder(S.Es).map(E => {
    const dp = S.P.fixed && !poiLayers().layers.length ? NaN : dose(E, pz(E), yCm(S.P.y));  // none in a gap or with nothing behind the lead
    const dh = hover && dose(E, hover.z, yCm(hover.y));
    const h = hover && Number.isFinite(dh) ? `<span class="h">D(${fx(hover.z, 1)} cm) = ${fx(dh, 1)} cGy</span>` : "";
    return `<div><span class="e">${beamName(E)}</span>D(<span class="ballsym"></span>) ${seen[E].guess && !seen[E].pending ? "≈" : "="} ${seen[E].pending ? `<span class="muted">${tr("computing …", "rechnet …")}</span>` : `<b>${Number.isFinite(dp) ? fx(dp, 1) : "–"}</b> cGy${h}`}</div>`;
  }).join("");

}

// the grid of the dose shown, per beam: that of the primary photons, or a coarser one still in use for the others; ≈: the dose is
// estimated from earlier results, and this is their grid
function gridNow() {
  const text = E => {
    const { used, pending, guess, st } = seen[E] ?? { pending: true };
    if (pending) return tr("computing …", "rechnet …");
    if (!S.electrons) return "–";
    const q = used.has(0) ? "coarse" : used.has(1) && !used.has(2) ? "fine" : "ultra", e = slabs(st, GRID[q]), d = e.slice(1).map((z, i) => 10 * (z - e[i])), mm = v => fn(+v.toPrecision(2));
    return `${guess ? "≈ " : ""}${{ coarse: tr("coarse", "grob"), fine: tr("fine", "fein"), ultra: tr("finest", "feinst") }[q]}, ${mm(Math.min(...d))}–${mm(Math.max(...d))} mm`;
  };
  const Es = inOrder(S.Es), t = Es.map(text);
  $("gridnow").textContent = new Set(t).size === 1 ? t[0] : Es.map((E, i) => `${beamName(E)} ${t[i]}`).join("; ");
}
// results of the start set-up, kept on the site (stored-*.js): loaded when a beam is switched on
const asked = new Set();
function stored() {
  for (const E of S.Es) if (!asked.has(E)) {
    asked.add(E);
    const s = document.createElement("script"); s.src = `stored-${E}.js`; s.onload = drawSoon; document.head.append(s);
  }
}
function draw() {
  stored(); used = new Set();
  wants = new Map(); pending = guess = false;
  if (!dragging) { LMAX = Math.max(total(), 0.1); YMAX = S.phantom; }
  S.P.z = Math.min(S.P.z, total());
  const bars = [...$("bars").querySelectorAll(".bar")];
  const dpr = dragging ? 1 : devicePixelRatio || 1;  // while dragging on fewer pixels
  const maps = bars.map(b => doseMap(beamOf(b.dataset.e)));
  if (S.P.fixed) bars.forEach((b, k) => { if (!maps[k].open) S.P.at[b.dataset.e] = dmaxBehind(maps[k]); });
  const all = bars.map((b, k) => {
    const n = Math.ceil(b.clientWidth * dpr);
    return Array.from({ length: n }, (_, i) => { const z = (i + 0.5) / n * LMAX; return z <= total() ? maps[k](z) : NaN; });
  });
  // scale: 0 to the highest dose (mean over 1 mm), or a fixed range set in the colour table
  const lo = FIX.on ? FIX.lo : 0, max = FIX.on ? Math.max(FIX.hi, lo + 1e-9) : Math.max(...maps.map(highestMean));
  const frac = d => (d - lo) / (max - lo);
  turn++;
  bars.forEach((b, k) => {
    if (dragging && k !== turn % bars.length) return;
    const c = b.querySelector("canvas"), g = c.getContext("2d");
    c.width = all[k].length; c.height = b.clientHeight * dpr;
    // dose on the pixel grid (NaN: outside the phantom); without electron transport the dose is 1D inside the beam
    const H = c.height, W = c.width, P = dragging ? 2 : S.electrons && isCoarse() ? 3 : 1, D = new Float64Array(W * H).fill(NaN);
    for (let i = 0; i < W; i += P) {
      if (!Number.isFinite(all[k][i])) continue;
      const z = (i + P / 2) / W * LMAX, h = Math.min(halfBeam(z) / YMAX, 0.5) * H;
      for (let r = 0; r < H / 2; r += P) {  // upper half; the lower one is its mirror image
        const d = S.electrons || S.scatter || S.secondary ? maps[k](z, ((r + P / 2) / H - 0.5) * YMAX) : Math.abs(r + 0.5 - H / 2) <= h ? all[k][i] : 0;
        for (let a = i; a < Math.min(i + P, W); a++) for (let q = r; q < Math.min(r + P, H); q++) D[q * W + a] = D[(H - 1 - q) * W + a] = d;
      }
    }
    // isodose lines (default, as in RayStation): a pixel is on a line where its level differs from a neighbour's;
    // it takes the colour of the higher level. Gradient: the colour wash.
    const L = [...LEVELS].sort((x, y) => x.p - y.p);
    const lev = d => { if (!(d > lo)) return -1; const f = 100 * frac(d); let n = -1; while (n + 1 < L.length && L[n + 1].p <= f) n++; return n; };
    // lines: where two neighbouring pixels are on different levels, both get the higher level; then widened to ~3 px
    let line = null;
    if (!S.gradient) {
      const idx = new Int16Array(W * H), edge = new Int16Array(W * H).fill(-1), R = Math.max(1, Math.round(1.5 * dpr));
      for (let o = 0; o < idx.length; o++) idx[o] = o && D[o] === D[o - 1] ? idx[o - 1] : lev(D[o]);
      const mark = (o, n) => { if (idx[n] !== idx[o] && D[n] === D[n]) { const t = Math.max(idx[n], idx[o]); if (t > edge[o]) edge[o] = t; if (t > edge[n]) edge[n] = t; } };
      for (let r = 0; r < H; r++) for (let i = 0; i < W; i++) {
        const o = r * W + i;
        if (D[o] !== D[o]) continue;  // NaN
        if (i + 1 < W) mark(o, o + 1);
        if (r + 1 < H) mark(o, o + W);
      }
      line = new Int16Array(W * H).fill(-1);
      for (let r = 0; r < H; r++) for (let i = 0; i < W; i++) {
        const t = edge[r * W + i];
        if (t < 0) continue;
        for (let q = Math.max(0, r - R + 1); q <= Math.min(H - 1, r + R - 1); q++)
          for (let a = Math.max(0, i - R + 1); a <= Math.min(W - 1, i + R - 1); a++) if (t > line[q * W + a]) line[q * W + a] = t;
      }
    }
    const img = g.createImageData(W, H), px = img.data, tints = {}, NC = 4096;  // colours per material: base, then the colour wash in steps
    const lines = L.map(l => l.c.map(Math.round));
    for (let i = 0; i < W; i++) {
      if (!Number.isFinite(all[k][i])) continue;
      const z = (i + 0.5) / W * LMAX, m = materialAt(z), pal = tints[m] ||= { base: tint(m).map(Math.round), wash: [] };
      for (let r = 0; r < H; r++) {
        const o = r * W + i, d = D[o];
        if (d !== d) continue;
        let col = pal.base;
        if (!S.gradient) { if (line[o] >= 0) col = lines[line[o]]; }
        else if (d > lo) { const n = Math.min(Math.round(frac(d) * NC), NC); col = pal.wash[n] ||= colour(n / NC, tint(m)); }
        px[4 * o] = col[0]; px[4 * o + 1] = col[1]; px[4 * o + 2] = col[2]; px[4 * o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    for (let z = 1; z < LMAX; z++) {
      g.fillStyle = z % 5 ? "rgba(0,0,0,0.12)" : "rgba(0,0,0,0.3)";
      g.fillRect(Math.round(z / LMAX * c.width), 0, dpr, c.height);
    }
    let top = 0;
    S.d.forEach((t, i) => { top += t; b.querySelector(`.handle[data-i="${i}"]`).style.left = `${Math.round(xOf(top))}px`; });
    const row = b.parentElement;
    row.querySelector(".vline.beam").style.height = `${Math.min(S.beam / YMAX, 1) * b.clientHeight}px`;
    row.querySelector(".vline.phantom").style.height = `${Math.min(S.phantom / YMAX, 1) * b.clientHeight}px`;
    row.querySelectorAll(".beamw, .phantomw").forEach(i => {
      if (document.activeElement !== i) i.value = fx(i.classList.contains("beamw") ? S.beam : S.phantom, 1);
    });
  });

  let top = 0;
  S.d.forEach((t, i) => {
    $(`n${i}`).style.left = `${xOf(top + t / 2)}px`;
    Object.assign($(`h${i}`).style, { left: `${xOf(top) + 3}px`, width: `${Math.max(xOf(t) - 6, 0)}px` });
    top += t;
  });
  $("axis").innerHTML = Array.from({ length: Math.floor(LMAX / 5) + 1 }, (_, k) => 5 * k).map(z => `<span style="left:${xOf(z)}px">${z} cm</span>`).join("");

  const cb = $("cbar"); cb.width = 200; cb.height = 10;
  const cg = cb.getContext("2d");
  for (let i = 0; i < 200; i++) { const c = S.gradient ? colour(i / 199) : (scaleColour(100 * i / 199) && [...LEVELS].sort((x, y) => x.p - y.p).filter(l => l.p <= 100 * i / 199).pop().c.map(Math.round)) || [255, 255, 255], [r, gg, bb] = c; cg.fillStyle = `rgb(${r},${gg},${bb})`; cg.fillRect(i, 0, 1, 10); }
  $("smin").textContent = fn(+lo.toFixed(1));
  $("smax").textContent = fx(max, 1);
  SCALE_LO = lo; SCALE_HI = max;

  point(true);
  gridNow();
  if (typeof refFigure === "function" && $("refpop").open) refFigure();
  work();

  $("mus").querySelectorAll("input").forEach(i => { if (document.activeElement !== i) i.value = S.MU[i.dataset.e]; });
  ["a", "b", "c"].forEach((k, i) => { if (document.activeElement !== $(k)) $(k).value = fx(S.d[i], Math.max(1, (String(+S.d[i].toFixed(3)).split(".")[1] || "").length)); });  // 1 to 3 decimals
  S.mats.forEach((m, i) => { if (document.activeElement !== $(`m${i}`)) $(`m${i}`).value = m; });
  document.querySelectorAll("#energy input").forEach(b => (b.checked = S.Es.includes(keyOf(b.value))));
  for (const id of ["head", "contam"]) $(id).disabled = !S.spectrum || (id === "contam" && !S.electrons);  // need the head and the spectrum
  document.querySelectorAll("#energy .unit").forEach(u => (u.textContent = S.spectrum ? "MV" : "MeV"));
  dragging ? benDot() : benefitGraph();  // while dragging only the point moves
  hooks.drawn?.();
}

function wire(bar) {
  // dragging a boundary changes the layer to its left; layers behind it move along
  bar.querySelectorAll(".handle").forEach(hd => hd.addEventListener("pointerdown", ev => {
    ev.preventDefault();
    const i = +hd.dataset.i;
    hd.setPointerCapture(ev.pointerId);
    dragging = true;
    const move = e => {
      const left = S.d.slice(0, i).reduce((s, t) => s + t, 0);
      S.d[i] = Math.round(Math.max(zOf(e.clientX - bar.getBoundingClientRect().left) - left, 0) * 10) / 10;
      drawSoon();
    };
    hd.addEventListener("pointermove", move);
    hd.addEventListener("pointerup", () => { hd.removeEventListener("pointermove", move); dragging = false; draw(); }, { once: true });
  }));
  // the point P: drag it anywhere inside the bar
  const place = e => {
    const r = bar.getBoundingClientRect();
    S.P.fixed = false;
    S.P.z = Math.min(Math.max(zOf(e.clientX - r.left), 0), total());  // no steps
    S.P.y = Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1);
    point();
  };
  const ball = bar.querySelector(".pball");
  ball.addEventListener("pointerdown", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    ball.setPointerCapture(ev.pointerId);  // moving P changes only the reading point: no drag state, no coarser grid
    moving = true;
    ball.addEventListener("pointermove", place);
    ball.addEventListener("pointerup", () => { ball.removeEventListener("pointermove", place); moving = false; point(); }, { once: true });
  });
  ball.addEventListener("dblclick", () => { S.P.fixed = true; S.P.y = 0.5; draw(); });  // back to the maximum
  const inside = e => !e.target.closest(".handle, .vresize");
  bar.addEventListener("pointermove", e => {
    const rc = bar.getBoundingClientRect();
    hover = dragging || moving || !inside(e) ? null : { z: zOf(e.clientX - rc.left), y: (e.clientY - rc.top) / rc.height };
    point();
  });
  bar.addEventListener("pointerleave", () => { hover = null; point(); });
  bar.addEventListener("click", e => {
    if (inside(e) && e.target !== ball) place(e);
  });
}

["a", "b", "c"].forEach((k, i) => $(k).addEventListener("input", () => {
  const v = num($(k).value);
  if (Number.isFinite(v) && v >= 0) { S.d[i] = v; draw(); }
}));
// one MU box per active energy, in ascending order
function buildMU() {
  $("mus").innerHTML = inOrder(S.Es).map(E => `<label><input type="text" inputmode="decimal" data-e="${E}"> ${tr("MU at", "MU bei")} ${beamName(E)}</label>`).join("");
}
$("mus").addEventListener("input", e => { const v = num(e.target.value); if (Number.isFinite(v) && v >= 0) { S.MU[e.target.dataset.e] = v; draw(); } });
$("energy").addEventListener("change", e => {
  const E = keyOf(e.target.value);
  S.Es = e.target.checked ? [...S.Es, E] : S.Es.filter(x => x !== E);
  if (!S.Es.length) S.Es = [E];  // at least one bar
  build();
});
$("spectrum").addEventListener("change", e => {  // the same energies and MU, as spectra or monoenergetic
  const MU = S.Es.map(E => S.MU[E]);
  S.spectrum = e.target.checked;
  S.Es = S.Es.map((E, i) => { const k = keyOf(parseFloat(E)); S.MU[k] = MU[i]; return k; });
  build();
});
$("primary").addEventListener("change", e => { S.primary = e.target.checked; draw(); });
$("head").addEventListener("change", e => { S.head = e.target.checked; draw(); });
$("contam").addEventListener("change", e => { S.contam = e.target.checked; draw(); });
$("scatter").addEventListener("change", e => { S.scatter = e.target.checked; draw(); });
$("secondary").addEventListener("change", e => { S.secondary = e.target.checked; draw(); });
$("electrons").addEventListener("change", e => { S.electrons = e.target.checked; draw(); });
$("gradient").addEventListener("change", e => { S.gradient = e.target.checked; draw(); });
// material of each layer, chosen where its name is
[0, 1, 2].forEach(i => {
  $(`m${i}`).innerHTML = [...Object.keys(MAT).filter(k => !MAT[k].hidden).map(k => `<option value="${k}">${matName(k)}</option>`), `<option value="gap">${tr("vacuum", "Vakuum")}</option>`].join("");
  $(`m${i}`).addEventListener("change", () => { S.mats[i] = $(`m${i}`).value; draw(); });
});
// calibration and beam geometry pop-ups with editable values
function fillSpecs() {
  $("reflink").textContent = METHODS[REF.method]?.name || tr("custom reference", "eigene Referenz");
  for (const [k, o] of [["ref", REF], ["geo", GEO]])
    document.querySelectorAll(`[data-${k}]`).forEach(i => {
      const key = i.dataset[k];
      if (document.activeElement === i) return;
      if (i.type === "checkbox") i.checked = o[key];
      else if (o === REF && key === "ssd" && REF.sad) i.value = `${REF.sad} − d`;
      else i.value = o[key];
    });
}
$("refmethod").innerHTML = Object.entries(METHODS).map(([k, m]) => `<option value="${k}">${m.name}</option>`).join("") + `<option value="custom">${tr("custom", "eigene")}</option>`;
$("geolinac").innerHTML = Object.entries(LINACS).map(([k, m]) => `<option value="${k}">${m.name}</option>`).join("") + `<option value="custom">${tr("custom", "eigene")}</option>`;
$("refmethod").addEventListener("change", e => { REF.method = e.target.value; Object.assign(REF, METHODS[REF.method] ? { ...METHODS[REF.method] } : {}); delete REF.name; fillSpecs(); draw(); });
$("geolinac").addEventListener("change", e => { GEO.linac = e.target.value; if (LINACS[GEO.linac]) GEO.sad = LINACS[GEO.linac].sad; fillSpecs(); draw(); });
document.querySelectorAll("[data-ref], [data-geo]").forEach(i => i.addEventListener(i.type === "checkbox" ? "change" : "input", () => {
  const [o, key, sel] = i.dataset.ref ? [REF, i.dataset.ref, "refmethod"] : [GEO, i.dataset.geo, "geolinac"];
  if (i.type === "checkbox") o[key] = i.checked;
  else if (o === REF && key === "depth" && /dmax/i.test(i.value)) REF.depth = "dmax";
  else if (o === REF && key === "ssd" && /[−-]\s*d/.test(i.value)) { const v = num(i.value); if (!(v > 0)) return; REF.sad = v; }
  else { const v = num(i.value); if (!(v > 0)) return; o[key] = v; if (o === REF && key === "ssd") REF.sad = 0; }
  if (key !== "parallel" && key !== "ssd" || o === REF) { o[o === REF ? "method" : "linac"] = "custom"; $(sel).value = "custom"; }
  fillSpecs(); draw();
}));
for (const [link, dlg] of [["reflink", "refpop"], ["geolink", "geopop"]]) {
  $(link).addEventListener("click", e => { e.preventDefault(); fillSpecs(); $(dlg).showModal(); });
  $(dlg).querySelector(".close").addEventListener("click", () => $(dlg).close());
}
fillSpecs();
// colour table editor: double-click the scale
const hex = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
let SCALE_LO = 0, SCALE_HI = 1;
const FIX = { on: false, lo: 0, hi: 100 };  // fixed scale in cGy instead of 0 to the highest dose
const BIN = `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.8 9.5h6.4L12 4M6.8 6.5v5M9.2 6.5v5" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`;
function fillLevels() {
  LEVELS.sort((a, b) => a.p - b.p);
  $("levels").innerHTML = LEVELS.map((l, i) => `<tr><td><input type="text" inputmode="decimal" data-i="${i}" value="${l.p}"> %</td>
    <td class="abs">${fx(SCALE_LO + l.p / 100 * (SCALE_HI - SCALE_LO), 1)} cGy</td><td><input type="color" data-i="${i}" value="${hex(l.c)}"></td>
    <td><button class="bin" data-i="${i}" title="${tr("remove", "entfernen")}" aria-label="${tr("remove", "entfernen")}">${BIN}</button></td></tr>`).join("");
  $("fixon").checked = FIX.on;
  ["fixlo", "fixhi"].forEach(id => { const el = $(id); el.disabled = !FIX.on; if (document.activeElement !== el) el.value = fn(+FIX[id.slice(3)].toFixed(1)); });
}
$("levels").addEventListener("change", e => {
  const i = +e.target.dataset.i;
  if (e.target.type === "color") LEVELS[i].c = rgb(e.target.value);
  else { const v = num(e.target.value); if (Number.isFinite(v)) LEVELS[i].p = Math.min(Math.max(v, 0), 100); fillLevels(); }
  draw();
});
$("levels").addEventListener("input", e => { if (e.target.type === "color") { LEVELS[+e.target.dataset.i].c = rgb(e.target.value); draw(); } });
$("levels").addEventListener("click", e => {
  const b = e.target.closest("button");
  if (!b) return;
  LEVELS.splice(+b.dataset.i, 1); fillLevels(); draw();
});
$("addlevel").addEventListener("click", () => {
  const p = LEVELS.length ? Math.min(LEVELS[LEVELS.length - 1].p + 5, 100) : 50;
  LEVELS.push({ p, c: scaleColour(p) || [0, 0, 0] }); fillLevels(); draw();
});
$("fixon").addEventListener("change", e => {
  FIX.on = e.target.checked;
  if (FIX.on && FIX.lo === 0 && FIX.hi === 100) FIX.hi = +SCALE_HI.toFixed(1);  // start from the range shown now
  draw(); fillLevels();
});
["fixlo", "fixhi"].forEach(id => $(id).addEventListener("change", e => {
  const v = num(e.target.value);
  if (Number.isFinite(v) && v >= 0) FIX[id.slice(3)] = v;
  draw(); fillLevels();
}));
document.querySelector(".scale").addEventListener("dblclick", () => { fillLevels(); $("scalepop").showModal(); });
$("scalepop").querySelector(".close").addEventListener("click", () => $("scalepop").close());

// lead benefit graph: lead thickness above which the dose maximum in the water behind it is below the one behind a gap (benefit.js);
// the ratio D_max(lead) / D_max(gap) as a gradient (blue below 1, red above, log scale to 2/3 and 1.5); one graph for every beam switched on
const BEN = { W: 630, H: 448, X0: 58, X1: 629, Y0: 392, Y1: 8,  // the frame ends at the right edge, as the bar does
  img: {}, grids: {}, view: null, at: {}, of: {}, size: {} };  // view: part shown in the large graph (null: as in the small ones); at, of, size: part shown, beam and size, by graph
const BENS = ["ben0", "ben1", "ben2"];  // the graphs on the page, from left to right; benbig: the large one
// smooth curve through points without overshoot (monotone cubic, Fritsch-Carlson 1980)
function smooth(x, y) {
  const n = x.length, h = [], d = [], m = [];
  for (let i = 0; i < n - 1; i++) { h.push(x[i + 1] - x[i]); d.push((y[i + 1] - y[i]) / h[i]); }
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1) { m.push(d[i ? n - 2 : 0]); continue; }
    const p = 2 * h[i] + h[i - 1], q = h[i] + 2 * h[i - 1];
    m.push(d[i - 1] * d[i] > 0 ? (p + q) / (p / d[i - 1] + q / d[i]) : 0);
  }
  return v => {
    v = Math.min(Math.max(v, x[0]), x[n - 1]);
    let i = 0; while (i < n - 2 && v > x[i + 1]) i++;
    const u = (v - x[i]) / h[i], w = 1 - u;
    return y[i] * (1 + 2 * u) * w * w + m[i] * h[i] * u * w * w + y[i + 1] * u * u * (1 + 2 * w) - m[i + 1] * h[i] * u * u * w;
  };
}
// a grid of benefit.js: water depths a, thickness of the line t, and for every depth a curve through log2 of the ratio over the lead thickness
const benGrid = E => (BEN.grids[E] ??= (() => {
  const B = BENEFIT, col = (t, v) => smooth([0, ...t], [0, ...v]);
  return B.c ? { a: B.a[E], t: B.t[E], cols: B.c[E].map(([t, v]) => col(t, v)) } : { a: B.a, t: B.t[E], cols: B.r[E].map(v => col(B.ts, v.map(Math.log2))) };
})());
const benMax = () => [BENEFIT.amax ?? BENEFIT.a.at(-1), BENEFIT.tmax ?? BENEFIT.ts.at(-1)];  // calculated range: water, lead (cm)
const benCurve = E => smooth(benGrid(E).a, benGrid(E).t);  // through the calculated points
// the set-up shown is one of those in the graph: circle and ratio belong to it only then (contaminant electrons are left out of the graph)
const benSame = () => S.mats.join() === "water,lead,water" && S.beam === 10 && S.phantom >= 20 && GEO.ssd === 100 && GEO.sad === 100 && !GEO.parallel && S.primary && S.scatter && S.secondary && S.electrons && (S.head || !S.spectrum);
const benColour = l => {  // l: log2 of the ratio
  const v = Math.max(-1, Math.min(1, l / Math.log2(1.5))), c = v < 0 ? [40, 90, 210] : [210, 40, 40], f = Math.abs(v);
  return c.map(x => Math.round(255 + (x - 255) * f));
};
// log2 of D_max(lead) / D_max(gap) for a lead thickness t, as a function of the water depth; no lead gives 0
const benRow = (E, t) => { const G = benGrid(E); return smooth(G.a, G.cols.map(f => f(t))); };
const benRatio = E => a => t => benRow(E, t)(a);
function benImage(E, v) {  // gradient as a data URL; the last ones are kept
  const key = [E, v.a0, v.a1, v.t0, v.t1].join("/");
  if (key in BEN.img) return BEN.img[key];
  const W = BEN.X1 - BEN.X0, H = BEN.Y0 - BEN.Y1, cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext && cv.getContext("2d");
  if (!ctx) return "";
  const im = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const f = benRow(E, v.t1 - (v.t1 - v.t0) * (y + 0.5) / H);
    for (let x = 0; x < W; x++) { const c = benColour(f(v.a0 + (v.a1 - v.a0) * (x + 0.5) / W)), k = 4 * (y * W + x); im.data[k] = c[0]; im.data[k + 1] = c[1]; im.data[k + 2] = c[2]; im.data[k + 3] = 255; }
  }
  ctx.putImageData(im, 0, 0);
  const old = Object.keys(BEN.img); if (old.length > 12) delete BEN.img[old[0]];
  return (BEN.img[key] = cv.toDataURL());
}
function benTop(Es) {  // end of the lead axis: the lines lie roughly in the middle
  const t = Es.flatMap(E => { const G = benGrid(E); return G.t.filter((_, i) => G.a[i] <= 40); }), lo = Math.min(...t), hi = Math.max(...t), v = hi ? Math.max(0.93 * (lo + hi), 1.25 * hi) : 1;
  return [0.5, 0.6, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 3.5].find(q => q >= v) ?? 3.5;
}
const benStep = d => { const p = 10 ** Math.floor(Math.log10(d / 5)); return [1, 2, 5, 10].map(q => q * p).find(q => d / q <= 9); };  // distance of the major ticks for the length d
function benefitGraph() {
  const Es = inOrder(S.Es).filter(E => E in BENEFIT.t), full = { a0: 0, a1: 40, t0: 0, t1: benTop(Es) };  // the same axes for all beams
  if (!Es.includes(BEN.of.benbig)) BEN.of.benbig = Es.at(-1);
  BEN.at.benbig = BEN.view ?? full;
  BENS.forEach((id, i) => ($(id).parentElement.hidden = i >= Es.length));
  Es.forEach((E, i) => {  // drawn in pixels of the screen, so that the text keeps its size when the graph gets narrower
    const id = BENS[i], svg = $(id), W = Math.round(svg.getBoundingClientRect().width) || BEN.W, H = Math.round(Math.min(Math.max(0.711 * W, 290), BEN.H));
    BEN.at[id] = full; BEN.of[id] = E; BEN.size[id] = { W, H, X0: 54, X1: W - 1, Y0: H - 52, Y1: 8 };
    svg.parentElement.querySelector("span").textContent = `, ${beamName(E)}`;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.innerHTML = benDraw(E, full, id);
  });
  if ($("benview").open && Es.length) { $("benbig").innerHTML = benDraw(BEN.of.benbig, BEN.at.benbig, "benbig"); benTitle(BEN.of.benbig); }
  benDot();
}
function benDraw(E, v, id) {  // Origin-style frame: box, inward major and minor ticks on all four sides, light grid
  const { W, H, X0, X1, Y0, Y1 } = BEN.size[id] ?? BEN, big = id === "benbig", fs = big ? 15 : 13, x = a => X0 + (X1 - X0) * (a - v.a0) / (v.a1 - v.a0), y = t => Y0 - (Y0 - Y1) * (t - v.t0) / (v.t1 - v.t0);
  const seq = (lo, hi, d) => { const o = []; for (let k = Math.ceil(lo / d - 1e-9); k * d <= hi + 1e-9 * d; k++) o.push(+(k * d).toFixed(6)); return o; }, minor = d => d / (/^0*[.]?0*2/.test(String(d)) ? 4 : 5);
  const dx = benStep(v.a1 - v.a0), dy = benStep(v.t1 - v.t0), xs = seq(v.a0, v.a1, dx), xm = seq(v.a0, v.a1, minor(dx)), ys = seq(v.t0, v.t1, dy), ym = seq(v.t0, v.t1, minor(dy));
  const has = (l, q) => l.some(k => Math.abs(k - q) < 1e-7), in1 = a => a > v.a0 + 1e-7 && a < v.a1 - 1e-7, in2 = t => t > v.t0 + 1e-7 && t < v.t1 - 1e-7;
  let s = "";
  { const url = benImage(E, v); if (url) s += `<image href="${url}" x="${X0}" y="${Y1}" width="${X1 - X0}" height="${Y0 - Y1}" preserveAspectRatio="none"/>`; }
  s += `<g stroke="#000" stroke-opacity="0.08" stroke-width="0.6">`;
  xm.filter(a => !has(xs, a)).forEach(a => (s += `<path d="M${x(a)} ${Y0}V${Y1}"/>`));
  ym.filter(t => !has(ys, t)).forEach(t => (s += `<path d="M${X0} ${y(t)}H${X1}"/>`));
  s += `</g><g stroke="#000" stroke-opacity="0.2" stroke-width="0.8">`;
  xs.filter(in1).forEach(a => (s += `<path d="M${x(a)} ${Y0}V${Y1}"/>`));
  ys.filter(in2).forEach(t => (s += `<path d="M${X0} ${y(t)}H${X1}"/>`));
  s += `</g><clipPath id="benclip-${id}"><rect x="${X0}" y="${Y1}" width="${X1 - X0}" height="${Y0 - Y1}"/></clipPath><g stroke="#000" fill="none">`;
  const f = benCurve(E), equal = benGrid(E).t.some(t => t > 0);  // no line where any lead lowers the maximum
  let d = "", pen = false;
  if (equal) for (let i = 0; i <= 800; i++) { const a = v.a0 + i * (v.a1 - v.a0) / 800, t = f(a); if (t > 0) d += `${pen ? "L" : "M"}${x(a).toFixed(2)} ${y(t).toFixed(2)}`; pen = t > 0; }
  s += `<path stroke-width="3.9" stroke-linejoin="round" clip-path="url(#benclip-${id})" d="${d}"/>`;
  s += `<rect x="${X0}" y="${Y1}" width="${X1 - X0}" height="${Y0 - Y1}" stroke-width="1.5"/><g stroke-width="1.2">`;
  xm.concat(xs).forEach(a => { const L = has(xs, a) ? 7 : 4; s += `<path d="M${x(a)} ${Y0}v${-L}M${x(a)} ${Y1}v${L}"/>`; });
  ym.concat(ys).forEach(t => { const L = has(ys, t) ? 7 : 4; s += `<path d="M${X0} ${y(t)}h${L}M${X1} ${y(t)}h${-L}"/>`; });
  s += `</g></g><g font-family="Arial, Helvetica, sans-serif" font-size="${fs}" text-anchor="middle">`;
  xs.forEach(a => (s += `<text x="${x(a)}" y="${Y0 + 20}">${fn(a)}</text>`));
  ys.forEach(t => (s += `<text x="${X0 - 6}" y="${y(t) + 5}" text-anchor="end">${fn(t)}</text>`));
  if (big) s += `<text x="${X0 + 14}" y="${Y1 + 26}" text-anchor="start">${beamName(E)}</text>`;  // the small graphs have it in their heading
  s += `<text x="${(X0 + X1) / 2}" y="${H - (big ? 11 : 9)}" font-size="${fs + 1}">${tr("water depth in front of the lead (cm)", "Wassertiefe vor dem Blei (cm)")}</text>`;
  s += `<text transform="translate(${big ? 16 : 14} ${(Y0 + Y1) / 2}) rotate(-90)" font-size="${fs + 1}">${tr("lead thickness (cm)", "Bleidicke (cm)")}</text></g>`;
  // legend: line, colours of the ratio, set-up; in a narrow graph without "D_max", which stands in the heading
  const short = !big && W < 440, D = r => (short ? r.trim().replace(/^-/, "") : `D<tspan dy="4" font-size="${fs - 4}">max</tspan><tspan dy="-4">${r}</tspan>`), same = benSame(), row = big ? 21 : 18;
  const items = [...(equal ? [[D(tr(" equal", " gleich")), `<path d="M0 0h22" stroke="#000" stroke-width="3.9"/>`]] : []), [D(tr(" higher with lead", " mit Blei höher")), `<rect y="-5" width="22" height="10" fill="rgb(${benColour(0.47)})"/>`], [D(tr(" lower with lead", " mit Blei niedriger")), `<rect y="-5" width="22" height="10" fill="rgb(${benColour(-0.47)})"/>`], ...(same ? [[`${D(tr(" ratio", "-Verhältnis"))} = <tspan class="benratio" data-e="${E}"></tspan>`, `<circle cx="11" r="4.5" fill="#fff" stroke="#000" stroke-width="1.8"/>`]] : [])], lw = big ? 200 : short ? tr(136, 152) : tr(178, 192);
  s += `<g font-family="Arial, Helvetica, sans-serif" font-size="${fs}"><rect x="${X1 - 12 - lw}" y="${Y1 + 12}" width="${lw}" height="${items.length * row + 8}" fill="#fff" stroke="#000" stroke-width="0.8"/>`;
  items.forEach(([t, mark], i) => (s += `<g transform="translate(${X1 - 3 - lw} ${Y1 + 25 + row * i})">${mark}<text x="30" y="5">${t}</text></g>`));
  s += "</g>";
  // the set-up as a point that can be dragged; beyond the axes it stays on the frame, in grey
  if (same) s += `<circle r="5" stroke="#000" stroke-width="1.8"/><circle class="bendot" r="13" fill="none" pointer-events="all"/>`;
  return s;
}
function benTitle(E) {
  heading($("fig-ben"))(tr(`Maximum dose behind a layer of lead relative to that behind a gap of the same thickness, as a function of the water depth in front of the lead and the lead thickness, for a ${beamName(E)} photon beam in water, field 10 × 10 cm², SSD 100 cm, without contaminant electrons; maximum dose: highest mean over 1 mm of water`,
    `Maximale Dosis hinter einer Bleischicht relativ zu der hinter einem gleich dicken Spalt, in Abhängigkeit von der Wassertiefe vor dem Blei und der Bleidicke, für einen ${beamName(E).replace(" ", "-")}-Photonenstrahl in Wasser, Feld 10 × 10 cm², SSD 100 cm, ohne Kontaminationselektronen; maximale Dosis: höchster Mittelwert über 1 mm Wasser`));
}
function benDot() {
  const [a, t] = S.d, [amax, tmax] = benMax();
  document.querySelectorAll(".benratio").forEach(e => {  // ratio at the point; none outside the calculated range or for another set-up
    e.textContent = a > amax || t > tmax || !benSame() ? "–" : fx(2 ** benRatio(keyOf(parseFloat(e.dataset.e)))(a)(t), 2);
  });
  for (const id of [...BENS, "benbig"]) document.querySelectorAll(`#${id} > circle`).forEach(c => {
    const { X0, X1, Y0, Y1 } = BEN.size[id] ?? BEN, v = BEN.at[id], p = (a - v.a0) / (v.a1 - v.a0), q = (t - v.t0) / (v.t1 - v.t0), k = z => Math.min(Math.max(z, 0), 1);
    c.setAttribute("cx", X0 + (X1 - X0) * k(p));
    c.setAttribute("cy", Y0 - (Y0 - Y1) * k(q));
    if (!c.classList.contains("bendot")) c.setAttribute("fill", k(p) !== p || k(q) !== q ? "#bbb" : "#fff");
  });
}
// the graph on its own, and its export as SVG or PNG (made in the browser, nothing is sent anywhere)
function benFile() {
  const svg = $("benbig").cloneNode(true);
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("viewBox", `0 0 ${BEN.W + 14} ${BEN.H}`); svg.setAttribute("width", BEN.W + 14); svg.setAttribute("height", BEN.H);
  svg.insertAdjacentHTML("afterbegin", `<rect width="${BEN.W + 14}" height="${BEN.H}" fill="#fff"/>`);
  return new XMLSerializer().serializeToString(svg);
}
function benSave(blob, name) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// small graph: a click moves the point there, holding drags it (water before the lead and lead thickness); a double click opens the large
// one and leaves the set-up as it was. Large graph: the point is moved by dragging it or with a click, dragging elsewhere moves the part
// shown, the wheel or two fingers zoom at the mouse
let benBefore = null;  // { t, x, y, d }: time and place of the first click and the set-up before it
const benZoom = (f, p = 0.5, q = 0.5) => {  // factor f around the place p, q (0 to 1) of the frame; never beyond the calculated range
  const v = BEN.at.benbig, [A, T] = benMax(), fit = (lo, len, max) => { len = Math.min(len, max); lo = Math.min(Math.max(lo, 0), max - len); return [lo, lo + len]; };
  const da = Math.max((v.a1 - v.a0) * f, 0.5), dt = Math.max((v.t1 - v.t0) * f, 0.02), [a0, a1] = fit(v.a0 + p * (v.a1 - v.a0 - da), da, A), [t0, t1] = fit(v.t0 + q * (v.t1 - v.t0 - dt), dt, T);
  BEN.view = { a0, a1, t0, t1 }; benSoon();
};
let benWait = false;
const benSoon = () => { if (!benWait) { benWait = true; requestAnimationFrame(() => { benWait = false; benefitGraph(); }); } };
const benPlace = (svg, ev) => { const g = BEN.size[svg.id] ?? BEN, r = svg.getBoundingClientRect(), k = g.W / r.width, px = (ev.clientX - r.left) * k, py = (ev.clientY - r.top) * k; return { k, px, py, p: (px - g.X0) / (g.X1 - g.X0), q: (g.Y0 - py) / (g.Y0 - g.Y1) }; };
$("benbig").addEventListener("wheel", ev => {
  const { p, q } = benPlace($("benbig"), ev); if (p < 0 || p > 1 || q < 0 || q > 1) return;
  ev.preventDefault(); benZoom(Math.exp(Math.min(Math.max(ev.deltaY, -60), 60) * (ev.ctrlKey ? 0.012 : 0.004)), p, q);
}, { passive: false });
$("benin").addEventListener("click", () => benZoom(0.5)); $("benout").addEventListener("click", () => benZoom(2));
$("benall").addEventListener("click", () => { const [a1, t1] = benMax(); BEN.view = { a0: 0, a1, t0: 0, t1 }; benefitGraph(); });
$("benreset").addEventListener("click", () => { BEN.view = null; benefitGraph(); });
for (const id of [...BENS, "benbig"]) {
  const svg = $(id);
  if (id !== "benbig") svg.addEventListener("dblclick", () => benOpen(null, id));  // next to the frame, where a click moves nothing
  svg.addEventListener("pointerdown", ev => {
    const { X0, X1, Y0, Y1 } = BEN.size[id] ?? BEN, v = BEN.at[id], { k, px, py, p, q } = benPlace(svg, ev), dot = ev.target.classList.contains("bendot"), big = id === "benbig", set = benSame();
    if (ev.button || !(set || big) || !(dot || (p >= 0 && p <= 1 && q >= 0 && q <= 1))) return;
    ev.preventDefault();
    svg.setPointerCapture(ev.pointerId);  // on the graph itself, which stays
    const listen = (move, end) => { const stop = e => { svg.removeEventListener("pointermove", move); svg.removeEventListener("pointerup", stop); svg.removeEventListener("pointercancel", stop); end(e); }; svg.addEventListener("pointermove", move); svg.addEventListener("pointerup", stop); svg.addEventListener("pointercancel", stop); };
    const da = (v.a1 - v.a0) / (X1 - X0), dt = (v.t1 - v.t0) / (Y0 - Y1);  // cm per unit of the picture
    // the point itself is held where it was taken, elsewhere it comes to the pointer
    const dx = (dot ? +ev.target.getAttribute("cx") : px) - ev.clientX * k, dy = (dot ? +ev.target.getAttribute("cy") : py) - ev.clientY * k;
    const step = (x, lo, hi, d) => { const n = d < 0.002 ? 1000 : d < 0.02 ? 100 : 20; return Math.round(Math.min(Math.max(x, lo), hi) * n) / n; };  // d: cm per unit of the picture
    // near a line the point goes onto it: the nearest point of the line, lead thickness to 0.001 cm
    const f = benCurve(BEN.of[id]), line = Array.from({ length: 801 }, (_, i) => { const a = +(v.a0 + i * (v.a1 - v.a0) / 800).toFixed(3); return [a, Math.round(f(a) * 1000) / 1000]; }).filter(o => o[1] > 0);
    const near = (a, t) => {
      let best = null, d = 6;
      for (const o of line) { const h = Math.hypot((o[0] - a) / da, (o[1] - t) / dt); if (h < d) { d = h; best = o; } }
      return best;
    };
    const place = e => {
      const a0 = v.a0 + (e.clientX * k + dx - X0) * da, t0 = v.t0 + (Y0 - e.clientY * k - dy) * dt;
      const [a, t] = near(a0, t0) ?? [step(a0, v.a0, v.a1, da), step(t0, v.t0, v.t1, dt)];
      if (a === S.d[0] && t === S.d[1]) return;
      S.d[0] = a; S.d[1] = t;
      LMAX = Math.max(total(), 0.1);  // the bars keep showing the whole set-up
      benDot(); drawSoon();
    };
    if (big && !dot) {  // move the part shown; without a movement it was a click
      let moved = false; const [A, T] = benMax();
      return listen(e => {
        const x = (e.clientX - ev.clientX) * k, y = (e.clientY - ev.clientY) * k; if (!moved && Math.hypot(x, y) < 5) return; moved = true;
        const a = Math.min(Math.max(v.a0 - x * da, 0), A - (v.a1 - v.a0)), t = Math.min(Math.max(v.t0 + y * dt, 0), T - (v.t1 - v.t0));
        BEN.view = { a0: a, a1: a + v.a1 - v.a0, t0: t, t1: t + v.t1 - v.t0 }; benSoon();
      }, e => { if (!moved && set && e.type === "pointerup") { place(e); draw(); } });
    }
    if (!big) {  // a second press at the same place is a double click; the browser reports none here, because the first one has redrawn the graph
      const b = benBefore; benBefore = { t: ev.timeStamp, x: ev.clientX, y: ev.clientY, d: [...S.d] };
      if (b && ev.timeStamp - b.t < 400 && Math.hypot(ev.clientX - b.x, ev.clientY - b.y) < 6) { benBefore = null; return svg.addEventListener("pointerup", () => benOpen(b.d, id), { once: true }); }
    }
    dragging = true;
    listen(place, () => { dragging = false; draw(); });
    if (!dot) place(ev);
  });
}
function benOpen(d, id) {  // the large version of a graph; d: the set-up before the first click, which has moved the point
  if ($("benview").open) return;
  BEN.of.benbig = BEN.of[id];
  if (d) { S.d = d; LMAX = Math.max(total(), 0.1); draw(); }
  BEN.view = null; $("benview").showModal(); benefitGraph();
}
$("bensvg").addEventListener("click", () => benSave(new Blob([benFile()], { type: "image/svg+xml" }), "lead-benefit.svg"));
$("benpng").addEventListener("click", () => {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas"); c.width = 4 * (BEN.W + 14); c.height = 4 * BEN.H;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    c.toBlob(b => benSave(b, "lead-benefit.png"));
  };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(benFile());
});
$("benview").querySelector(".close").addEventListener("click", () => $("benview").close());
document.querySelectorAll(".benlink").forEach(a => a.addEventListener("click", e => { e.preventDefault(); $("benpop").showModal(); }));
$("benpop").querySelector(".close").addEventListener("click", () => $("benpop").close());
$("solvelink").addEventListener("click", e => { e.preventDefault(); $("solvepop").showModal(); });
$("solvepop").querySelector(".close").addEventListener("click", () => $("solvepop").close());
$("srclink").addEventListener("click", e => { e.preventDefault(); $("srcpop").showModal(); });
$("srcpop").querySelector(".close").addEventListener("click", () => $("srcpop").close());

$("physlink").addEventListener("click", e => { e.preventDefault(); greyParts(); $("physics").showModal(); });
$("physclose").addEventListener("click", () => $("physics").close());
// parts of the integral and the switches that make them active (any of them); on(): switches, the head ones only with a spectrum
const on = id => $(id).checked && !$(id).disabled;
const PARTS = { rho: "primary head contam scatter secondary", vol: "electrons", e: "primary head scatter secondary", phip: "primary", phih: "head", phis: "scatter", phie: "secondary", mu: "primary head scatter secondary", spec: "electrons", eps: "electrons", cont: "contam" };
function greyParts() {
  for (const [t, sw] of Object.entries(PARTS)) document.querySelectorAll(`#physics .full .t-${t}`).forEach(el => el.classList.toggle("off", !sw.split(" ").some(on)));
  // the version with only the active parts, with and without electron transport: inactive terms and their plus signs are hidden
  const terms = ["phip", "phih", "phis", "phie"].filter(t => PARTS[t].split(" ").some(on)), c = on("contam");
  const all = terms.length === 4 && c && on("electrons");  // the first line says it already
  document.querySelectorAll("#physics .active").forEach(el => {
    el.hidden = all || el.dataset.on !== (!terms.length && !c ? "none" : !terms.length ? "contam" : on("electrons") ? "electrons" : "kerma");
    for (const t of ["phip", "phih", "phis", "phie"]) { el.querySelectorAll(`.t-${t}`).forEach(q => (q.style.display = terms.includes(t) ? "" : "none")); el.querySelectorAll(`.plus-${t}`).forEach(q => (q.style.display = terms.includes(t) && terms[0] !== t ? "" : "none")); }
    el.querySelectorAll(".t-cont, .plus-cont").forEach(q => (q.style.display = c ? "" : "none"));
  });
}
// ---- the two long pop-ups, "Physics" and "Solving algorithm": parts of the integral, bar with the subtopics ----
// pinned at the top while reading: the bar and the integral below it
const pinned = d => [...d.querySelectorAll(".toc, .full")].reduce((s, e) => s + e.offsetHeight, 0);
// height at which a section counts as being read: a little below what is pinned, so that a short section that was clicked is marked and not the next one
const readLine = d => { const r = d.getBoundingClientRect(), h = pinned(d); return r.top + h + Math.min(0.25 * (r.height - h), 120); };
const goTo = (d, el) => d.scrollTo({ top: el === d ? 0 : d.scrollTop + el.getBoundingClientRect().top - d.getBoundingClientRect().top - pinned(d) - 8, behavior: "smooth" });
// every part of the integral belongs to one or more sections. While a section is read, its parts light up in the pinned integral. Hovering a part shows
// its name (name(kind, part)) and lights up the same part everywhere and the names of its sections in the bar; a click leads to the (next) section on it.
// Returns a function that sets the section being read
function linkTerms(d, name) {
  const kinds = el => el.dataset.t?.split(" ") ?? [[...el.classList].find(c => c.startsWith("t-")).slice(2)];
  const parts = [...d.querySelectorAll(".t")], secs = [...d.querySelectorAll(".sec[data-t]")], full = d.querySelector(".full"), tip = document.createElement("div");
  const links = [...d.querySelectorAll(".toc a")].map(a => [a, secs.find(s => `#${s.id}` === a.getAttribute("href"))]);
  tip.className = "tip"; tip.hidden = true; d.append(tip);
  let hovered = null, reading = null;
  const relight = () => {
    const el = hovered || reading, k = el ? kinds(el) : [], on = q => kinds(q).some(t => k.includes(t));
    for (const q of parts) q.classList.toggle("lit", on(q) && (!!hovered || !!q.closest(".full, .active")));
    for (const s of secs) s.classList.toggle("lit", on(s));
    for (const [a, s] of links) a.classList.toggle("rel", !!hovered && !!s && on(s));
    full.classList.toggle("focus", !!el);  // the other parts step back
  };
  const over = el => { el.addEventListener("mouseenter", () => { hovered = el; relight(); }); el.addEventListener("mouseleave", () => { hovered = null; relight(); }); };
  parts.forEach(over); if (d.id === "physics") secs.forEach(over);
  for (const el of parts) if (!el.closest(".sec[data-t]")) el.addEventListener("click", () => { const t = kinds(el)[0], l = secs.filter(s => kinds(s).includes(t)); if (l.length) goTo(d, l[(l.indexOf(reading) + 1) % l.length]); });
  // at the mouse: in the integral at the top the name of its part, elsewhere the name of the symbol (SYMBOLS: i18n/symbols.mjs) or of the part a phrase belongs to
  d.addEventListener("mousemove", e => {
    const el = e.target.closest(".t"), top = el?.closest(".full, .active"), sym = top ? null : e.target.closest("[data-s]"), text = sym ? SYMBOLS[sym.dataset.s] : el ? name(kinds(el)[0], el) : "";
    tip.hidden = !text; if (!text) return;
    tip.innerHTML = text;
    const r = d.getBoundingClientRect(), y = top?.closest("#solvepop") ? full.getBoundingClientRect().bottom + 5 : e.clientY + 18;  // not over the second line of the formula
    tip.style.left = `${Math.max(Math.min(e.clientX + 14, r.right - tip.offsetWidth - 8), r.left + 8)}px`; tip.style.top = `${y + tip.offsetHeight > innerHeight - 4 ? e.clientY - tip.offsetHeight - 10 : y}px`;
  });
  for (const type of ["mouseleave", "scroll"]) d.addEventListener(type, () => (tip.hidden = true));
  const row = full.querySelector(".katex-display");
  return el => {
    if (el === reading) return;
    reading = el; relight();
    const first = row.scrollWidth > row.clientWidth && full.querySelector(".lit");  // on a phone the formula is wider than the screen
    if (first) row.scrollLeft += first.getBoundingClientRect().left - row.getBoundingClientRect().left - 60;
  };
}
// name of the hovered part of the integral, next to the mouse
const TERMS = {
  rho: tr("density", "Dichte"), vol: tr("volume integral", "Volumenintegral"), e: tr("integral over the photon energy", "Integral über die Photonenenergie"),
  phip: tr("fluence of the primary photons", "Fluenz der Primärphotonen"), phih: tr("fluence of the head-scattered photons", "Fluenz der Kopfstreuung"),
  phis: tr("fluence of the phantom-scattered photons", "Fluenz der Phantomstreuung"), phie: tr("fluence of the bremsstrahlung and annihilation photons", "Fluenz der Brems- und Vernichtungsphotonen"),
  mu: tr("interaction coefficients", "Wechselwirkungskoeffizienten"), spec: tr("energy spectrum of the secondary electrons", "Energiespektrum der Sekundärelektronen"),
  eps: tr("electron transport", "Elektronentransport"), cont: tr("dose of the contaminant electrons", "Dosis der Kontaminationselektronen"),
};
const SOLVED = {  // the same in "Solving algorithm": what the part is, and where it is calculated
  rho: tr("density, mass of the slab: section 5", "Dichte, Masse der Schicht: Abschnitt 5"), vol: tr("volume where electrons start: sections 1 and 6", "Volumen, in dem Elektronen starten: Abschnitte 1 und 6"),
  e: tr("photon energy: section 2", "Photonenenergie: Abschnitt 2"), phi: tr("fluence of the beam: sections 3 and 9", "Fluenz des Strahls: Abschnitte 3 und 9"),
  phs: tr("fluence of the photons from the phantom: sections 7 and 9", "Fluenz der Photonen aus dem Phantom: Abschnitte 7 und 9"), mu: tr("interaction coefficients: section 3", "Wechselwirkungskoeffizienten: Abschnitt 3"),
  spec: tr("energies of the released electrons: section 3", "Energien der freigesetzten Elektronen: Abschnitt 3"), h: tr("way of the electrons: sections 1, 4, 5 and 6", "Weg der Elektronen: Abschnitte 1, 4, 5 und 6"),
  cont: tr("contaminant electrons: section 8", "Kontaminationselektronen: Abschnitt 8"),
};
const readNow = linkTerms($("physics"), (t, el) => (t === "mu" && el.closest('[data-on="kerma"]') ? tr("energy-absorption coefficient", "Energieabsorptionskoeffizient") : TERMS[t]));
const readSolve = linkTerms($("solvepop"), t => SOLVED[t]);
// bar with the subtopics, as on the Monte Carlo page: the one being read is bold, a click leads to it
for (const bar of document.querySelectorAll("dialog .toc")) {
  const d = bar.closest("dialog"), nav = bar.firstElementChild, links = [...nav.children], parts = links.map(a => $(a.getAttribute("href").slice(1))); let last = -1, chosen = -1;  // chosen: clicked, counts where the end of the text keeps it from reaching the top
  const mark = () => {
    const y = readLine(d), end = d.scrollTop > 0 && d.scrollTop + d.clientHeight > d.scrollHeight - 4;
    const k = end ? (chosen < 0 ? parts.length - 1 : chosen) : parts.findLastIndex(p => p.getBoundingClientRect().top < y);
    links.forEach((a, i) => a.classList.toggle("here", i === k));
    if (k !== last && k >= 0) nav.scrollLeft = links[k].offsetLeft - nav.offsetLeft - 40;
    last = k;
  };
  links.forEach((a, i) => { a.dataset.name = a.textContent; a.addEventListener("click", e => { e.preventDefault(); chosen = i; goTo(d, parts[i]); mark(); }); });
  d.addEventListener("scroll", mark);
  for (const type of ["wheel", "touchmove", "keydown"]) d.addEventListener(type, () => (chosen = -1), { passive: true });
  // when the pop-up opens or the bar needs another line: the integral is pinned directly below the bar
  if (typeof ResizeObserver === "function") new ResizeObserver(() => { d.style.setProperty("--bar", `${bar.offsetHeight}px`); mark(); }).observe(bar);
}
// search in the explanation: all places are marked, Enter or arrow down goes to the next one, Shift + Enter or arrow up back, Escape ends it
{
  const d = $("physics"), box = document.createElement("div"); box.className = "find";
  box.innerHTML = `<span hidden><input type="text" aria-label="${tr("search", "Suche")}" placeholder="${tr("search", "Suche")}"> <span class="n"></span></span><button type="button" aria-label="${tr("search", "Suche")}"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#000" stroke-width="1.6"><circle cx="6.5" cy="6.5" r="4.7"/><path d="M10 10l5 5"/></svg></button>`;
  d.append(box);
  const [field, button] = box.children, input = field.querySelector("input"), count = field.querySelector(".n");
  let hits = [], at = 0;
  const clear = () => { d.querySelectorAll("mark").forEach(m => { const p = m.parentNode; m.replaceWith(...m.childNodes); p.normalize(); }); hits = []; };
  const go = i => {
    hits[at]?.classList.remove("now");
    if (hits.length) {
      at = (i + hits.length) % hits.length;
      const more = hits[at].closest(".more"); if (more) more.hidden = false;  // the place is under "details"
      hits[at].classList.add("now"); hits[at].scrollIntoView({ block: "center" });
    }
    count.textContent = input.value.trim().length < 2 ? "" : hits.length ? `${at + 1} / ${hits.length}` : tr("not found", "nicht gefunden");
  };
  const search = () => {
    clear();
    const q = input.value.trim().toLowerCase();
    if (q.length >= 2) {
      const walk = document.createTreeWalker(d, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentElement.closest(".katex, svg, .fig, .find, .tip, .toc, button, script, style") || (n.parentElement.closest("[hidden]") && !n.parentElement.closest(".more")) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
      const nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
      for (let n of nodes) for (let i; (i = n.data.toLowerCase().indexOf(q)) >= 0;) {
        const hit = n.splitText(i), m = document.createElement("mark"); n = hit.splitText(q.length);
        hit.replaceWith(m); m.append(hit); hits.push(m);
      }
    }
    go(0);
  };
  const close = () => { field.hidden = true; input.value = count.textContent = ""; clear(); };
  button.addEventListener("click", () => { if (field.hidden) { field.hidden = false; input.focus(); go(0); } else close(); });
  input.addEventListener("input", search);
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); go(at + (e.shiftKey ? -1 : 1)); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); button.focus(); }
  });
  // arrow down / up: next / previous place, also after a click into the text; sliders and buttons of a figure keep their arrow keys
  d.addEventListener("keydown", e => {
    if (field.hidden || !hits.length || !["ArrowDown", "ArrowUp"].includes(e.key) || (e.target !== input && e.target.matches("input, select"))) return;
    e.preventDefault(); go(at + (e.key === "ArrowUp" ? -1 : 1));
  });
  d.addEventListener("close", close);
}
// "details": the fuller explanation of a section
document.querySelectorAll("#physics p.vm a, #solvepop p.vm a").forEach(a => a.addEventListener("click", e => {
  e.preventDefault();
  const m = a.parentElement.nextElementSibling;
  m.hidden = !m.hidden;
  a.textContent = m.hidden ? tr("details", "Details") : tr("hide details", "Details ausblenden");
  a.closest("dialog").dispatchEvent(new Event("scroll"));  // the bar marks the section again
}));
// in-depth sections: a phrase in the text, its part of the formula and its part of a figure light up together
for (const id of ["physics", "solvepop"]) {
  let same = [];
  const light = el => { for (const x of same) x.classList.remove("symlit"); same = el ? [...el.closest(".sec").querySelectorAll(`.${[...el.classList].find(c => c.startsWith("sy-"))}`)] : []; for (const x of same) x.classList.add("symlit"); };
  $(id).addEventListener("mouseover", e => light(e.target.closest(".sec .sy")));
  $(id).addEventListener("mouseleave", () => light(null));
}
// while scrolling, the parts of the integral light up whose section is being read
for (const [id, read] of [["physics", readNow], ["solvepop", readSolve]]) $(id).addEventListener("scroll", () => {
  const d = $(id), y = readLine(d);
  read(d.scrollTop > 0 ? [...d.querySelectorAll(".sec[data-t]")].find(s => { const r = s.getBoundingClientRect(); return r.top <= y && r.bottom >= y; }) ?? null : null);
});
// a pop-up closes with its x or by a click outside of it (pressed and released outside: not after selecting text)
for (const d of document.querySelectorAll("dialog")) {
  const outside = e => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  let down = false;
  d.addEventListener("pointerdown", e => (down = e.target === d && outside(e)));
  d.addEventListener("click", e => { if (down && e.target === d && outside(e)) d.close(); down = false; });
}
$("aboutlink").addEventListener("click", e => { e.preventDefault(); $("aboutpop").showModal(); });
$("aboutpop").querySelector(".close").addEventListener("click", () => $("aboutpop").close());
$("privlink").addEventListener("click", e => { e.preventDefault(); $("privpop").showModal(); });
$("privpop").querySelector(".close").addEventListener("click", () => $("privpop").close());
addEventListener("resize", draw);
build();
