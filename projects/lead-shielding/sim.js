// Three layers, each material chosen from materials.js or "gap" (empty). One bar per active energy.
// Beam geometry (editable under "Beam spread"): point source at distance sad from the isocentre,
// phantom surface at ssd from the source, field width defined at the isocentre; z = depth from the surface.
// parallel: idealised beam without divergence and without inverse square.
const GEO = { linac: "versa", sad: 100, ssd: 100, parallel: false };
const LINACS = {
  versa: { name: "Elekta Versa HD (Agility)", sad: 100 },
  truebeam: { name: "Varian TrueBeam", sad: 100 },
  cyberknife: { name: "Accuray CyberKnife", sad: 80 },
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
  ckmsr: { name: "CyberKnife MSR", sad: 80, depth: "dmax", field: 6 },
};
const ALL = { primary: true, electrons: true };

// P: depth z in cm, lateral position y as fraction of the bar height (0 top, 1 bottom)
const S = { beam: 10, phantom: 30, MU: { 6: 100, 10: 100, 15: 100 }, Es: [15], d: [10, 3, 5], mats: ["water", "lead", "water"], primary: true, electrons: true, gradient: false, P: { z: 18, y: 0.5 } };
let LMAX = 18, YMAX = 30, dragging = false, moving = false, hover = null; // drawn length: total thickness, frozen while dragging

const $ = id => document.getElementById(id);

function stack() {
  return S.mats.map((m, i) => [m === "gap" ? null : m, S.d[i]]);
}

// Energy deposited per gram per incident fluence at depth z (MeV cm2/g), for the chosen interactions.
function perFluence(E, z, st, terms, ssd = GEO.ssd) {
  let path = 0, top = 0, here = null;
  for (const [m, t] of st) {
    const x = Math.min(Math.max(z - top, 0), t);
    if (m) path += MAT[m].rho * MAT[m].mu[E] * x;
    top += t;
  }
  here = materialAt(z, st);
  if (!here) return NaN;
  const invsq = GEO.parallel ? 1 : (100 / (ssd + z)) ** 2;  // fluence per source strength, normalised at 100 cm
  let d = 0;
  if (terms.primary) d += invsq * Math.exp(-path) * E * MAT[here].men[E];
  return d;
}

// Reference point [ssd, depth] for energy E; "dmax" is the maximum of the full-model depth dose in water.
function refPoint(E) {
  let depth = REF.depth;
  if (depth === "dmax") {
    const dd = depthDose(E, [["water", 30]], REF.sad ? REF.sad - 3 : REF.ssd, GEO.parallel, true);
    let best = 0;
    for (let j = 1; j < dd.N; j++) if (dd.D[j] > dd.D[best]) best = j;
    depth = Math.round((dd.edges[best] + dd.edges[best + 1]) / 2 * 100) / 100;
  }
  return [REF.sad ? REF.sad - depth : REF.ssd, depth];
}
// MeV cm2/g per MU at the reference, full model (with electron transport and the reference field width)
function calibration(E) {
  const [ssd, depth] = refPoint(E);
  const st = [["water", depth + 10]], dd = depthDose(E, st, ssd, GEO.parallel, best(E, st, ssd));
  const h = GEO.parallel ? REF.field / 2 : REF.field / 2 * (ssd + depth) / (REF.sad || ssd);
  return ddAtY(dd, depth, 0, h) / REF.cgy;
}

// Beam half-width at depth z: width set at the isocentre (sad), diverging from the point source.
const halfBeam = z => (GEO.parallel ? S.beam / 2 : S.beam / 2 * (GEO.ssd + z) / GEO.sad);

// Dose to the local medium at depth z, lateral y (cm from the central axis) in cGy for S.MU[E] monitor units.
// Primary photons exist only inside the beam; the phantom width matters once scatter is included.
// Progressive rendering: the coarse transport is shown at once; the fine one is computed afterwards and redrawn.
let refining = false;
function refineLater() {
  if (refining) return;
  refining = true;
  setTimeout(() => {
    refining = false;
    if (dragging || !S.electrons) return;
    S.Es.forEach(E => depthDose(E, stack(), GEO.ssd, GEO.parallel, true));
    draw();
  }, 40);
}
// Third stage: once nothing changes, ultra-fine results are computed in background workers (one depth dose per
// worker at a time) and replace the fine ones as they come in.
const best = (E, st, ssd = GEO.ssd) => (ddReady(E, st, ssd, GEO.parallel, "ultra") ? "ultra" : ddReady(E, st, ssd, GEO.parallel, true) || undefined);
const NW = typeof Worker === "function" ? Math.min(Math.max((navigator.hardwareConcurrency || 4) - 1, 1), 8) : 0;
let pool = [], job = 0, ultraTimer = null, running = "";
function ultraLater() {
  if (!NW || ultraTimer) return;
  ultraTimer = setTimeout(() => { ultraTimer = null; runUltra(); }, 300);
}
function stopUltra() { pool.forEach(w => w.terminate()); pool = []; running = ""; job++; }
function runUltra() {
  if (dragging || !S.electrons) return;
  // the bars and their calibration references
  const want = [];
  for (const E of S.Es) {
    want.push([E, stack(), GEO.ssd]);
    const [ssd, depth] = refPoint(E);
    want.push([E, [["water", depth + 10]], ssd]);
  }
  const todo = want.filter(([E, st, ssd]) => !ddReady(E, st, ssd, GEO.parallel, "ultra"));
  const key = JSON.stringify([todo, GEO.parallel]);
  if (!todo.length || (pool.length && key === running)) return;
  stopUltra();  // an older run is no longer needed
  const id = job, parallel = GEO.parallel; running = key;
  pool = Array.from({ length: Math.min(NW, todo.length) }, () => new Worker("dd-worker.js"));
  let next = 0, done = 0;
  const feed = w => {
    if (next >= todo.length) return;
    const [E, st, ssd] = todo[next++];
    w.onmessage = e => {
      if (id !== job) return;
      ddStore(E, st, ssd, parallel, "ultra", e.data.r);
      if (++done === todo.length) { stopUltra(); draw(); } else feed(w);
    };
    w.postMessage({ id, E, st, ssd, parallel });
  };
  pool.forEach(feed);
}
const fineReady = E => ddReady(E, stack(), GEO.ssd, GEO.parallel, true);
const isCoarse = () => S.electrons && (dragging || !S.Es.every(fineReady));

// doseMap(E) gives (z, y) => dose with the transport result looked up once
function doseMap(E, st = stack()) {
  const k = S.MU[E] / calibration(E);  // each energy has its own MU and its own calibration
  let dd = null;
  if (S.electrons && S.primary) {
    const fine = best(E, st);  // use the finest result that exists
    if (!fine && !dragging) refineLater();
    if (dragging && pool.length) stopUltra();  // parameters are changing: the running result would be stale
    if (fine === true && !dragging) ultraLater();
    dd = depthDose(E, st, GEO.ssd, GEO.parallel, fine || false);
  }
  return (z, y = 0) => {
    if (Math.abs(y) > S.phantom / 2) return NaN;
    if (S.electrons) return materialAt(z, st) ? (dd ? k * ddAtY(dd, z, y, halfBeam(z)) : 0) : NaN;
    return k * perFluence(E, z, st, { primary: S.primary && Math.abs(y) <= halfBeam(z) });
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

const total = () => S.d[0] + S.d[1] + S.d[2];
const width = () => $("bars").querySelector(".bar")?.clientWidth || 1;
const xOf = z => z / LMAX * width();
const zOf = x => x / width() * LMAX;
// lateral coordinate: the bar height is the phantom width (YMAX while dragging), 0 on the central axis, positive downwards
const yCm = f => (f - 0.5) * YMAX;
const num = s => parseFloat(String(s).replace(",", "."));

function build() {
  buildMU();
  const Es = [...S.Es].sort((a, b) => a - b);
  $("bars").innerHTML = Es.map(E => `<div class="row">
    <div class="side left"><input class="beamw" type="text" inputmode="decimal"> cm<div class="vhandle" data-w="beam"><div class="vline beam"></div></div></div>
    <div class="bar" data-e="${E}"><canvas></canvas><div class="elabel">${E} MeV</div>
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
      draw();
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
  $("bars").querySelectorAll(".pball").forEach(p => { p.style.left = `${xOf(S.P.z)}px`; p.style.top = `${S.P.y * 100}%`; });
  if (now) return readout();
  if (!readPending) { readPending = true; requestAnimationFrame(() => { readPending = false; readout(); }); }
}
function readout() {
  $("result").innerHTML = [...S.Es].sort((a, b) => a - b).map(E => {
    const dh = hover && dose(E, hover.z, yCm(hover.y));
    const h = hover && Number.isFinite(dh) ? `<span class="h">D(${hover.z.toFixed(1)} cm) = ${dh.toFixed(1)} cGy</span>` : "";
    return `<div><span class="e">${E} MeV</span>D(<span class="ballsym"></span>) = <b>${dose(E, S.P.z, yCm(S.P.y)).toFixed(1)}</b> cGy${h}</div>`;
  }).join("");

}

function draw() {
  if (!dragging) { LMAX = Math.max(total(), 0.1); YMAX = S.phantom; }
  S.P.z = Math.min(S.P.z, total());
  const bars = [...$("bars").querySelectorAll(".bar")];
  const dpr = devicePixelRatio || 1;
  const maps = bars.map(b => doseMap(+b.dataset.e));
  const all = bars.map((b, k) => {
    const n = Math.ceil(b.clientWidth * dpr);
    return Array.from({ length: n }, (_, i) => { const z = (i + 0.5) / n * LMAX; return z <= total() ? maps[k](z) : NaN; });
  });
  const highest = Math.max(...all.flat().filter(Number.isFinite), 1e-30);
  // scale: 0 to the highest dose, or a fixed range set in the colour table
  const lo = FIX.on ? FIX.lo : 0, max = FIX.on ? Math.max(FIX.hi, lo + 1e-9) : highest;
  const frac = d => (d - lo) / (max - lo);
  bars.forEach((b, k) => {
    const c = b.querySelector("canvas"), g = c.getContext("2d");
    c.width = all[k].length; c.height = b.clientHeight * dpr;
    // dose on the pixel grid (NaN: outside the phantom); without electron transport the dose is 1D inside the beam
    const H = c.height, W = c.width, P = S.electrons && isCoarse() ? 3 : 1, D = new Float64Array(W * H).fill(NaN);
    for (let i = 0; i < W; i += P) {
      if (!Number.isFinite(all[k][i])) continue;
      const z = (i + P / 2) / W * LMAX, h = Math.min(halfBeam(z) / YMAX, 0.5) * H;
      for (let r = 0; r < H; r += P) {
        const d = S.electrons ? maps[k](z, ((r + P / 2) / H - 0.5) * YMAX) : Math.abs(r + 0.5 - H / 2) <= h ? all[k][i] : 0;
        for (let a = i; a < Math.min(i + P, W); a++) for (let q = r; q < Math.min(r + P, H); q++) D[q * W + a] = d;
      }
    }
    // isodose lines (default, as in RayStation): a pixel is on a line where its level differs from a neighbour's;
    // it takes the colour of the higher level. Gradient: the colour wash.
    const L = [...LEVELS].sort((x, y) => x.p - y.p);
    const lev = d => { if (!(d > lo)) return -1; const f = 100 * frac(d); let n = -1; while (n + 1 < L.length && L[n + 1].p <= f) n++; return n; };
    // lines: where two neighbouring pixels are on different levels, both get the higher level; then widened to ~3 px
    let line = null;
    if (!S.gradient) {
      const idx = Int16Array.from(D, lev), edge = new Int16Array(W * H).fill(-1), R = Math.max(1, Math.round(1.5 * dpr));
      for (let r = 0; r < H; r++) for (let i = 0; i < W; i++) {
        const o = r * W + i;
        if (!Number.isFinite(D[o])) continue;
        for (const n of [i + 1 < W ? o + 1 : -1, r + 1 < H ? o + W : -1])
          if (n >= 0 && Number.isFinite(D[n]) && idx[n] !== idx[o]) { const t = Math.max(idx[n], idx[o]); edge[o] = Math.max(edge[o], t); edge[n] = Math.max(edge[n], t); }
      }
      const tmp = new Int16Array(W * H).fill(-1); line = new Int16Array(W * H).fill(-1);
      for (let r = 0; r < H; r++) for (let i = 0; i < W; i++) { let m = -1; for (let a = Math.max(0, i - R + 1); a <= Math.min(W - 1, i + R - 1); a++) m = Math.max(m, edge[r * W + a]); tmp[r * W + i] = m; }
      for (let r = 0; r < H; r++) for (let i = 0; i < W; i++) { let m = -1; for (let q = Math.max(0, r - R + 1); q <= Math.min(H - 1, r + R - 1); q++) m = Math.max(m, tmp[q * W + i]); line[r * W + i] = m; }
    }
    const img = g.createImageData(W, H), px = img.data, tints = {};
    for (let i = 0; i < W; i++) {
      if (!Number.isFinite(all[k][i])) continue;
      const z = (i + 0.5) / W * LMAX, m = materialAt(z), base = tints[m] ||= tint(m);
      for (let r = 0; r < H; r++) {
        const o = r * W + i, d = D[o];
        if (!Number.isFinite(d)) continue;
        const col = S.gradient ? (d > lo ? colour(frac(d), base) : base.map(Math.round)) : line[o] >= 0 ? L[line[o]].c.map(Math.round) : base.map(Math.round);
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
      if (document.activeElement !== i) i.value = (i.classList.contains("beamw") ? S.beam : S.phantom).toFixed(1);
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
  $("smin").textContent = +lo.toFixed(1);
  $("smax").textContent = max.toFixed(1);
  SCALE_LO = lo; SCALE_HI = max;

  point(true);

  $("mus").querySelectorAll("input").forEach(i => { if (document.activeElement !== i) i.value = S.MU[i.dataset.e]; });
  ["a", "b", "c"].forEach((k, i) => { if (document.activeElement !== $(k)) $(k).value = S.d[i].toFixed(1); });
  S.mats.forEach((m, i) => { if (document.activeElement !== $(`m${i}`)) $(`m${i}`).value = m; });
  document.querySelectorAll("#energy input").forEach(b => (b.checked = S.Es.includes(+b.value)));
  benefitGraph();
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
      draw();
    };
    hd.addEventListener("pointermove", move);
    hd.addEventListener("pointerup", () => { hd.removeEventListener("pointermove", move); dragging = false; draw(); }, { once: true });
  }));
  // the point P: drag it anywhere inside the bar
  const place = e => {
    const r = bar.getBoundingClientRect();
    S.P.z = Math.round(Math.min(Math.max(zOf(e.clientX - r.left), 0), total()) * 10) / 10;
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
  const inside = e => !e.target.closest(".handle, .vresize");
  bar.addEventListener("pointermove", e => {
    const rc = bar.getBoundingClientRect();
    hover = dragging || moving || !inside(e) ? null : { z: zOf(e.clientX - rc.left), y: (e.clientY - rc.top) / rc.height };
    point();
  });
  bar.addEventListener("pointerleave", () => { hover = null; point(); });
  bar.addEventListener("click", e => {
    if (inside(e)) place(e);
  });
}

["a", "b", "c"].forEach((k, i) => $(k).addEventListener("input", () => {
  const v = num($(k).value);
  if (Number.isFinite(v) && v >= 0) { S.d[i] = v; draw(); }
}));
// one MU box per active energy, in ascending order
function buildMU() {
  $("mus").innerHTML = [...S.Es].sort((a, b) => a - b).map(E => `<label><input type="text" inputmode="decimal" data-e="${E}"> MU at ${E} MeV</label>`).join("");
}
$("mus").addEventListener("input", e => { const v = num(e.target.value); if (Number.isFinite(v) && v >= 0) { S.MU[e.target.dataset.e] = v; draw(); } });
$("energy").addEventListener("change", e => {
  const E = +e.target.value;
  S.Es = e.target.checked ? [...S.Es, E] : S.Es.filter(x => x !== E);
  if (!S.Es.length) S.Es = [E];  // at least one bar
  build();
});
$("primary").addEventListener("change", e => { S.primary = e.target.checked; draw(); });
$("electrons").addEventListener("change", e => { S.electrons = e.target.checked; draw(); });
$("gradient").addEventListener("change", e => { S.gradient = e.target.checked; draw(); });
// material of each layer, chosen where its name is
[0, 1, 2].forEach(i => {
  $(`m${i}`).innerHTML = [...Object.keys(MAT).map(k => `<option value="${k}">${MAT[k].name}</option>`), `<option value="gap">gap</option>`].join("");
  $(`m${i}`).addEventListener("change", () => { S.mats[i] = $(`m${i}`).value; draw(); });
});
// calibration and beam geometry pop-ups with editable values
function fillSpecs() {
  $("reflink").textContent = METHODS[REF.method]?.name || "custom reference";
  for (const [k, o] of [["ref", REF], ["geo", GEO]])
    document.querySelectorAll(`[data-${k}]`).forEach(i => {
      const key = i.dataset[k];
      if (document.activeElement === i) return;
      if (i.type === "checkbox") i.checked = o[key];
      else if (o === REF && key === "ssd" && REF.sad) i.value = `${REF.sad} − d`;
      else i.value = o[key];
    });
}
$("refmethod").innerHTML = Object.entries(METHODS).map(([k, m]) => `<option value="${k}">${m.name}</option>`).join("") + `<option value="custom">custom</option>`;
$("geolinac").innerHTML = Object.entries(LINACS).map(([k, m]) => `<option value="${k}">${m.name}</option>`).join("") + `<option value="custom">custom</option>`;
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
  $(dlg).addEventListener("click", e => { if (e.target === $(dlg)) $(dlg).close(); });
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
    <td class="abs">${(SCALE_LO + l.p / 100 * (SCALE_HI - SCALE_LO)).toFixed(1)} cGy</td><td><input type="color" data-i="${i}" value="${hex(l.c)}"></td>
    <td><button class="bin" data-i="${i}" title="remove" aria-label="remove">${BIN}</button></td></tr>`).join("");
  $("fixon").checked = FIX.on;
  ["fixlo", "fixhi"].forEach(id => { const el = $(id); el.disabled = !FIX.on; if (document.activeElement !== el) el.value = +FIX[id.slice(3)].toFixed(1); });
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
$("scalepop").addEventListener("click", e => { if (e.target === $("scalepop")) $("scalepop").close(); });

// lead benefit graph: lead thickness above which the dose right behind the lead is below all-water (benefit.js)
function benefitGraph() {
  const B = BENEFIT, X0 = 46, X1 = 405, Y0 = 262, Y1 = 12, ax = 20;
  const tmax = Math.ceil(Math.max(...Object.values(B.t).flat()) * 2) / 2;
  const x = a => X0 + (X1 - X0) * a / ax, y = t => Y0 - (Y0 - Y1) * t / tmax;
  const step = tmax > 2 ? 1 : 0.5, dash = { 6: "", 10: "6 3", 15: "2 3" };
  let s = `<g stroke="#000" fill="none"><path d="M${X0} ${Y1}V${Y0}H${X1}"/>`;
  for (let a = 0; a <= ax; a += 5) s += `<path d="M${x(a)} ${Y0}v4"/>`;
  for (let t = 0; t <= tmax + 1e-9; t += step) s += `<path d="M${X0} ${y(t)}h-4"/>`;
  for (const E in B.t) s += `<path stroke-width="1.6" stroke-dasharray="${dash[E] ?? ""}" d="M${B.a.map((a, i) => `${x(a).toFixed(1)} ${y(B.t[E][i]).toFixed(1)}`).join("L")}"/>`;
  s += `</g><g font-size="12" text-anchor="middle">`;
  for (let a = 0; a <= ax; a += 5) s += `<text x="${x(a)}" y="${Y0 + 17}">${a}</text>`;
  for (let t = 0; t <= tmax + 1e-9; t += step) s += `<text x="${X0 - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`;
  for (const E in B.t) s += `<text x="${X1}" y="${y(B.t[E].at(-1)) - 5}" text-anchor="end">${E} MeV</text>`;
  s += `<text x="${(X0 + X1) / 2}" y="${Y0 + 34}">water before the lead / cm</text>`;
  s += `<text transform="translate(12 ${(Y0 + Y1) / 2}) rotate(-90)">lead / cm</text></g>`;
  if (S.mats.join() === "water,lead,water" && S.d[0] <= ax && S.d[1] <= tmax) s += `<circle cx="${x(S.d[0])}" cy="${y(S.d[1])}" r="4"/>`;
  $("bengraph").innerHTML = s;
}
$("benlink").addEventListener("click", e => { e.preventDefault(); $("benpop").showModal(); });
$("benpop").querySelector(".close").addEventListener("click", () => $("benpop").close());
$("benpop").addEventListener("click", e => { if (e.target === $("benpop")) $("benpop").close(); });
$("srclink").addEventListener("click", e => { e.preventDefault(); $("srcpop").showModal(); });
$("srcpop").querySelector(".close").addEventListener("click", () => $("srcpop").close());
$("srcpop").addEventListener("click", e => { if (e.target === $("srcpop")) $("srcpop").close(); });

$("physlink").addEventListener("click", e => { e.preventDefault(); greyParts(); $("physics").showModal(); });
$("physclose").addEventListener("click", () => $("physics").close());
$("physics").addEventListener("click", e => { if (e.target === $("physics")) $("physics").close(); });
// parts of the integral and the switch that makes them active; a missing switch means not built yet
const PARTS = { rho: "primary", vol: "electrons", e: "primary", phip: "primary", phis: "scatter", mu: "primary", spec: "electrons", eps: "electrons" };
function greyParts() {
  for (const [t, sw] of Object.entries(PARTS)) {
    const on = !!$(sw)?.checked;
    document.querySelectorAll(`#physics .full .t-${t}, #physics li[data-t="${t}"]`).forEach(el => el.classList.toggle("off", !on));
  }
  // the version with only the active parts: one prepared per set of switches
  const key = [...new Set(Object.values(PARTS))].filter(sw => $(sw)?.checked).sort().join(" ");
  document.querySelectorAll("#physics .active").forEach(el => (el.hidden = el.dataset.on !== key));
}
// hovering a part of the integral lights up its explanation, and the other way round
const light = (t, on) => document.querySelectorAll(`#physics .t-${t}, #physics li[data-t="${t}"]`).forEach(el => el.classList.toggle("lit", on));
// hovered / reading: the element (list item or section) and its formula part
let hovered = null, reading = null;
const relight = () => {
  document.querySelectorAll("#physics .lit").forEach(el => el.classList.remove("lit"));
  const el = hovered || reading;
  if (!el) return;
  light(el.dataset.t || [...el.classList].find(c => c.startsWith("t-")).slice(2), true);
  el.classList.add("lit");
};
document.querySelectorAll("#physics .t, #physics [data-t]").forEach(el => {
  el.addEventListener("mouseenter", () => { hovered = el; relight(); });
  el.addEventListener("mouseleave", () => { hovered = null; relight(); });
});
// "view more": the fuller explanation of a section
document.querySelectorAll("#physics p.vm a").forEach(a => a.addEventListener("click", e => {
  e.preventDefault();
  const m = a.parentElement.nextElementSibling;
  m.hidden = !m.hidden;
  a.textContent = m.hidden ? "view more" : "view less";
}));
// in-depth sections: a phrase in the text and its part of the formula light up together
for (const sec of document.querySelectorAll("#physics .sec")) {
  const els = [...sec.querySelectorAll(".sy")], key = el => [...el.classList].find(c => c.startsWith("sy-"));
  for (const el of els) {
    const same = els.filter(x => key(x) === key(el));
    el.addEventListener("mouseenter", () => same.forEach(x => x.classList.add("symlit")));
    el.addEventListener("mouseleave", () => same.forEach(x => x.classList.remove("symlit")));
  }
}
// while scrolling, the explanation in the middle of the visible text below the pinned formula is the one being read
$("physics").addEventListener("scroll", () => {
  const d = $("physics"), pin = d.querySelector(".full").getBoundingClientRect().bottom;
  const mid = (pin + d.getBoundingClientRect().bottom) / 2;
  reading = null;
  if (d.scrollTop > 0)
    for (const li of d.querySelectorAll("li[data-t], .sec[data-t]")) {
      const r = li.getBoundingClientRect();
      if (r.top <= mid && r.bottom >= mid) { reading = li; break; }
    }
  relight();
});
addEventListener("resize", draw);
build();
